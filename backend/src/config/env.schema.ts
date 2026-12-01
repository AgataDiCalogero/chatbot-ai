import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const DATABASE_URL_PATTERN = /^(file:|libsql:\/\/|https?:\/\/)/;
const MIN_ADMIN_TOKEN_LENGTH = 32;

const commaSeparatedOrigins = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    DATABASE_URL: z
      .string()
      .regex(DATABASE_URL_PATTERN, 'deve iniziare con file:, libsql:// o https://')
      .default('file:./data/planty-chef.db'),
    DATABASE_AUTH_TOKEN: z.string().optional(),
    OPENAI_API_KEY: z.string().min(1),
    OPENAI_CHAT_MODEL: z.string().min(1),
    OPENAI_EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
    /** Serve solo all'ingestion: il server di chat può girare senza. */
    SPOONACULAR_API_KEY: z.string().optional(),
    /** Se assente, l'endpoint admin di ingestion resta disabilitato. */
    ADMIN_TOKEN: z.string().min(MIN_ADMIN_TOKEN_LENGTH).optional(),
    CORS_ORIGINS: commaSeparatedOrigins.default(['http://localhost:4200']),
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.DATABASE_URL.startsWith('file:'), {
    path: ['DATABASE_URL'],
    message: 'in produzione serve un database remoto (Turso): il disco di Render è effimero',
  });

export type Env = Readonly<z.infer<typeof EnvSchema>>;

/** Tratta le variabili vuote (es. `ADMIN_TOKEN=` nel .env) come non impostate. */
function dropEmptyValues(source: Record<string, string | undefined>): Record<string, string> {
  const entries = Object.entries(source).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && entry[1].trim() !== '',
  );
  return Object.fromEntries(entries);
}

/** Valida la configurazione: in caso di errore il processo non parte (fail-fast), senza stampare i valori. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(dropEmptyValues(source));
  if (!result.success) {
    throw new Error(
      `Configurazione non valida (controlla il file .env):\n${z.prettifyError(result.error)}`,
    );
  }
  return Object.freeze(result.data);
}
