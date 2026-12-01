import { pino } from 'pino';
import type { Logger } from '../logger.ts';

/** Logger muto per i test: verifichiamo i comportamenti, non l'output sul terminale. */
export function createSilentLogger(): Logger {
  return pino({ level: 'silent' });
}
