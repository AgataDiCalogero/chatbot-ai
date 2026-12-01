import { parseArgs } from 'node:util';
import { INGESTION } from '../config/constants.ts';
import { createContainer } from '../container.ts';
import { runMigrations } from '../infrastructure/db/migrate.ts';

/**
 * `npm run ingest -- --limit 20`: stessa pipeline dell'endpoint admin, lanciata da terminale.
 * Rilanciabile: le ricette già presenti vengono saltate.
 */
function readLimit(): number {
  const { values } = parseArgs({
    options: { limit: { type: 'string' } },
    strict: true,
  });
  const limit = values.limit === undefined ? INGESTION.DEFAULT_LIMIT : Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > INGESTION.MAX_LIMIT) {
    throw new Error(`--limit deve essere un intero tra 1 e ${INGESTION.MAX_LIMIT}`);
  }
  return limit;
}

const { db, logger, ingestion } = createContainer();

try {
  if (!ingestion) {
    throw new Error('SPOONACULAR_API_KEY mancante nel file .env: ingestion non disponibile');
  }
  const limit = readLimit();
  await runMigrations(db, logger);
  logger.info({ limit }, 'ingestion avviata');
  const result = await ingestion.run({ limit });
  logger.info(result, 'ingestion completata');
} catch (error) {
  logger.error({ err: error }, 'ingestion interrotta');
  process.exitCode = 1;
} finally {
  db.close();
}
