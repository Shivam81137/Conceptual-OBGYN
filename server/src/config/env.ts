import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

/**
 * Environment contract, validated once at boot.
 *
 * Boot resilience rule (2026-12-31 login outage): the ONLY production
 * misconfiguration that hard-fails boot is a weak/default AUTH_JWT_SECRET —
 * signing tokens with a known key is truly unsafe. Everything else
 * (missing/invalid MONGODB_URI, APP_URL, CORS_ORIGINS, incomplete
 * Resend/Google sets, cookie attribute mismatch) must NOT crash-loop the
 * whole API: the process boots, /health stays up and reports auth-readiness
 * issue codes, the affected feature is disabled, and auth/history endpoints
 * answer a clear 503 (AUTH_NOT_CONFIGURED / DATABASE_UNAVAILABLE) instead of
 * the client seeing an unreachable server. Invalid optional values are
 * sanitised to safe defaults below and recorded as issues, never thrown.
 */

export type ProductionConfigIssueCode =
  | 'AUTH_JWT_SECRET_WEAK'
  | 'NODE_ENV_INVALID'
  | 'MONGODB_URI_MISSING'
  | 'MONGODB_URI_INVALID'
  | 'CORS_ORIGINS_WILDCARD'
  | 'CORS_ORIGINS_INVALID'
  | 'CORS_ORIGINS_MISSING_EXACT_ORIGIN'
  | 'APP_URL_INVALID'
  | 'APP_URL_NOT_HTTPS'
  | 'RESEND_INCOMPLETE'
  | 'GOOGLE_INCOMPLETE'
  | 'GOOGLE_REDIRECT_URI_INVALID'
  | 'AUTH_COOKIE_SAMESITE_SECURE_MISMATCH';

export interface ProductionConfigIssue {
  code: ProductionConfigIssueCode;
  message: string;
  /** Fatal issues refuse boot; everything else degrades one feature. */
  fatal: boolean;
}

/** Issues recorded while sanitising raw values during schema parsing. */
const sanitizationIssues: ProductionConfigIssue[] = [];
const recordSanitizationIssue = (code: ProductionConfigIssueCode, message: string): void => {
  if (!sanitizationIssues.some((issue) => issue.code === code)) {
    sanitizationIssues.push({ code, message, fatal: false });
  }
};

/** Optional string where an empty dashboard value means "not configured". */
const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
  z.string().trim().min(1).optional(),
);

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Optional URL where an invalid dashboard value disables the feature (with a
 * recorded issue) instead of crash-looping boot on a zod error.
 */
const optionalHttpUrl = (issueCode: ProductionConfigIssueCode, issueMessage: string) =>
  z.preprocess((value) => {
    if (typeof value !== 'string' || value.trim().length === 0) return undefined;
    const trimmed = value.trim();
    if (!isHttpUrl(trimmed)) {
      recordSanitizationIssue(issueCode, issueMessage);
      return undefined;
    }
    return trimmed;
  }, z.string().trim().url().optional());

/**
 * Case-insensitive enum (`Lax`, `NONE`, `True` in a dashboard all work).
 * An unrecognised value falls back to the first entry (the safe `auto`/`info`
 * default at every call site) instead of failing boot.
 */
const lowerEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((value) => {
    if (typeof value !== 'string' || value.trim().length === 0) return undefined;
    const lowered = value.trim().toLowerCase();
    return (values as readonly string[]).includes(lowered) ? lowered : values[0];
  }, z.enum(values));

/** Integer with a safe fallback: a typo'd dashboard number never crashes boot. */
const tolerantInt = (fallback: number, min: number, max: number) =>
  z.preprocess((value) => {
    const parsed = typeof value === 'string' && value.trim().length > 0 ? Number(value) : NaN;
    return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
  }, z.number().int());

/** Body-size limit (`100kb`, `1mb`); anything else falls back. */
const bodyLimit = (fallback: string) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && /^\d+(b|kb|mb|gb)?$/i.test(value.trim()) ? value.trim().toLowerCase() : fallback,
    z.string(),
  );

