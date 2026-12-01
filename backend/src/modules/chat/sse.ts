import { HTTP } from '../../config/constants.ts';
import type { ChatStreamEvent } from '@planty-chef/contracts';
import type { Response } from 'express';

export interface SseWriter {
  send(event: ChatStreamEvent): void;
  /** Chiude lo stream e ferma l'heartbeat. */
  close(): void;
}

/**
 * Un evento per frame (`data: <json>\n\n`); ogni 15 secondi un commento `: ping`
 * tiene viva la connessione attraverso proxy e piani gratuiti.
 */
export function openSse(res: Response): SseWriter {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const heartbeat = setInterval(() => {
    res.write(': ping\n\n');
  }, HTTP.SSE_HEARTBEAT_MS);

  return {
    send(event) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    },
    close() {
      clearInterval(heartbeat);
      res.end();
    },
  };
}
