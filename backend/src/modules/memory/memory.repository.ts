import { randomUUID } from 'node:crypto';
import { toInsertStatement, toStoredItem } from './memory.rows.ts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { MemoryItem, StoredMemoryItem } from './memory.types.ts';

export interface MemoryRepository {
  createConversation(): Promise<string>;
  conversationExists(id: string): Promise<boolean>;
  /** Accoda gli item in ordine, con `seq` progressivo, in una sola transazione. */
  append(conversationId: string, items: readonly MemoryItem[]): Promise<StoredMemoryItem[]>;
  /** Gli ultimi `limit` item, restituiti in ordine cronologico. */
  listRecent(conversationId: string, limit: number): Promise<StoredMemoryItem[]>;
  /** Tutta la conversazione in ordine cronologico. */
  listAll(conversationId: string): Promise<StoredMemoryItem[]>;
}

const SELECT_ITEMS = 'SELECT id, seq, kind, content, payload, created_at FROM messages';

async function createConversation(db: Client): Promise<string> {
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.execute({
    sql: 'INSERT INTO conversations (id, created_at, updated_at) VALUES (?, ?, ?)',
    args: [id, now, now],
  });
  return id;
}

async function conversationExists(db: Client, id: string): Promise<boolean> {
  const result = await db.execute({ sql: 'SELECT 1 FROM conversations WHERE id = ?', args: [id] });
  return result.rows.length > 0;
}

async function nextSeq(db: Client, conversationId: string): Promise<number> {
  const result = await db.execute({
    sql: 'SELECT COALESCE(MAX(seq), 0) AS seq FROM messages WHERE conversation_id = ?',
    args: [conversationId],
  });
  return Number(result.rows[0]?.seq ?? 0) + 1;
}

async function append(
  db: Client,
  conversationId: string,
  items: readonly MemoryItem[],
): Promise<StoredMemoryItem[]> {
  const firstSeq = await nextSeq(db, conversationId);
  const now = new Date().toISOString();
  const stored = items.map((item, index) => ({
    id: randomUUID(),
    seq: firstSeq + index,
    createdAt: now,
    item,
  }));

  await db.batch(
    [
      ...stored.map((entry) => toInsertStatement(conversationId, entry)),
      { sql: 'UPDATE conversations SET updated_at = ? WHERE id = ?', args: [now, conversationId] },
    ],
    'write',
  );
  return stored;
}

export function createMemoryRepository(db: Client): MemoryRepository {
  return {
    createConversation: () => createConversation(db),
    conversationExists: (id) => conversationExists(db, id),
    append: (conversationId, items) => append(db, conversationId, items),

    async listRecent(conversationId, limit) {
      const result = await db.execute({
        sql: `${SELECT_ITEMS} WHERE conversation_id = ? ORDER BY seq DESC LIMIT ?`,
        args: [conversationId, limit],
      });
      return result.rows.map(toStoredItem).reverse();
    },

    async listAll(conversationId) {
      const result = await db.execute({
        sql: `${SELECT_ITEMS} WHERE conversation_id = ? ORDER BY seq`,
        args: [conversationId],
      });
      return result.rows.map(toStoredItem);
    },
  };
}
