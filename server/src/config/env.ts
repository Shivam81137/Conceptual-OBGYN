import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

/**
 * Fail-fast environment contract. Every runtime dependency is validated once at
 * boot, so misconfiguration surfaces as a readable message instead of an
 * undefined value deep inside a controller.
 */

/** Optional string where an empty dashboard value means "not configured". */
const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
  z.string().trim().url().optional(),
);

/** Case-insensitive enum (`Lax`, `NONE`, `True` in a dashboard all work). */
const lowerEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((value) => (typeof value === 'string' ? value.trim().toLowerCase() : value), z.enum(values));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(5000),
  API_PREFIX: z.string().startsWith('/').default('/api/v1'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),

  MONGODB_URI: optionalString,
  MONGODB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  MONGODB_MAX_RETRIES: z.coerce.number().int().nonnegative().default(5),

  /*
   * Credentialed CORS (the refresh cookie) means origins must be exact in
   * production — wildcards are rejected by validateProductionEnv below. The
   * default is localhost only; production must list the real client origin(s).
   */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(180),
  JSON_BODY_LIMIT: z.string().default('100kb'),
  /** Larger limit only for the study-history sync endpoint. */
  HISTORY_BODY_LIMIT: z.string().default('1mb'),

  /* Auth — student accounts. The default secret is for local development only. */
  AUTH_JWT_SECRET: z.string().min(16).default('dev-only-secret-change-me-before-deploying'),
  /**
   * Deprecated and unused: access tokens are short-lived now
   * (AUTH_ACCESS_TOKEN_TTL_MINUTES) and longevity comes from the rotating
   * refresh cookie. Kept in the schema so an old Render value cannot crash boot.
   */
  AUTH_TOKEN_TTL_HOURS: z.coerce.number().int().positive().max(24 * 90).optional(),
  /** Short-lived bearer access JWT lifetime. */
  AUTH_ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().max(24 * 60).default(15),
  /** Rotating opaque refresh-token (cookie) lifetime; slides on each refresh. */
  AUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(365).default(30),
  AUTH_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'AUTH_COOKIE_NAME may only contain letters, digits, _ and -')
    .default('obgyn_refresh'),
  /**
   * `auto` = Lax in development/test, None in production (the Vercel client and
   * Render API are cross-site, so the refresh cookie must be SameSite=None).
   */
  AUTH_COOKIE_SAME_SITE: lowerEnum(['auto', 'lax', 'none', 'strict'] as const).default('auto'),
  /** `auto` = Secure in production (and whenever SameSite=None), insecure locally. */
  AUTH_COOKIE_SECURE: lowerEnum(['auto', 'true', 'false'] as const).default('auto'),
  /** Public client origin: email links and Google callback redirects land here. */
  APP_URL: z.string().trim().url().default('http://localhost:5173'),
  /** Transactional email via Resend. Both or neither (see production guard). */
  RESEND_API_KEY: optionalString,
  /** e.g. `Conceptual OBGYN <auth@yourdomain.example>` — domain verified in Resend. */
  AUTH_EMAIL_FROM: optionalString,
  /** Google OAuth (authorization code + PKCE). All three or none. */
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  /** Must exactly match a redirect URI registered in Google Cloud Console. */
  GOOGLE_REDIRECT_URI: optionalUrl,
  /** Used when MongoDB is unavailable so signup still works in local development. */
  AUTH_FILE_STORE_PATH: z.string().default('.data/users.json'),
  AUTH_SESSION_FILE_STORE_PATH: z.string().default('.data/sessions.json'),
  AUTH_ACTION_TOKEN_FILE_STORE_PATH: z.string().default('.data/auth-tokens.json'),

  HISTORY_FILE_STORE_PATH: z.string().default('.data/history.json'),

  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(384),
  AI_CHUNK_TOKENS: z.coerce.number().int().positive().default(180),
  AI_SUMMARY_SENTENCES: z.coerce.number().int().positive().max(20).default(6),
  AI_VECTOR_STORE: z.enum(['memory', 'mongo']).default('memory'),
  AI_UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),

  /* OmniRoute — self-hosted OpenAI-compatible gateway; the primary hop. */
  OMNIROUTE_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  OMNIROUTE_BASE_URL: z.string().url().default('http://localhost:20128/v1'),
  OMNIROUTE_MODEL: z.string().default('auto/best-chat'),
  OMNIROUTE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(180_000).default(60_000),

  /* Gemini — optional. Without a key, or when unreachable, the chain degrades. */
  GEMINI_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  GEMINI_MODEL: z.string().default('gemini-3.8-flash'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),

  /* OpenRouter — optional aggregator for open-source models (Gemma, Llama, DeepSeek…). */
  OPENROUTER_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  OPENROUTER_MODEL: z.string().default('google/gemma-4-31b-it:free'),
  OPENROUTER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),

  /* Groq — optional open-source (Llama) engine. */
  GROQ_API_KEY: z.preprocess(
    (value) => (typeof value === 'string' && value.trim().length === 0 ? undefined : value),
    z.string().min(1).optional(),
  ),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  GROQ_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),

  /* Pollinations — keyless open-source text API; the always-available live engine. */
  POLLINATIONS_ENABLED: z
    .enum(['0', '1', 'true', 'false'])
    .default('1')
    .transform((value) => value === '1' || value === 'true'),
  POLLINATIONS_MODEL: z.string().default('openai-fast'),
  POLLINATIONS_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(25_000),

  /* Overall budget for the whole live-provider chain. The worst-case chain
     (60+30+30+30+25s) outlives the client's ~90s request timeout, so the
     service stops starting new providers once this deadline passes and
     serves the curated/honest fallback instead. */
  AI_PROVIDER_DEADLINE_MS: z.coerce.number().int().min(5_000).max(120_000).default(75_000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  · ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid environment configuration:\n${issues}\n\nCopy server/.env.example to server/.env and retry.`);
}

const raw = parsed.data;

/** The subset of configuration the production guard reasons about. */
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

/**
 * Pure production-configuration guard (unit-tested in tests/auth.test.ts).
 * Returns human-readable problems; empty means boot may proceed. Non-production
 * environments are intentionally permissive so a fresh clone always runs.
 */
export const validateProductionEnv = (input: ProductionEnvInput): string[] => {
  if (input.NODE_ENV !== 'production') return [];
  const problems: string[] = [];

  if (input.AUTH_JWT_SECRET.startsWith('dev-only-secret') || input.AUTH_JWT_SECRET.length < 32) {
    problems.push('AUTH_JWT_SECRET must be a random value of at least 32 characters in production.');
  }
  if (!input.MONGODB_URI) {
    problems.push(
      'MONGODB_URI is required in production: auth sessions and accounts must not fall back to local files.',
    );
  }
  const origins = input.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  if (origins.some((origin) => origin.includes('*'))) {
    problems.push(
      'CORS_ORIGINS must list exact origins in production (no * or wildcard patterns) because auth uses credentialed cookies.',
    );
  }
  if (!input.APP_URL.startsWith('https://')) {
    problems.push('APP_URL must be an https:// URL in production (email links and OAuth redirects use it).');
  }
  if (Boolean(input.RESEND_API_KEY) !== Boolean(input.AUTH_EMAIL_FROM)) {
    problems.push('RESEND_API_KEY and AUTH_EMAIL_FROM must be set together (or both left unset).');
  }
  const googleParts = [input.GOOGLE_CLIENT_ID, input.GOOGLE_CLIENT_SECRET, input.GOOGLE_REDIRECT_URI].filter(Boolean);
  if (googleParts.length > 0 && googleParts.length < 3) {
    problems.push('GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI must be set together (or all left unset).');
  }
  /* `auto` resolves to SameSite=None + Secure in production, which is valid;
     only an explicit insecure cookie paired with None is a misconfiguration. */
  if (input.AUTH_COOKIE_SAME_SITE === 'none' && input.AUTH_COOKIE_SECURE === 'false') {
    problems.push('AUTH_COOKIE_SAME_SITE=none requires AUTH_COOKIE_SECURE to be true (or auto) — browsers reject insecure None cookies.');
  }
  return problems;
};

const productionProblems = validateProductionEnv(raw);
if (productionProblems.length > 0) {
  throw new Error(`Invalid production environment configuration:\n${productionProblems.map((p) => `  · ${p}`).join('\n')}`);
}

const isProduction = raw.NODE_ENV === 'production';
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
const authCookieSecure =
  raw.AUTH_COOKIE_SECURE === 'auto' ? isProduction || authCookieSameSite === 'None' : raw.AUTH_COOKIE_SECURE === 'true';

export const env = {
  ...raw,
  /** Normalised: no trailing slash, so `${APP_URL}/?verify_token=…` is exact. */
  APP_URL: raw.APP_URL.replace(/\/+$/, ''),
  isProduction,
  isDevelopment: raw.NODE_ENV === 'development',
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0),
  /** Resolved cookie attributes (see AUTH_COOKIE_SAME_SITE / AUTH_COOKIE_SECURE). */
  authCookieSameSite,
  authCookieSecure,
  /** Google sign-in is offered only when fully configured. */
  googleEnabled: Boolean(raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET && raw.GOOGLE_REDIRECT_URI),
  /** Transactional email is sent only when fully configured. */
  resendEnabled: Boolean(raw.RESEND_API_KEY && raw.AUTH_EMAIL_FROM),
} as const;

/**
 * CORS origin matcher. The matched origin is reflected (never `*`) and
 * credentials are allowed, so patterns are exact origins in production
 * (enforced above). Wildcard patterns (`https://*.vercel.app`, `*`) remain
 * supported for local/preview experimentation only.
 */
export const isOriginAllowed = (origin: string): boolean =>
  env.corsOrigins.some((pattern) => {
    if (pattern === '*') return true;
    if (!pattern.includes('*')) return pattern === origin;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    return new RegExp(`^${escaped}$`, 'i').test(origin);
  });

export type Env = typeof env;
