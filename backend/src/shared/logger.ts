import { pino } from 'pino';
import type { Logger } from 'pino';
import type { Env } from '../config/env.schema.ts';

export type { Logger };

/** In sviluppo i log sono leggibili; in produzione restano JSON per la dashboard di Render. */
export function createLogger(env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>): Logger {
  if (env.NODE_ENV !== 'development') {
    return pino({ level: env.LOG_LEVEL });
  }

  return pino({
    level: env.LOG_LEVEL,
    transport: {
      target: 'pino-pretty',
      options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
    },
  });
}
