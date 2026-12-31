# Authentication

Production auth for Conceptual OBGYN: email/password accounts with email
verification and password reset, optional Google sign-in, short-lived access
tokens, and rotating refresh-token cookies with theft detection. No new
dependencies — everything is built on `node:crypto`, Express, Mongoose and Zod,
following the existing repository patterns.

## Architecture at a glance

```
Browser (Vercel PWA)                         API (Render, Express)
─────────────────────                        ─────────────────────
access JWT in memory  ── Bearer ──────────▶  requireAuth / requireRole
refresh cookie (HttpOnly, Path=/api/v1/auth)
                      ── POST /auth/refresh ▶ rotate session family
Google button ── GET /auth/google ─────────▶ 302 accounts.google.com (PKCE)
              ◀─ 302 APP_URL/?auth=google ── GET /auth/google/callback
email link ──── APP_URL/?verify_token=… ───▶ POST /auth/verify-email
                APP_URL/?reset_token=…  ───▶ POST /auth/reset-password
```

| Piece | Design |
|---|---|
| Access token | HS256 JWT, **15 minutes** (`AUTH_ACCESS_TOKEN_TTL_MINUTES`), `sub`/`iss`/`aud`/`jti`/`tv` claims. Held in memory by the client, never in `localStorage`. |
| Refresh token | Opaque 32-byte random value in an **HttpOnly cookie** (`obgyn_refresh`, `Path=<API_PREFIX>/auth`), 30 days sliding (`AUTH_REFRESH_TOKEN_TTL_DAYS`). Only its SHA-256 hash is stored (`AuthSession` collection). |
| Rotation | Every `POST /auth/refresh` revokes the presented session and issues a successor in the same **family** (one family per sign-in/device). Presenting an already-rotated/revoked token = theft signal → **whole family revoked**, 401. |
| Revocation epoch | `User.tokenVersion` is embedded in access JWTs as `tv`. Password reset/change and logout-everywhere bump it, killing outstanding access tokens immediately instead of waiting 15 minutes. |
| Passwords | scrypt (N=2¹⁵) with per-user salt, constant-time verify, dummy-digest timing equalisation for unknown/Google-only accounts, per-account lockout (5 failures → 15 min) on top of per-IP rate limits. |
| Emailed tokens | Single-use, hashed at rest (`AuthActionToken`), verify = 24 h, reset = 1 h. Issuing a new one invalidates previous unused ones; consumption is atomic. |
| Google | Authorization code + **PKCE S256**, signed HttpOnly state cookie (10 min, `SameSite=Lax`), code exchange at `oauth2.googleapis.com/token`, profile from OIDC userinfo, **verified email required**. |
| Storage | MongoDB when connected; JSON file stores in local dev only. **Production without MongoDB: the API still boots** (content + `/health` up), auth/history answer 503 `AUTH_NOT_CONFIGURED` — never a silent fallback to ephemeral files. |
| Email | Resend HTTP API when configured; dev console transport logs links locally; production without Resend logs an error and sends nothing (endpoints still answer `{ok:true}`). Tokens are never logged in production. |

Key files: `server/src/modules/auth/` (`auth.service.ts`, `auth.controller.ts`,
`auth.routes.ts`, `auth.middleware.ts`, `auth.tokens.ts`, `auth.cookies.ts`,
`auth.mailer.ts`, `auth.google.ts`, `auth.repository.ts`,
`auth.session.repository.ts`, `auth.action-token.repository.ts`,
`auth.file-store.ts`, `auth.schema.ts`), models in `server/src/models/`
(`User.ts`, `AuthSession.ts`, `AuthActionToken.ts`), env contract in
`server/src/config/env.ts`. Tests: `tests/auth.test.ts`,
`tests/auth-google.test.ts`, `tests/production-resilience.test.ts`
(no Mongo, no network — fetch is stubbed; the resilience suite also boots
the real server as a subprocess with broken production env).

## API contract

All routes are under `<API_PREFIX>/auth` (default `/api/v1/auth`), all
responses carry `Cache-Control: no-store`, and success uses the standard
envelope `{ success: true, requestId, data }`.

`PublicUser`: `{ id, email, displayName, role: student|mentor|admin,
trackFocus, emailVerified, createdAtISO }`.
`AuthSession`: `{ token, expiresAtISO, user }` where `token` is the 15-minute
access JWT. The refresh token is **only** in the `Set-Cookie` header.

