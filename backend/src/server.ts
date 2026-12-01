import { createApp } from './app.ts';
import { env } from './config/env.ts';
import { createContainer } from './container.ts';
import { runMigrations } from './infrastructure/db/migrate.ts';

const { db, logger, chat, corsOrigins, ingestion, adminToken } = createContainer();

await runMigrations(db, logger);

const app = createApp({ db, logger, chat, corsOrigins, ingestion, adminToken });
const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Planty Chef API in ascolto');
});

/** Render invia SIGTERM prima di spegnere l'istanza: chiudiamo connessioni e database. */
function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'arresto in corso');
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'promise rifiutata e non gestita');
});
