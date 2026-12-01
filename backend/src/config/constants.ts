/**
 * Limiti e soglie applicative: unico punto di verità, niente numeri magici nel codice.
 * I segreti e ciò che cambia tra ambienti stanno invece in env.ts.
 */

export const CHAT_LIMITS = {
  MAX_MESSAGE_LENGTH: 1000,
  /** Item di memoria (messaggi + tool call/result) inviati all'LLM a ogni turno. */
  HISTORY_WINDOW: 20,
  /** Guardia anti-loop: numero massimo di giri LLM → tool → LLM per singolo messaggio. */
  MAX_TOOL_ITERATIONS: 4,
  /** Comprende i token di ragionamento dei modelli gpt-5. */
  MAX_OUTPUT_TOKENS: 2000,
} as const;

export const RAG = {
  TOP_K: 3,
  EMBEDDING_DIMENSIONS: 1536,
  /** Distanza coseno oltre la quale una ricetta non è pertinente: tarata in M3 su 83 ricette e 5 query. */
  SIMILARITY_MAX_DISTANCE: 0.6,
  /** Sotto questa distanza la ricetta è un match; sopra, va presentata come alternativa. Misurata su 232 ricette e 9 query. */
  WEAK_MATCH_DISTANCE: 0.45,
} as const;

export const HTTP = {
  JSON_BODY_LIMIT: '10kb',
  CHAT_RATE_LIMIT_PER_MINUTE: 10,
  ADMIN_RATE_LIMIT_PER_HOUR: 5,
  SSE_HEARTBEAT_MS: 15_000,
} as const;

export const LLM = {
  TIMEOUT_MS: 60_000,
  MAX_RETRIES: 2,
  /** Chat conversazionale: ragionare poco basta e lascia spazio al testo. */
  REASONING_EFFORT: 'low',
} as const;

export const INGESTION = {
  DEFAULT_LIMIT: 250,
  MAX_LIMIT: 500,
  PAGE_SIZE: 100,
  SENTENCE_BATCH_SIZE: 10,
  EMBEDDING_BATCH_SIZE: 50,
  SPOONACULAR_TIMEOUT_MS: 15_000,
} as const;