const envSchema = z.object({
  /*
   * An unrecognised NODE_ENV (dashboard typo) resolves to `production` — the
   * safe side (no file-store auth, Secure cookies) — and is reported as an
   * issue, rather than crash-looping or silently running as development.
   */
  NODE_ENV: z.preprocess((value) => {
    if (typeof value !== 'string' || value.trim().length === 0) return undefined;
    const lowered = value.trim().toLowerCase();
    if (lowered === 'development' || lowered === 'test' || lowered === 'production') return lowered;
    recordSanitizationIssue(
      'NODE_ENV_INVALID',
      `NODE_ENV "${value.trim()}" is not development/test/production; treating this deployment as production.`,
    );
    return 'production';
  }, z.enum(['development', 'test', 'production']).default('development')),
  PORT: tolerantInt(5000, 1, 65535),
  API_PREFIX: z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim().startsWith('/') && !/\s/.test(value.trim())
        ? value.trim().replace(/\/+$/, '') || '/api/v1'
        : '/api/v1',
    z.string(),
  ),
  LOG_LEVEL: lowerEnum(['info', 'debug', 'warn', 'error', 'silent'] as const).default('info'),

  MONGODB_URI: optionalString,
  MONGODB_CONNECT_TIMEOUT_MS: tolerantInt(5000, 100, 120_000),
  MONGODB_MAX_RETRIES: tolerantInt(5, 0, 20),

  /*
   * Credentialed CORS (the refresh cookie) means origins must be exact in
   * production — wildcard entries are dropped from the effective allowlist
   * (never reflected with credentials) and reported as an issue below. The
   * default is localhost only; production should list the real client
   * origin(s). An https APP_URL origin is always added to the allowlist.
   */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
  RATE_LIMIT_WINDOW_MS: tolerantInt(60_000, 1000, 3_600_000),
  RATE_LIMIT_MAX: tolerantInt(180, 1, 100_000),
  JSON_BODY_LIMIT: bodyLimit('100kb'),
  /** Larger limit only for the study-history sync endpoint. */
  HISTORY_BODY_LIMIT: bodyLimit('1mb'),

  /* Auth — student accounts. The default secret is for local development only. */
  /*
   * No schema minimum: a short/empty secret must reach the production guard,
   * which is the one fatal check (weak signing key). Empty = unset = the dev
   * placeholder, which production then refuses.
   */
  AUTH_JWT_SECRET: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length > 0 ? value : undefined),
    z.string().default('dev-only-secret-change-me-before-deploying'),
  ),
  /**
   * Deprecated and unused: access tokens are short-lived now
   * (AUTH_ACCESS_TOKEN_TTL_MINUTES) and longevity comes from the rotating
   * refresh cookie. Kept in the schema so an old Render value cannot crash boot.
   */
  AUTH_TOKEN_TTL_HOURS: tolerantInt(0, 0, 24 * 90).optional(),
  /** Short-lived bearer access JWT lifetime. */
  AUTH_ACCESS_TOKEN_TTL_MINUTES: tolerantInt(15, 1, 24 * 60),
  /** Rotating opaque refresh-token (cookie) lifetime; slides on each refresh. */
  AUTH_REFRESH_TOKEN_TTL_DAYS: tolerantInt(30, 1, 365),
  AUTH_COOKIE_NAME: z.preprocess(
    (value) =>
      typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value.trim()) ? value.trim() : undefined,
    z.string().default('obgyn_refresh'),
  ),
  /**
   * `auto` = Lax in development/test, None in production (the Vercel client and
   * Render API are cross-site, so the refresh cookie must be SameSite=None).
   */
  AUTH_COOKIE_SAME_SITE: lowerEnum(['auto', 'lax', 'none', 'strict'] as const).default('auto'),
  /** `auto` = Secure in production (and whenever SameSite=None), insecure locally. */
  AUTH_COOKIE_SECURE: lowerEnum(['auto', 'true', 'false'] as const).default('auto'),
  /** Public client origin: email links and Google callback redirects land here. */
  APP_URL: z.preprocess((value) => {
    if (typeof value !== 'string' || value.trim().length === 0) return undefined;
    const trimmed = value.trim();
    if (!isHttpUrl(trimmed)) {
      recordSanitizationIssue(
        'APP_URL_INVALID',
        'APP_URL is not a valid http(s) URL; email links and OAuth redirects are disabled until it is fixed.',
      );
      return undefined;
    }
    return trimmed;
  }, z.string().trim().url().default('http://localhost:5173')),
  /** Transactional email via Resend. Both or neither (see production guard). */
  RESEND_API_KEY: optionalString,
  /** e.g. `Conceptual OBGYN <auth@yourdomain.example>` — domain verified in Resend. */
  AUTH_EMAIL_FROM: optionalString,
  /** Google OAuth (authorization code + PKCE). All three or none. */
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  /** Must exactly match a redirect URI registered in Google Cloud Console. */
  GOOGLE_REDIRECT_URI: optionalHttpUrl(
    'GOOGLE_REDIRECT_URI_INVALID',
    'GOOGLE_REDIRECT_URI is not a valid http(s) URL; Google sign-in is disabled until it is fixed.',
  ),
  /** Used when MongoDB is unavailable so signup still works in local development. */
  AUTH_FILE_STORE_PATH: z.string().default('.data/users.json'),
  AUTH_SESSION_FILE_STORE_PATH: z.string().default('.data/sessions.json'),
  AUTH_ACTION_TOKEN_FILE_STORE_PATH: z.string().default('.data/auth-tokens.json'),

  HISTORY_FILE_STORE_PATH: z.string().default('.data/history.json'),

  AI_EMBEDDING_DIMENSIONS: tolerantInt(384, 1, 8192),
  AI_CHUNK_TOKENS: tolerantInt(180, 1, 100_000),
  AI_SUMMARY_SENTENCES: tolerantInt(6, 1, 20),
  AI_VECTOR_STORE: lowerEnum(['memory', 'mongo'] as const).default('memory'),
  AI_UPLOAD_MAX_BYTES: tolerantInt(10 * 1024 * 1024, 1, 1024 * 1024 * 1024),

  /* OmniRoute — self-hosted OpenAI-compatible gateway; the primary hop. */
  OMNIROUTE_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  OMNIROUTE_BASE_URL: z.preprocess(
    (value) => (typeof value === 'string' && isHttpUrl(value.trim()) ? value.trim() : undefined),
    z.string().url().default('http://localhost:20128/v1'),
  ),
  OMNIROUTE_MODEL: z.string().default('auto/best-chat'),
  OMNIROUTE_TIMEOUT_MS: tolerantInt(60_000, 1000, 180_000),

  /* Gemini — optional. Without a key, or when unreachable, the chain degrades. */
  GEMINI_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  GEMINI_TIMEOUT_MS: tolerantInt(30_000, 1000, 120_000),

  /* OpenRouter — optional aggregator for open-source models (Gemma, Llama, DeepSeek…). */
  OPENROUTER_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  OPENROUTER_MODEL: z.string().default('google/gemma-4-31b-it:free'),
  OPENROUTER_TIMEOUT_MS: tolerantInt(30_000, 1000, 120_000),

  /* Groq — optional open-source (Llama) engine. */
  GROQ_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  GROQ_TIMEOUT_MS: tolerantInt(30_000, 1000, 120_000),

  /* Pollinations — keyless open-source text API; the always-available live engine. */
  POLLINATIONS_ENABLED: z.preprocess(
    (value) => {
      const lowered = typeof value === 'string' ? value.trim().toLowerCase() : '';
      return ['0', '1', 'true', 'false'].includes(lowered) ? lowered : '1';
    },
    z.enum(['0', '1', 'true', 'false']).transform((value) => value === '1' || value === 'true'),
  ),
  POLLINATIONS_MODEL: z.string().default('openai-fast'),
  POLLINATIONS_TIMEOUT_MS: tolerantInt(25_000, 1000, 120_000),

  /* Overall budget for the whole live-provider chain. The worst-case chain
     (60+30+30+30+25s) outlives the client's ~90s request timeout, so the
     service stops starting new providers once this deadline passes and
     serves the curated/honest fallback instead. */
  AI_PROVIDER_DEADLINE_MS: tolerantInt(75_000, 5_000, 120_000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  /*
   * With the tolerant schema above this should be unreachable for dashboard
   * values; it remains as a last-resort readable failure for shapes the
   * sanitisers do not cover, instead of an undefined deep in a controller.
   */
  const issues = parsed.error.issues
    .map((issue) => `  · ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${issues}\n\nCopy server/.env.example to server/.env and retry.`);
}

