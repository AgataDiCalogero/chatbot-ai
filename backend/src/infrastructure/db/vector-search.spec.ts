import { createClient } from '@libsql/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Client } from '@libsql/client';

/**
 * Verifica che le funzioni vettoriali native di libSQL siano disponibili anche sul
 * database locale: è il presupposto della ricerca ibrida (filtri + ordinamento per
 * distanza coseno in una sola query). Se questo test fallisce, va cambiata la
 * strategia di ricerca, non il resto dell'applicazione.
 */
describe('ricerca vettoriale nativa di libSQL', () => {
  let db: Client;

  beforeAll(async () => {
    db = createClient({ url: ':memory:' });
    await db.execute(
      'CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT, embedding F32_BLOB(3))',
    );
    await db.batch(
      [
        { sql: 'INSERT INTO items VALUES (1, ?, vector32(?))', args: ['identico', '[1, 0, 0]'] },
        { sql: 'INSERT INTO items VALUES (2, ?, vector32(?))', args: ['vicino', '[0.9, 0.1, 0]'] },
        { sql: 'INSERT INTO items VALUES (3, ?, vector32(?))', args: ['opposto', '[-1, 0, 0]'] },
      ],
      'write',
    );
  });

  afterAll(() => {
    db.close();
  });

  it('ordina i risultati per distanza coseno crescente', async () => {
    const result = await db.execute({
      sql: `SELECT label, vector_distance_cos(embedding, vector32(?)) AS distance
            FROM items
            ORDER BY distance`,
      args: ['[1, 0, 0]'],
    });

    expect(result.rows.map((row) => row.label)).toEqual(['identico', 'vicino', 'opposto']);
    expect(Number(result.rows[0]?.distance)).toBeCloseTo(0, 5);
    expect(Number(result.rows[2]?.distance)).toBeCloseTo(2, 5);
  });

  it('combina filtri sui metadati e ordinamento vettoriale nella stessa query', async () => {
    const result = await db.execute({
      sql: `SELECT label, vector_distance_cos(embedding, vector32(?)) AS distance
            FROM items
            WHERE label <> ?
            ORDER BY distance
            LIMIT 1`,
      args: ['[1, 0, 0]', 'identico'],
    });

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.label).toBe('vicino');
  });
});
