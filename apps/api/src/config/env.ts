import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    MONGO_URL: z.url(),
    CORS_ORIGIN: z.url(),
    JWT_SECRET: z
      .string()
      .refine((s) => Buffer.byteLength(s, 'utf8') >= 32, { error: 'must be at least 32 bytes' }),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    AUTO_PAUSE_INTERVAL_MINUTES: z.coerce.number().int().positive().default(60),
    RECORD_DATA_DIR: z.string().min(1).default('data/record'),
    /** Where the pictures added in Reflect are kept. */
    ALBUM_DATA_DIR: z.string().min(1).default('data/album'),
    /** The installed browser that prints Record's PDFs: `chrome`, `msedge` or `chromium`. */
    RECORD_BROWSER_CHANNEL: z.string().min(1).default('chrome'),
    /** The built web app. When set, the API serves it too. */
    WEB_DIR: z.string().min(1).optional(),
    /** How many proxies are in front, so that rate limits see the visitor's address. */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    REGISTRATION_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    DOCS_ENABLED: z.enum(['true', 'false']).optional(),
    /** Automatic time tracking from the user's devices. */
    COLLECT_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    /** Lets Reach ask Claude to compare jobs and tailor resumes. */
    REACH_AI_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    REACH_CLAUDE_BIN: z.string().min(1).default('claude'),
    REACH_MODEL: z.string().min(1).default('sonnet'),
    /** Free from developer.adzuna.com. Unset switches Adzuna off. */
    ADZUNA_APP_ID: z.string().min(1).optional(),
    ADZUNA_APP_KEY: z.string().min(1).optional(),
    /** Guards the routes a scheduler and a mail script call. Unset, they answer 404. */
    REACH_CRON_KEY: z.string().min(32).optional(),
  })
  .transform((env) => ({
    ...env,
    DOCS_ENABLED: env.DOCS_ENABLED ? env.DOCS_ENABLED === 'true' : env.NODE_ENV === 'development',
  }));

export type Config = z.output<typeof EnvSchema>;

/** Reads and validates the environment. Error messages name variables and never include values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  return result.data;
}
