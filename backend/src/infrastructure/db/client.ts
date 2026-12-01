import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Client } from '@libsql/client';
import type { Env } from '../../config/env.schema.ts';

const FILE_URL_PREFIX = 'file:';

export type { Client };

/** libSQL crea il file del database ma non la cartella che lo contiene. */
function ensureDirectoryExists(databaseUrl: string): void {
  const path = databaseUrl.slice(FILE_URL_PREFIX.length).split('?')[0];
  if (!path || path.startsWith(':')) {
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
}

/**
 * Un solo client per tutta l'applicazione: file locale in sviluppo, Turso in produzione.
 * L'URL e il token arrivano dalla configurazione già validata.
 */
export function createDbClient(env: Pick<Env, 'DATABASE_URL' | 'DATABASE_AUTH_TOKEN'>): Client {
  if (env.DATABASE_URL.startsWith(FILE_URL_PREFIX)) {
    ensureDirectoryExists(env.DATABASE_URL);
  }

  return createClient({ url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN });
}
