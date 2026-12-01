import { MIGRATIONS } from './migrations.ts';
import type { Client } from './client.ts';
import type { Logger } from '../../shared/logger.ts';

const CREATE_REGISTRY = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
`;

/**
 * Applica le migrazioni mancanti e registra quelle eseguite: lanciarla più volte
 * (a ogni avvio del server) non cambia lo schema.
 */
export async function runMigrations(db: Client, logger: Logger): Promise<void> {
  await db.execute('PRAGMA foreign_keys = ON');
  await db.executeMultiple(CREATE_REGISTRY);

  const applied = await db.execute('SELECT name FROM schema_migrations');
  const appliedNames = new Set(applied.rows.map((row) => String(row.name)));

  for (const migration of MIGRATIONS) {
    if (appliedNames.has(migration.name)) {
      continue;
    }

    await db.executeMultiple(migration.sql);
    await db.execute({
      sql: 'INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)',
      args: [migration.name, new Date().toISOString()],
    });
    logger.info({ migration: migration.name }, 'migrazione applicata');
  }
}
