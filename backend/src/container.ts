import { env } from './config/env.ts';
import { createDbClient } from './infrastructure/db/client.ts';
import { createEmbeddingService } from './infrastructure/openai/embedding-service.ts';
import { createOpenAIClient } from './infrastructure/openai/openai-client.ts';
import { createResponsesStream } from './infrastructure/openai/responses-stream.ts';
import { createSpoonacularClient } from './infrastructure/spoonacular/spoonacular-client.ts';
import { createAgentService } from './modules/agent/agent.service.ts';
import { createIngestionService } from './modules/ingestion/ingestion.service.ts';
import { createRecipeRepository } from './modules/ingestion/recipe.repository.ts';
import { createSentenceGenerator } from './modules/ingestion/sentence-generator.ts';
import { createMemoryRepository } from './modules/memory/memory.repository.ts';
import { createMemoryService } from './modules/memory/memory.service.ts';
import { createRecipeSearchRepository } from './modules/rag/recipe-search.repository.ts';
import { createRecipeSearchService } from './modules/rag/recipe-search.service.ts';
import { createRecipeToolExecutor } from './modules/rag/recipe-tools.ts';
import { createLogger } from './shared/logger.ts';
import type { Client } from './infrastructure/db/client.ts';
import type { OpenAI } from './infrastructure/openai/openai-client.ts';
import type { AgentService } from './modules/agent/agent.service.ts';
import type { IngestionService } from './modules/ingestion/ingestion.service.ts';
import type { MemoryService } from './modules/memory/memory.service.ts';
import type { Logger } from './shared/logger.ts';

export interface Container {
  db: Client;
  logger: Logger;
  chat: { memory: MemoryService; agent: AgentService };
  corsOrigins: readonly string[];
  /** Assente senza SPOONACULAR_API_KEY: il server di chat non ne ha bisogno. */
  ingestion: IngestionService | null;
  adminToken: string | undefined;
}

function buildChat(db: Client, openai: OpenAI, logger: Logger): Container['chat'] {
  const memory = createMemoryService(createMemoryRepository(db));
  const search = createRecipeSearchService({
    repository: createRecipeSearchRepository(db),
    embeddings: createEmbeddingService(openai, env.OPENAI_EMBEDDING_MODEL),
    logger,
  });
  const agent = createAgentService({
    llm: createResponsesStream(openai, env.OPENAI_CHAT_MODEL),
    tools: createRecipeToolExecutor(search),
    memory,
    logger,
  });
  return { memory, agent };
}

function buildIngestion(db: Client, openai: OpenAI, logger: Logger): IngestionService | null {
  if (!env.SPOONACULAR_API_KEY) {
    return null;
  }
  return createIngestionService({
    spoonacular: createSpoonacularClient({ apiKey: env.SPOONACULAR_API_KEY }),
    sentences: createSentenceGenerator(openai, env.OPENAI_CHAT_MODEL),
    embeddings: createEmbeddingService(openai, env.OPENAI_EMBEDDING_MODEL),
    repository: createRecipeRepository(db),
    logger,
  });
}

/**
 * Composition root: l'unico posto in cui le dipendenze concrete vengono costruite
 * e messe insieme. Tutto il resto del codice le riceve come parametri.
 */
export function createContainer(): Container {
  const logger = createLogger(env);
  const db = createDbClient(env);
  const openai = createOpenAIClient(env);
  return {
    logger,
    db,
    chat: buildChat(db, openai, logger),
    corsOrigins: env.CORS_ORIGINS,
    ingestion: buildIngestion(db, openai, logger),
    adminToken: env.ADMIN_TOKEN,
  };
}
