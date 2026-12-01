import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from './migrate.ts';
import { createSilentLogger } from '../../shared/testing/silent-logger.ts';
import type { Client } from './client.ts';

async function tableNames(db: Client): Promise<string[]> {
  const result = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  return result.rows.map((row) => String(row.name));
}

describe('runMigrations', () => {
  let db: Client;

  beforeEach(() => {
    db = createClient({ url: ':memory:' });
  });

  afterEach(() => {
    db.close();
  });

  it('crea le tabelle di ricette e memoria', async () => {
    await runMigrations(db, createSilentLogger());

    expect(await tableNames(db)).toEqual(
      expect.arrayContaining(['recipes', 'conversations', 'messages', 'schema_migrations']),
    );
  });

  it('è idempotente: applicare due volte non duplica né fallisce', async () => {
    const logger = createSilentLogger();
    await runMigrations(db, logger);
    await runMigrations(db, logger);

    const applied = await db.execute('SELECT name FROM schema_migrations ORDER BY name');
    expect(applied.rows.map((row) => row.name)).toEqual(['001_recipes', '002_memory']);
  });

  it('accetta un embedding della dimensione prevista e lo confronta per similarità', async () => {
    await runMigrations(db, createSilentLogger());
    const embedding = JSON.stringify(Array.from({ length: 1536 }, () => 0.01));

    await db.execute({
      sql: `INSERT INTO recipes (id, title, summary, characteristic_sentence, embedding, embedding_model, ingested_at)
            VALUES (?, ?, ?, ?, vector32(?), ?, ?)`,
      args: [1, 'Test', 'Riassunto', 'Frase', embedding, 'test-model', new Date().toISOString()],
    });

    const result = await db.execute({
      sql: 'SELECT vector_distance_cos(embedding, vector32(?)) AS distance FROM recipes WHERE id = 1',
      args: [embedding],
    });

    expect(Number(result.rows[0]?.distance)).toBeCloseTo(0, 5);
  });

  it('rifiuta un messaggio con un tipo non previsto', async () => {
    await runMigrations(db, createSilentLogger());
    const now = new Date().toISOString();
    await db.execute({
      sql: 'INSERT INTO conversations (id, created_at, updated_at) VALUES (?, ?, ?)',
      args: ['conv-1', now, now],
    });

    await expect(
      db.execute({
        sql: `INSERT INTO messages (id, conversation_id, seq, kind, content, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: ['msg-1', 'conv-1', 1, 'system', 'non ammesso', now],
      }),
    ).rejects.toThrow();
  });
});
