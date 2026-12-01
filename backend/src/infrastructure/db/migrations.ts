import { RAG } from '../../config/constants.ts';

export interface Migration {
  readonly name: string;
  readonly sql: string;
}

/**
 * Le migrazioni sono moduli TypeScript e non file .sql perché `tsc` non copia gli asset
 * nella cartella dist: così lo stesso codice funziona in sviluppo e dopo il build.
 * Il numero di dimensioni dell'embedding viene dalle costanti, per non duplicarlo.
 */
const RECIPES = `
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_url TEXT,
  image_url TEXT,
  ready_in_minutes INTEGER,
  servings INTEGER,
  vegan INTEGER NOT NULL DEFAULT 0,
  vegetarian INTEGER NOT NULL DEFAULT 0,
  gluten_free INTEGER NOT NULL DEFAULT 0,
  dairy_free INTEGER NOT NULL DEFAULT 0,
  dish_types TEXT NOT NULL DEFAULT '[]',
  cuisines TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  ingredients TEXT NOT NULL DEFAULT '[]',
  instructions TEXT NOT NULL DEFAULT '[]',
  characteristic_sentence TEXT NOT NULL,
  embedding F32_BLOB(${RAG.EMBEDDING_DIMENSIONS}) NOT NULL,
  embedding_model TEXT NOT NULL,
  ingested_at TEXT NOT NULL
);
`;

// Nessun indice sui filtri: con qualche centinaio di ricette la scansione completa
// costa microsecondi, e un indice vettoriale approssimato peggiorerebbe la precisione.
const MEMORY = `
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'assistant', 'tool_call', 'tool_result')),
  content TEXT,
  payload TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_conversation_seq
  ON messages (conversation_id, seq);
`;

export const MIGRATIONS: readonly Migration[] = [
  { name: '001_recipes', sql: RECIPES },
  { name: '002_memory', sql: MEMORY },
];