| Method | Route | Auth | Result |
|---|---|---|---|
| GET | `/config` | — | `{ googleEnabled, authConfigured, authReady, authIssues[] }` — always 200, even when auth is degraded |
| POST | `/signup` | — | 201 `AuthSession` + refresh cookie; sends verification email |
| POST | `/login` | — | `AuthSession` + refresh cookie |
| POST | `/refresh` | cookie | rotated `AuthSession` + rotated cookie |
| POST | `/logout` | cookie | `{ ok: true }`, revokes that session, clears cookie |
| POST | `/logout-all` | Bearer | `{ ok: true }`, revokes all sessions + access tokens, clears cookie |
| GET | `/me` | Bearer | `{ user }` |
| PATCH | `/me` `{displayName?, trackFocus?}` | Bearer | `{ user }` — at least one field; name trimmed, 2–80 chars; email/role cannot change here |
| POST | `/verify-email` `{token}` | — | `{ ok: true, emailVerified: true, user }` |
| POST | `/resend-verification` `{email}` | — | `{ ok: true }` **always** (no account enumeration) |
| POST | `/forgot-password` `{email}` | — | `{ ok: true }` **always** |
| POST | `/reset-password` `{token,password}` | — | `{ ok: true }`, revokes all sessions, clears cookie |
| POST | `/change-password` `{currentPassword,newPassword}` | Bearer | `{ ok: true }`, revokes **all** sessions, clears cookie — client signs in again with the new password |
| GET | `/google` | — | 302 to Google, or 503 JSON `{success:false,error:{code,message}}` if unconfigured |
| GET | `/google/callback?code&state` | state cookie | 302 `APP_URL/?auth=google` + refresh cookie, or 302 `APP_URL/?auth_error=<safe code>` |

Safe `auth_error` codes: `google_not_configured`, `google_state_mismatch`,
`google_email_unverified`, `google_account_conflict`, `google_denied`,
`google_failed`. No internal detail ever reaches the redirect.

Email links land on the client root: `APP_URL/?verify_token=<token>` and
`APP_URL/?reset_token=<token>`; the client posts the token back to the API.

Client boot flow: `POST /auth/refresh` (cookie) → access token in memory →
refresh again shortly before `expiresAtISO` or on a 401. After
`?auth=google`, do the same refresh call. **All auth fetches need
`credentials: 'include'`** or the cookie will not be sent/stored cross-site.

## Flows and decisions

- **Unverified users can sign in.** `emailVerified` is a prompt flag, not a
  gate, so verification mail problems never lock students out. Gate specific
  features later with middleware if needed.
- **Legacy accounts** (created before verification existed, no
  `emailVerified` field) are treated as **verified** in both Mongo and file
  mapping — no migration script needed; new accounts always store an explicit
  boolean. Their old 7-day JWTs are rejected (no `tv` claim), so everyone
  signs in once after deploy.
- **Google account resolution:** find by `googleId` → else find by email and
  **link** (safe only because Google verified that email; also marks
  `emailVerified`) → else create a password-less account (`trackFocus:
  NEET_PG`, display name from Google or the email prefix). If the email
  account is already linked to a *different* Google identity, the flow fails
  with `google_account_conflict`. Google-only users who want a password use
  "forgot password"; `change-password` tells them so.
- **Password reset** proves inbox control, so it also marks the email
  verified, clears the login lockout, and revokes every session/device.
