import express from 'express';
import { HTTP } from './config/constants.ts';
import { createErrorHandler, notFoundHandler } from './middleware/error-handler.ts';
import { adminRateLimit, chatRateLimit, corsFor, securityHeaders } from './middleware/security.ts';
import { createChatRouter } from './modules/chat/chat.routes.ts';
import { createHealthRouter } from './modules/health/health.routes.ts';
import { createIngestionRouter } from './modules/ingestion/ingestion.routes.ts';
import type { Express } from 'express';
import type { Client } from './infrastructure/db/client.ts';
import type { ChatDependencies } from './modules/chat/chat.controller.ts';
import type { IngestionService } from './modules/ingestion/ingestion.service.ts';
import type { Logger } from './shared/logger.ts';

export interface AppDependencies {
  db: Client;
  logger: Logger;
  chat: Pick<ChatDependencies, 'memory' | 'agent'>;
  corsOrigins: readonly string[];
  /** Entrambi necessari per montare le rotte admin; altrimenti rispondono 404. */
  ingestion: IngestionService | null;
  adminToken: string | undefined;
}

/**
 * Costruisce l'applicazione Express a partire dalle dipendenze, senza toccare la
 * configurazione globale: i test possono montarla con un database in memoria.
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();

  // Su Render l'app sta dietro un proxy: senza questo, log e rate limit vedrebbero un solo IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(corsFor(deps.corsOrigins));
  app.use(express.json({ limit: HTTP.JSON_BODY_LIMIT }));

  app.use('/api/health', createHealthRouter(deps.db));
  app.post('/api/conversations/:id/messages', chatRateLimit);
  app.use('/api/conversations', createChatRouter({ ...deps.chat, logger: deps.logger }));
  if (deps.ingestion && deps.adminToken) {
    app.use('/api/admin', adminRateLimit, createIngestionRouter(deps.ingestion, deps.adminToken));
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler(deps.logger));

  return app;
}
