import type { ChatStreamEvent } from '@planty-chef/contracts';

const FRAME_SEPARATOR = '\n\n';
const DATA_PREFIX = 'data: ';

export interface SseParseResult {
  events: ChatStreamEvent[];
  /** Testo non ancora terminato da una riga vuota: va ripresentato al prossimo giro. */
  rest: string;
}

function parseFrame(frame: string): ChatStreamEvent | null {
  const dataLines = frame
    .split('\n')
    .filter((line) => line.startsWith(DATA_PREFIX))
    .map((line) => line.slice(DATA_PREFIX.length));
  if (dataLines.length === 0) {
    return null;
  }
  try {
    return JSON.parse(dataLines.join('\n')) as ChatStreamEvent;
  } catch {
    return null;
  }
}

/**
 * Funzione pura: trasforma il testo ricevuto finora in eventi tipizzati.
 * I commenti (`: ping`) e i frame non JSON vengono ignorati.
 */
export function parseSseChunk(text: string): SseParseResult {
  const frames = text.split(FRAME_SEPARATOR);
  const rest = frames.pop() ?? '';
  const events = frames.map(parseFrame).filter((event): event is ChatStreamEvent => event !== null);
  return { events, rest };
}