const raw = parsed.data;

/** The subset of configuration the production assessment reasons about. */
export interface ProductionEnvInput {
  NODE_ENV: string;
  AUTH_JWT_SECRET: string;
  MONGODB_URI?: string | undefined;
  CORS_ORIGINS: string;
  APP_URL: string;
  RESEND_API_KEY?: string | undefined;
  AUTH_EMAIL_FROM?: string | undefined;
  GOOGLE_CLIENT_ID?: string | undefined;
  GOOGLE_CLIENT_SECRET?: string | undefined;
  GOOGLE_REDIRECT_URI?: string | undefined;
  AUTH_COOKIE_SAME_SITE: string;
  AUTH_COOKIE_SECURE: string;
}

export const parseCorsOrigins = (value: string): string[] =>
  value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

/** An exact http(s) origin: scheme + host (+port), no path/query/fragment. */
export const isExactOrigin = (value: string): boolean => {
  if (value.includes('*')) return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      url.origin === value
    );
  } catch {
    return false;
  }
};

const isLocalOrigin = (value: string): boolean => {
  try {
    const { hostname } = new URL(value);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
};

export const isValidMongoUri = (value: string | undefined): boolean =>
  typeof value === 'string' && /^mongodb(\+srv)?:\/\/.+/.test(value.trim());

/**
 * Pure production-configuration assessment (unit-tested in tests/auth.test.ts).
 * Only a weak/default AUTH_JWT_SECRET is fatal. Every other problem degrades
 * exactly one feature (auth 503, email/Google disabled, CORS entries dropped)
 * while the API keeps booting and serving — a missing dashboard variable must
 * never again crash-loop the whole service behind a stale deploy.
 * Non-production environments are intentionally permissive.
 */
export const assessProductionEnv = (input: ProductionEnvInput): ProductionConfigIssue[] => {
  if (input.NODE_ENV !== 'production') return [];
  const issues: ProductionConfigIssue[] = [];
  const add = (code: ProductionConfigIssueCode, message: string, fatal = false): void => {
    issues.push({ code, message, fatal });
  };

  if (input.AUTH_JWT_SECRET.startsWith('dev-only-secret') || input.AUTH_JWT_SECRET.length < 32) {
    add(
      'AUTH_JWT_SECRET_WEAK',
      'AUTH_JWT_SECRET must be a random value of at least 32 characters in production.',
      true,
    );
  }
  if (!input.MONGODB_URI) {
    add(
      'MONGODB_URI_MISSING',
      'MONGODB_URI is not set: auth/history answer 503 AUTH_NOT_CONFIGURED (accounts must not fall back to local files). Set MONGODB_URI on the server.',
    );
  } else if (!isValidMongoUri(input.MONGODB_URI)) {
    add(
      'MONGODB_URI_INVALID',
      'MONGODB_URI is not a mongodb:// or mongodb+srv:// URI: auth/history answer 503 AUTH_NOT_CONFIGURED until it is fixed.',
    );
  }
  const origins = parseCorsOrigins(input.CORS_ORIGINS);
  if (origins.some((origin) => origin.includes('*'))) {
    add(
      'CORS_ORIGINS_WILDCARD',
      'CORS_ORIGINS contains a wildcard: wildcard entries are ignored in production (credentialed CORS reflects exact origins only). List the exact client origin instead.',
    );
  }
  if (origins.some((origin) => !origin.includes('*') && !isExactOrigin(origin))) {
    add(
      'CORS_ORIGINS_INVALID',
      'CORS_ORIGINS contains entries that are not exact origins (scheme://host[:port], no path): those entries are ignored.',
    );
  }
  const exactOrigins = origins.filter(isExactOrigin);
  /* An https APP_URL origin is auto-allowed, so it satisfies this check. */
  if (!exactOrigins.some((origin) => !isLocalOrigin(origin)) && !input.APP_URL.startsWith('https://')) {
    add(
      'CORS_ORIGINS_MISSING_EXACT_ORIGIN',
      'CORS_ORIGINS lists no non-localhost exact origin: browsers on the deployed client will be blocked by CORS. Set CORS_ORIGINS to the exact client origin (an https APP_URL origin is allowed automatically).',
    );
  }
  if (!input.APP_URL.startsWith('https://')) {
    add(
      'APP_URL_NOT_HTTPS',
      'APP_URL is not an https:// URL: verification/reset email links are disabled in production until APP_URL is the https client origin.',
    );
  }
  if (Boolean(input.RESEND_API_KEY) !== Boolean(input.AUTH_EMAIL_FROM)) {
    add(
      'RESEND_INCOMPLETE',
      'RESEND_API_KEY and AUTH_EMAIL_FROM must be set together (or both left unset): transactional email is disabled.',
    );
  }
  const googleParts = [input.GOOGLE_CLIENT_ID, input.GOOGLE_CLIENT_SECRET, input.GOOGLE_REDIRECT_URI].filter(Boolean);
  if (googleParts.length > 0 && googleParts.length < 3) {
    add(
      'GOOGLE_INCOMPLETE',
      'GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must be set together (or all left unset): Google sign-in is disabled.',
    );
  }
  /* `auto` resolves to SameSite=None + Secure in production, which is valid;
     an explicit insecure cookie paired with None is overridden to Secure
     (browsers reject insecure None cookies) and reported here. */
  if (input.AUTH_COOKIE_SAME_SITE === 'none' && input.AUTH_COOKIE_SECURE === 'false') {
    add(
      'AUTH_COOKIE_SAMESITE_SECURE_MISMATCH',
      'AUTH_COOKIE_SAME_SITE=none with AUTH_COOKIE_SECURE=false is invalid: the refresh cookie is forced Secure. Set AUTH_COOKIE_SECURE=true (or auto).',
    );
  }
  return issues;
};

/** Back-compat: human-readable production problems (fatal and degraded). */
export const validateProductionEnv = (input: ProductionEnvInput): string[] =>
  assessProductionEnv(input).map((issue) => issue.message);

const isProduction = raw.NODE_ENV === 'production';
const productionIssues: ProductionConfigIssue[] = isProduction
  ? [...sanitizationIssues, ...assessProductionEnv(raw)]
  : sanitizationIssues;

const fatalIssues = productionIssues.filter((issue) => issue.fatal);
if (fatalIssues.length > 0) {
  throw new Error(
    `Refusing to boot with unsafe production configuration:\n${fatalIssues.map((issue) => `  · ${issue.message}`).join('\n')}`,
  );
}

/* Loud, once, at boot — the operator's first clue in the Render log. The same
   codes are exposed (without secrets) on /health and /auth/config. Logger
   cannot be used here: it imports this module. */
for (const issue of productionIssues) {
  const line = `[config] ${issue.code}: ${issue.message}`;
  if (isProduction) console.error(line);
  else console.warn(line);
}
if (isProduction && productionIssues.length > 0) {
  console.error(
    '[config] API is booting in a degraded state: /health reports auth readiness; fix the variables above to restore sign-in.',
  );
}

const authCookieSameSite: 'Lax' | 'None' | 'Strict' =
  raw.AUTH_COOKIE_SAME_SITE === 'auto'
    ? isProduction
      ? 'None'
      : 'Lax'
    : raw.AUTH_COOKIE_SAME_SITE === 'none'
      ? 'None'
      : raw.AUTH_COOKIE_SAME_SITE === 'strict'
        ? 'Strict'
        : 'Lax';
/* SameSite=None cookies are only accepted by browsers with Secure, so an
   explicit AUTH_COOKIE_SECURE=false can never win over None. */
const authCookieSecure =
  authCookieSameSite === 'None'
    ? true
    : raw.AUTH_COOKIE_SECURE === 'auto'
      ? isProduction
      : raw.AUTH_COOKIE_SECURE === 'true';

const appUrl = raw.APP_URL.replace(/\/+$/, '');
const appUrlIsHttps = appUrl.startsWith('https://');
const mongoConfigured = isValidMongoUri(raw.MONGODB_URI);

/**
 * Effective credentialed-CORS allowlist. Production: exact origins only —
 * wildcards/invalid entries are dropped, never reflected — plus the https
 * APP_URL origin (operator-configured client origin), so setting APP_URL
 * alone is enough for the deployed client to reach auth. Development keeps
 * wildcard patterns for local/preview experimentation.
 */
const configuredCorsOrigins = parseCorsOrigins(raw.CORS_ORIGINS);
const corsOrigins = isProduction
  ? [...new Set([...configuredCorsOrigins.filter(isExactOrigin), ...(appUrlIsHttps ? [new URL(appUrl).origin] : [])])]
  : configuredCorsOrigins;

export const env = {
  ...raw,
  /** Normalised: no trailing slash, so `${APP_URL}/?verify_token=…` is exact. */
  APP_URL: appUrl,
  isProduction,
  isDevelopment: raw.NODE_ENV === 'development',
  /** Effective allowlist actually reflected by credentialed CORS. */
  corsOrigins,
  /** CORS_ORIGINS as configured, before production filtering. */
  configuredCorsOrigins,
  /** Resolved cookie attributes (see AUTH_COOKIE_SAME_SITE / AUTH_COOKIE_SECURE). */
  authCookieSameSite,
  authCookieSecure,
  /** A syntactically valid MONGODB_URI is present (reachability is separate). */
  mongoConfigured,
  /**
   * Auth can safely operate once the database is reachable. In production
   * that requires a configured MongoDB — never the dev file store.
   */
  authConfigured: !isProduction || mongoConfigured,
  /** Non-fatal configuration problems, for /health and operator logs. */
  productionIssues,
  authIssueCodes: productionIssues.map((issue) => issue.code),
  /** Google sign-in is offered only when fully configured. */
  googleEnabled: Boolean(raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET && raw.GOOGLE_REDIRECT_URI),
  /**
   * Transactional email is sent only when fully configured AND (in
   * production) links land on an https APP_URL — emailed reset tokens must
   * never be sent to a plaintext origin.
   */
  resendEnabled:
    Boolean(raw.RESEND_API_KEY && raw.AUTH_EMAIL_FROM) && (!isProduction || appUrlIsHttps),
} as const;

/**
 * Auth readiness for /health and /auth/config: static configuration plus live
 * database reachability. Codes only — never secret values.
 */
export const getAuthReadiness = (
  databaseReady: boolean,
): {
  configured: boolean;
  ready: boolean;
  issues: ProductionConfigIssueCode[];
  googleEnabled: boolean;
  emailEnabled: boolean;
} => ({
  configured: env.authConfigured,
  ready: env.isProduction ? env.authConfigured && databaseReady : true,
  issues: [...env.authIssueCodes],
  googleEnabled: env.googleEnabled,
  emailEnabled: env.resendEnabled,
});

/**
 * CORS origin matcher. The matched origin is reflected (never `*`) and
 * credentials are allowed. In production `env.corsOrigins` contains exact
 * origins only; wildcard patterns (`https://*.vercel.app`, `*`) can only
 * match in development/test.
 */
export const isOriginAllowed = (origin: string): boolean =>
  env.corsOrigins.some((pattern) => {
    if (pattern === '*') return true;
    if (!pattern.includes('*')) return pattern === origin;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`, 'i').test(origin);
  });

export type Env = typeof env;
