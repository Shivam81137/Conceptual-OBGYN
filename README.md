# Conceptual OBGYN

**A next-generation, offline-ready revision workspace for Obstetrics & Gynaecology — UG and PG aspirants.**

A layered spatial-glass PWA with two track portals (UG / PG) and three revision utilities: a searchable high-yield module navigator, an interactive clinical simulator, and an active-recall flashcard engine. Backed by a modular Express API with SM-2 spaced repetition and a RAG AI studio.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node](https://img.shields.io/badge/Node-%3E%3D20.10-green)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org/)
[![React 18](https://img.shields.io/badge/React-18-blue)](https://react.dev/)
[![PWA](https://img.shields.io/badge/PWA-Workbox-purple)](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps)

---

## What it is

Conceptual OBGYN is a distraction-free, keyboard-first revision surface for medical students. It paints instantly offline, persists progress in `localStorage`, and reconciles with a live module index when the API is reachable.

| Surface | What it does |
|---------|-------------|
| **Landing (`/`)** | Glass bento workspace: capsule navbar, editorial header, two rich track portals (UG · PG), and three revision utilities — Daily Pearl (crossfade cycle), Visual Atlas (fan-out thumbnails), Revision Engine (7-day rhythm + offline pulse). Keyboard shortcuts: `1`/`2` spotlight a portal, `⌘K` opens quick recall. |
| **Revision Studio (`/track/ug`, `/track/pg`)** | Three-pane glass workspace: searchable module navigator with completion rings and `🔥 High Yield` weightage; center canvas with Visual Concept Notes (causal flows, comparison tables, examiner traps), Active Recall Flashcards (3D flip, Again / Good / Easy), and — on UG modules — an Interactive Clinical Simulator (menstrual-cycle scrubber, partograph); a 3-question MCQ rail with instant feedback and an **Ask AI Why →** hand-off. |
| **Clinical AI Studio** | Medical-education AI assistant for MBBS, NEET-PG, INI-CET and MD/MS students across all subjects, specialised in OB-GYN via the 40-module library. Ask a doubt, summarise PDF/TXT notes, generate flashcards or MCQs, with UG/PG depth modes and conversation follow-ups. Rich markdown answers (comparison tables, bold dosages) with a High-Yield Exam Pearl, follow-up chips, source/grounding labels and one-tap **Save to Quick Recall (⌘K)**. Provider chain with curated OB-GYN vault fallback; when no live model is reachable, general-medicine questions get an honest unavailable notice rather than a fabricated answer. See `CLINICAL_AI_MEDICAL_EDUCATION_AUDIT.md`. |
| **PWA shell** | Workbox service worker, runtime caching, `navigateFallback: /index.html` for deep links offline, auto-generated icons, install prompt. |
| **Intelligence API** | Controller → service → repository layering, zod-validated contracts, SM-2 spaced repetition, RAG summarisation scaffolding (pluggable embedder + vector store, MMR summariser). |

---

## Tech stack

**Client** — React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, TanStack Query, Zustand, Lucide React, React Markdown, Workbox PWA.

**Server** — Node.js, Express (strict TS, ESM), Mongoose/MongoDB 7, Zod, Helmet, CORS, Express Rate Limit, Multer, pdf-parse, @google/genai.

---

## Screenshots

> Add screenshots here — landing bento, studio directory, AI studio card, simulator views.

---

## Quick start

### Prerequisites

- Node.js ≥ 20.10
- npm ≥ 10
- MongoDB 7 (optional — the API boots without it and serves a seed snapshot)

### Run locally

```bash
# 1 — clone and install (also generates PWA icons via postinstall)
git clone https://github.com/Shivam81137/Conceptual-OBGYN.git
cd Conceptual-OBGYN
npm install

# 2 — run client (5173) and API (5000) together
npm run dev
```

Open **http://localhost:5173**. The landing is static and paints instantly; the Revision Studio workspaces paint from the curated corpus and then reconcile with the live module index.

To try the in-page editor locally, open `http://localhost:5173/track/pg?edit=1` (or `/track/ug?edit=1`) and press **Edit module**. Local saves use the same `/api/content` contract as production and are written to `client/.data/` (git-ignored), so no Blob store is needed for development.

### With MongoDB (optional, for live data)

```bash
# start MongoDB 7 via docker compose
docker compose up -d

# load the curated revision corpus
npm run seed

# configure server environment
cp server/.env.example server/.env
```

When MongoDB is reachable and seeded, `GET /api/v1/tracks/summary` reports `"source": "live"`; otherwise the repository transparently serves the in-memory seed snapshot (`"source": "seed"`).

### Production build

```bash
npm run build      # client → client/dist (with service worker), server → server/dist
npm run preview    # serve the built PWA on :4173
npm start          # run the compiled API on :5000
```

---

## Deployment

| Piece | Host | Config |
|-------|------|--------|
| PWA client | Vercel | `vercel.json` builds `build:client`, outputs `client/dist` |
| API | Render | `render.yaml`, health check `/health` |

**Environment variables (Render, `sync: false` — set in dashboard, never commit):**

- `MONGODB_URI` (required in production), `CORS_ORIGINS` (exact client origin, no wildcards), `APP_URL` (exact https client URL), `GEMINI_API_KEY`, `GROQ_API_KEY`
- Auth email/Google (optional, complete sets only): `RESEND_API_KEY` + `AUTH_EMAIL_FROM`; `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` + `GOOGLE_REDIRECT_URI` — see [AUTHENTICATION.md](AUTHENTICATION.md)
- `GROQ_MODEL` defaults to `openai/gpt-oss-120b`

**API routing:** The client calls the Render API directly; `vercel.json` rewrites `/api/v1/:path*` to Render so older cached bundles and direct links keep working. Override with `VITE_API_BASE_URL` if the API moves.

### Doctor content editing

The deployed site lets a doctor correct module text in place — no code, no local build, no account, no setup.

1. By default, edits are stored in a hosted MantleDB namespace (`conceptual-obgyn-content-7f3a9c2e`) so every device opening the same deployment sees the same published text immediately. Each track and each module has its own record; saves advance a shared per-track version and stale saves are rejected with a conflict prompt.
2. Send the doctor the unlock link for their track:
   - PG: `https://<your-deployment>/track/pg?edit=1`
   - UG: `https://<your-deployment>/track/ug?edit=1`
3. The link reveals an **Edit module** button. Edits are saved per module with **Save**, **Discard**, or **Revert**. The unlock is remembered in that browser, so the doctor can return to the plain URL afterwards. To relock a shared browser, open the same link with `?edit=0` instead.

Edits are stored as overrides and merged over the bundled modules. This version edits existing text (headings, notes, tables, flashcards, MCQs) only; adding, removing or reordering modules still needs a code change. To switch to a private Vercel Blob store instead, connect the store (**Storage → Create Database → Blob**, private access) so `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` exists, or set `CONTENT_STORE=blob`; `CONTENT_STORE=mantle` forces the hosted store even when Blob credentials exist. Redeploy after changing the choice.

> **Warning — the save endpoint is open.** `/api/content` accepts writes without a password so the doctor needs no account. It validates shape, caps request size, rejects cross-origin browser writes and rate-limits saves, but none of that is access control. Share the deployment only with people who should edit, and use Vercel **Deployment Protection** (or add auth) if the site must be public.

---

## Scripts (root)

| Script | Description |
|--------|-------------|
| `npm run dev` | Client + API concurrently (Vite proxying `/api` → `:5000`) |
| `npm run dev:client` / `dev:server` | Workspace shortcuts |
| `npm run build` | Type-checked production build of both workspaces |
| `npm run build:client` / `build:server` | Workspace builds (`build:client` also regenerates `api/content.js`) |
| `npm run build:api` | Bundle `content-api/content.ts` into `api/content.js` for Vercel |
| `npm run typecheck` | Strict TypeScript check for both workspaces |
| `npm run preview` | Preview the built PWA (`:4173`) |
| `npm start` | Start the compiled Express API |
| `npm run seed` | Seed MongoDB with the curated revision corpus |
| `npm run icons` | Regenerate the PWA icon set |

---

## Environment variables

### Client (`client/.env.example`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `VITE_API_BASE_URL` | *(empty)* | Leave empty: localhost uses the Vite proxy (`/api/v1`), deployed builds call the Render API directly. Only set an absolute `https://…` URL for staging/self-hosting — never copy `/api/v1` into Vercel |
| `VITE_ENABLE_SW_IN_DEV` | `false` | Register service worker under `vite dev` |

### Server (`server/.env.example`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `NODE_ENV` | `development` | `development` \| `test` \| `production` |
| `PORT` | `5000` | HTTP port |
| `API_PREFIX` | `/api/v1` | Route prefix |
| `LOG_LEVEL` | `info` | `debug` \| `info` \| `warn` \| `error` \| `silent` |
| `MONGODB_URI` | *(empty = seed mode)* | Mongo connection string (required in production) |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:4173` | Exact-origin allowlist (credentialed CORS; wildcards rejected in production) |
| `APP_URL` | `http://localhost:5173` | Public client URL for auth email links + Google redirects (https in production) |
| `AUTH_JWT_SECRET` | dev placeholder | Access-token signing key (≥32 chars in production; Render generates it) |
| `AUTH_ACCESS_TOKEN_TTL_MINUTES` / `AUTH_REFRESH_TOKEN_TTL_DAYS` | `15` / `30` | Access JWT / rotating refresh-cookie lifetimes |
| `AUTH_COOKIE_NAME` / `AUTH_COOKIE_SAME_SITE` / `AUTH_COOKIE_SECURE` | `obgyn_refresh` / `auto` / `auto` | Refresh cookie; `auto` = Lax+insecure locally, None+Secure in production |
| `RESEND_API_KEY` / `AUTH_EMAIL_FROM` | — | Transactional auth email via Resend (both or neither) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | — | Google sign-in (all three or none) |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | `60000` / `180` | Global read limiter |
| `GEMINI_API_KEY` / `GEMINI_MODEL` / `GEMINI_TIMEOUT_MS` | — / `gemini-3.8-flash` / `30000` | Lead provider for AI Studio |
| `GROQ_API_KEY` / `GROQ_MODEL` / `GROQ_TIMEOUT_MS` | — / `openai/gpt-oss-120b` / `30000` | Groq GPT-OSS hop |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` / `OPENROUTER_TIMEOUT_MS` | — / `google/gemma-4-31b-it:free` / `30000` | Open-source aggregator hop |
| `POLLINATIONS_ENABLED` / `POLLINATIONS_MODEL` / `POLLINATIONS_TIMEOUT_MS` | `1` / `openai-fast` / `25000` | Keyless open-source text hop |

Every AI hop is optional — a missing or failing provider is parked by a circuit breaker and the next one answers, ending at the curated clinical vault. `POST /ai/obgyn-assist` always responds.

---

## Authentication

Email/password accounts (scrypt, per-account lockout), email verification,
password reset, optional Google sign-in (authorization code + PKCE), 15-minute
access JWTs held in memory, and rotating HttpOnly refresh-token cookies with
reuse/theft detection. Unverified users may sign in (`emailVerified` is a
prompt flag). Full contract, env table, security decisions and the
Atlas/Resend/Google/Render/Vercel production checklist:
**[AUTHENTICATION.md](AUTHENTICATION.md)**.

---

## API surface (`/api/v1`)

| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/auth/config` | `{ googleEnabled }` |
| `POST` | `/auth/signup` · `/auth/login` | `AuthSession` (15-min access JWT) + HttpOnly refresh cookie |
| `POST` | `/auth/refresh` · `/auth/logout` | Rotate / revoke the refresh-cookie session |
| `POST` | `/auth/logout-all` | Revoke every session (Bearer) |
| `GET` | `/auth/me` | Current user (Bearer) |
| `POST` | `/auth/verify-email` · `/auth/resend-verification` | Email verification (resend always `{ok:true}`) |
| `POST` | `/auth/forgot-password` · `/auth/reset-password` | Password reset (forgot always `{ok:true}`) |
| `POST` | `/auth/change-password` | Change password (Bearer; revokes all sessions) |
| `GET` | `/auth/google` · `/auth/google/callback` | Google OAuth (PKCE), redirects back to `APP_URL` |
| `GET` | `/tracks/summary` | Both track summaries: metadata, concept nodes, metrics, counts, daily pearl |
| `GET` | `/tracks/health` | Track-data liveness + repository kind |
| `GET` | `/tracks/:track` | Single track (`NEET_UG` \| `NEET_PG`) |
| `GET` | `/tracks/:track/modules` | Curated Revision Studio module index |
| `GET` | `/revision/modules` | Paginated revision vault filtered by track / difficulty / image-based |
| `POST` | `/revision/reviews` | Record a review, returns the updated SM-2 schedule |
| `POST` | `/ai/summarise` | RAG pipeline: retrieve → rank (MMR) → summarise with provenance |
| `POST` | `/ai/obgyn-assist` | Clinical AI Studio: medical Q&A (all subjects, OB-GYN grounded), PDF/TXT summarisation, flashcards, MCQs, conversation history |
| `GET` | `/ai/obgyn-assist/status` | Provider + vault capabilities for the studio card |
| `GET` | `/ai/search` | Semantic-ish search over the indexed corpus |
| `GET` | `/health` | Service + database status (root, outside the prefix) |

Responses use a stable envelope: `{ success: true, requestId, data }`. The client re-validates every payload with zod.

---

## Project structure

```
conceptual-obgyn/
├── package.json              # npm workspaces root
├── docker-compose.yml        # MongoDB 7 for local development
├── vercel.json               # Vercel client config
├── render.yaml               # Render API blueprint
├── README.md
│
├── client/                   # React 18 + TS + Vite PWA
│   ├── src/
│   │   ├── components/       # Landing, Studio, UI primitives
│   │   ├── data/studio/      # Studio modules (modules/pg/NN-slug.ts), registry, types
│   │   ├── data/content/     # Pearls, visual atlas, AI demo content
│   │   ├── api/              # API client hooks
│   │   ├── store/            # Zustand stores (theme, recall, studio)
│   │   ├── hooks/            # PWA install, environment, theme
│   │   └── lib/              # Router, motion, utils
│   └── ...
│
└── server/                   # Node + Express (strict TS, ESM)
    ├── src/
    │   ├── modules/          # Tracks, revision (SM-2), AI (RAG + OBGYN studio)
    │   ├── models/           # Mongoose schemas
    │   ├── routes/           # Express route wiring (single API index)
    │   ├── data/             # Curated corpus, evidence, knowledge base
    │   └── middleware/       # Validation, rate limits, errors
    └── ...
```

---

## Architecture notes

- **Routing** — dependency-free `lib/router.ts` (`pushState` + `popstate`). Routes: `/`, `/track/ug`, `/track/pg`; legacy `/ug` and `/pg` rewrite via `replaceState`.
- **Contracts** — zod schemas are the source of truth; the client mirrors and validates responses at the edge.
- **Degradation** — `TracksRepository` is a port with Mongo and in-memory adapters, so the API, PWA, and offline snapshot all work with zero infrastructure.
- **Offline-first** — both Studio workspaces ship the full curated corpus for instant first paint; Workbox caches API responses; `offline.html` covers cold offline starts.
- **Persistence** — flashcard ratings, MCQ answers, and resume points live in `localStorage` (`conceptual-obgyn:studio-v1`); ⌘K recall vault in `conceptual-obgyn:recall-v1`.
- **Reduced motion** — all entrances are skipped when `prefers-reduced-motion: reduce` is set.
- **Security** — helmet CSP, exact-origin credentialed CORS, tiered rate limits, scrypt password hashing, rotating hashed refresh tokens with family revocation on reuse, zod-validated env/inputs (see [AUTHENTICATION.md](AUTHENTICATION.md)).

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `MongoServerError` on boot | Not fatal — API serves the seed snapshot. Run `docker compose up -d` and `npm run seed` for live data. |
| Studio shows "Curated · offline ready" | The client can't reach `/api/v1/tracks/:track/modules`. The workspace still works from the bundled corpus. Confirm the API is running on `:5000`. |
| Port already in use | Client: Vite picks the next port (or set `--port`). API: change `PORT` in `server/.env`. |
| Service worker serves stale assets | Disabled under `vite dev` unless `VITE_ENABLE_SW_IN_DEV=true`. In preview, clear site data once after a fresh build. |

---

## Contributing

1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Commit your changes (`git commit -m "feat: ..."`).
4. Push to the branch (`git push origin feat/your-feature`).
5. Open a Pull Request.

Please ensure `npm run typecheck` and `npm run build:client` pass before opening a PR.

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

*Conceptual OBGYN — layered glass, a living aurora, two portals, three utilities — zero noise.*

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for a navigation guide and how to add modules or backend features.