- **Change password revokes everything**, including the current device. This
  is deliberate (a password change usually means "someone may know my
  password"); the client returns to sign-in. No fresh session is issued.
- **Single logout** revokes only that device's refresh family. Its access
  token technically remains valid for ≤15 minutes if copied, but the client
  discards it; use logout-all for "sign out everywhere" (also bumps
  `tokenVersion`).
- **Roles** are server-assigned only: signup/Google always create `student`.
  Promote `mentor`/`admin` directly in MongoDB, then guard routes with
  `requireAuth, requireRole('admin')`.
- **Rate limits:** credential/action endpoints 30/15 min/IP; refresh/logout
  120/15 min/IP (every client refreshes ~every 15 min and students share NAT
  IPs, so refresh must not share the credential budget); config/me/Google
  start use the read limiter. Limits are skipped under `NODE_ENV=test`.

## Study-history persistence (`/history`, Bearer)

Per-user snapshot + append-only events, Mongo in production (503 like auth
when unavailable; file store in dev only). `stats` includes `mcqsAnswered`,
`mcqsCorrect`, `cardsRated`/`flashcardsReviewed`, `modulesOpened`,
`pearlsSaved`, `activeDays`, `streakDays`, `lastActiveISO`.

- The server holds no MCQ answer keys, so correctness is client-reported:
  send `state.mcqCorrect: Record<key, boolean>` keyed exactly like
  `mcqAnswers` (optional for older clients; defaults to `{}`). Without it,
  `mcqsCorrect` stays 0.
- Sync never loses counts: `merge` unions device + account, and `replace`
  also union-merges the monotonic collections (`cardRatings`, `mcqAnswers`,
  `mcqCorrect`, `openedModules`) so a stale second device cannot wipe
  progress. Only `savedPearls` follows replace semantics (deletions stick);
  clearing local progress does not clear account counts.
- Timeline events dedupe per user (once-per-item for MCQ/module/pearl,
  exact-instant for card ratings), so retried/concurrent syncs do not
  duplicate history or inflate streaks.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `AUTH_JWT_SECRET` | dev placeholder | Access-token + OAuth-state signing key. **≥32 random chars in production** (boot fails otherwise). Render `generateValue`. |
| `AUTH_ACCESS_TOKEN_TTL_MINUTES` | `15` | Access JWT lifetime. |
| `AUTH_REFRESH_TOKEN_TTL_DAYS` | `30` | Refresh cookie/session lifetime (slides on rotation). |
| `AUTH_COOKIE_NAME` | `obgyn_refresh` | Refresh cookie name. |
| `AUTH_COOKIE_SAME_SITE` | `auto` | `auto` = Lax locally, **None in production** (cross-site client/API). Or `lax`/`none`/`strict`. |
| `AUTH_COOKIE_SECURE` | `auto` | `auto` = Secure in production. SameSite=None **always** forces Secure (browsers reject insecure None cookies); an explicit `false` with `none` is overridden and reported. |
| `APP_URL` | `http://localhost:5173` | Public client origin for email links + Google redirects. In production it should be https: otherwise email links are disabled (reset tokens never go to a plaintext origin) and the issue is reported. An https `APP_URL` origin is always added to the CORS allowlist. |
| `CORS_ORIGINS` | localhost only | Exact client origins, comma-separated. In production wildcard/invalid entries are **dropped, never reflected with credentials**, and reported; the https `APP_URL` origin is allowed automatically. |
| `MONGODB_URI` | — | **Required for auth in production** — without it (or with a malformed URI) the API still boots but auth/history answer 503 `AUTH_NOT_CONFIGURED`; a configured-but-unreachable DB answers 503 `DATABASE_UNAVAILABLE`. |
| `RESEND_API_KEY` + `AUTH_EMAIL_FROM` | — | Resend transactional email. Set both: an incomplete set disables email (loud log + health issue), it does not crash boot. `AUTH_EMAIL_FROM` e.g. `Conceptual OBGYN <auth@yourdomain>`. |
| `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` + `GOOGLE_REDIRECT_URI` | — | Google OAuth. Set all three: an incomplete set disables Google sign-in (loud log + health issue), it does not crash boot. Redirect URI must match the console exactly. |
| `AUTH_FILE_STORE_PATH` | `.data/users.json` | Dev-only file fallback (users). |
| `AUTH_SESSION_FILE_STORE_PATH` | `.data/sessions.json` | Dev-only file fallback (sessions). |
| `AUTH_ACTION_TOKEN_FILE_STORE_PATH` | `.data/auth-tokens.json` | Dev-only file fallback (emailed tokens). |
| `AUTH_TOKEN_TTL_HOURS` | — | **Deprecated/unused** (old 7-day tokens). Still accepted so a stale Render value cannot crash boot; remove it from dashboards. |

### Boot resilience (why login once said "Could not reach the server")

Production configuration is assessed by `assessProductionEnv` in `env.ts`
(unit-tested). **Only a weak/default `AUTH_JWT_SECRET` refuses boot** —
signing tokens with a known key is the one truly unsafe state. Every other
problem (missing/malformed `MONGODB_URI`, non-https or invalid `APP_URL`,
wildcard/missing `CORS_ORIGINS`, incomplete Resend/Google sets,
`SameSite=None` + insecure cookie, typo'd numbers/enums) degrades exactly
one feature while the process boots and serves:

- `GET /health` stays 200 and reports
  `auth: { configured, ready, issues: [<codes>], googleEnabled, emailEnabled }`
  (codes only, no secrets). Issue codes: `MONGODB_URI_MISSING`,
  `MONGODB_URI_INVALID`, `CORS_ORIGINS_WILDCARD`, `CORS_ORIGINS_INVALID`,
  `CORS_ORIGINS_MISSING_EXACT_ORIGIN`, `APP_URL_INVALID`,
  `APP_URL_NOT_HTTPS`, `RESEND_INCOMPLETE`, `GOOGLE_INCOMPLETE`,
  `GOOGLE_REDIRECT_URI_INVALID`, `AUTH_COOKIE_SAMESITE_SECURE_MISMATCH`,
  `NODE_ENV_INVALID`. The same codes are logged loudly at boot.
- `GET /auth/config` always answers, with `authConfigured`/`authReady`/
  `authIssues`, so the client can distinguish "server up, sign-in not
  configured" from "server unreachable".
- Auth/history endpoints answer 503 JSON — `AUTH_NOT_CONFIGURED` when the
  database is not configured, `DATABASE_UNAVAILABLE` when it is configured
  but unreachable — instead of looking like a network failure. Logout stays
  best-effort (clears the cookie). The server listens before connecting to
  MongoDB, so a slow/unreachable database never delays the health check.

Previously these guards threw at boot: a deploy missing one dashboard
variable crash-looped, the previous version kept serving (no `/auth/config`,
no credentialed CORS), and the login banner blamed the network.

## Production checklist

1. **MongoDB Atlas** — create a cluster + database user; allow Render egress
   (Atlas network access; `0.0.0.0/0` only with a strong password, or use
   Render static IPs if available). Set `MONGODB_URI` on Render. The server
   runs `createIndexes()` for the auth and history models once MongoDB
   connects (unique email, partial-unique `googleId`, token-hash uniques,
   session/action-token TTLs), since `autoIndex` is off in production.
2. **Resend** — add and verify your sending domain (SPF/DKIM DNS records),
   create an API key, set `RESEND_API_KEY` and `AUTH_EMAIL_FROM` on Render.
   Without them, verification/reset emails silently do not send in production
   (error logged) — users can still sign in, but cannot reset passwords.
3. **Google Cloud Console** — OAuth consent screen (external, app name/logo,
   support email; publish it), then Credentials → OAuth client ID → **Web
   application**. Authorized redirect URI:
   `https://<your-api>.onrender.com/api/v1/auth/google/callback` (exact match,
   including prefix). Set the three `GOOGLE_*` vars on Render. The client
   shows the Google button only when `GET /auth/config` says enabled.
4. **Render** — Blueprint-managed service (so `AUTH_JWT_SECRET` is generated).
   Set `APP_URL=https://<client-domain>`,
   `CORS_ORIGINS=https://<client-domain>` (exact, no trailing slash, add
   preview origins explicitly if needed — no wildcards), `MONGODB_URI`, and
   the Resend/Google vars above. Remove any legacy `AUTH_TOKEN_TTL_HOURS`.
   After deploy, expect one forced re-login for existing users.
5. **Vercel (client)** — ensure API calls use `credentials: 'include'` and
   the API base URL points at the Render origin. The refresh cookie is
   `SameSite=None; Secure; HttpOnly`, scoped to `/api/v1/auth` on the API
   domain; the OAuth state cookie is `SameSite=Lax; Secure` (sent on the
   top-level GET callback). If the client and API later share a registrable
   domain (e.g. `app.example.com` + `api.example.com`), you may set
   `AUTH_COOKIE_SAME_SITE=lax` for stronger CSRF posture.
6. **Smoke test** — `GET /health` shows `auth: { configured: true, ready:
   true, issues: [] }`; sign up (verification email arrives, link verifies),
   refresh rotation in devtools (cookie value changes), logout, forgot/reset,
   Google sign-in + account linking, and `GET /auth/config`.

## Security notes & limitations

- Refresh/action tokens are hashed at rest; a database leak yields no usable
  tokens. Access JWTs are stateless but short-lived and epoch-revocable.
- Cookie auth + credentialed CORS with an exact-origin allowlist is the CSRF
  defence for `POST /auth/refresh|logout` (cross-site form posts cannot read
  responses, and rotation makes a ridden refresh mostly self-defeating);
  state-changing account operations additionally require the Bearer token.
- Login lockout and rate-limit counters are **in-memory**: correct for the
  current single Render instance; move to Redis/Mongo before scaling to
  multiple instances. File stores are dev-only for the same reason.
- No MFA, no session/device management UI (sessions store `userAgent` +
  timestamps, so one can be built), no email-change flow, and account
  deletion is a manual database operation. Verification is not enforced for
  sign-in (see decisions above).
- Rotating `AUTH_JWT_SECRET` invalidates all access tokens and in-flight
  Google flows (refresh cookies keep working — users recover transparently).
