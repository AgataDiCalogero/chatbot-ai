import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { SCENARIOS, checkTurn } from './prompt-eval.scenarios.ts';
import type { EvalScenario, TurnResult } from './prompt-eval.scenarios.ts';

/**
 * `npm run eval:prompt -- --api http://localhost:3000`: batteria di conversazioni contro un backend
 * in esecuzione. Controlla ciò che il system prompt vieta (id, nomi interni, Markdown) e l'uso dei tool.
 * Ogni messaggio è una chiamata vera all'LLM: la batteria completa ne invia dieci.
 */
const DEFAULT_API = 'http://localhost:3000';
/** Il rate limit della chat è al minuto: la pausa tiene la batteria sotto il limite. */
const PAUSE_BETWEEN_MESSAGES_MS = 7000;
const DATA_PREFIX = 'data: ';

const ConversationSchema = z.object({ id: z.string() });
const StreamEventSchema = z.object({
  type: z.string(),
  tool: z.string().optional(),
  delta: z.string().optional(),
});
type StreamEvent = z.infer<typeof StreamEventSchema>;

function readApi(): string {
  const { values } = parseArgs({ options: { api: { type: 'string' } }, strict: true });
  return (values.api ?? DEFAULT_API).replace(/\/$/, '');
}

function print(line: string): void {
  process.stdout.write(`${line}\n`);
}

function parseEvents(stream: string): StreamEvent[] {
  return stream.split('\n\n').flatMap((frame) => {
    const line = frame.split('\n').find((entry) => entry.startsWith(DATA_PREFIX));
    return line === undefined
      ? []
      : [StreamEventSchema.parse(JSON.parse(line.slice(DATA_PREFIX.length)))];
  });
}

async function createConversation(api: string): Promise<string> {
  const response = await fetch(`${api}/api/conversations`, { method: 'POST' });
  if (!response.ok) throw new Error(`creazione della conversazione: HTTP ${response.status}`);
  return ConversationSchema.parse(await response.json()).id;
}

async function sendMessage(api: string, id: string, message: string): Promise<TurnResult> {
  const response = await fetch(`${api}/api/conversations/${id}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (!response.ok) throw new Error(`invio del messaggio: HTTP ${response.status}`);
  const events = parseEvents(await response.text());
  return {
    text: events.map((event) => (event.type === 'text_delta' ? (event.delta ?? '') : '')).join(''),
    tools: events.flatMap((event) =>
      event.type === 'tool_start' && event.tool !== undefined ? [event.tool] : [],
    ),
    failed: events.some((event) => event.type === 'error'),
  };
}

async function runScenario(api: string, scenario: EvalScenario): Promise<number> {
  const id = await createConversation(api);
  let problemCount = 0;
  for (const turn of scenario.turns) {
    const problems = checkTurn(turn, await sendMessage(api, id, turn.message));
    problemCount += problems.length;
    print(`${problems.length === 0 ? 'ok' : 'KO'}  ${scenario.name} · "${turn.message}"`);
    for (const problem of problems) print(`      ${problem}`);
    await sleep(PAUSE_BETWEEN_MESSAGES_MS);
  }
  return problemCount;
}

const api = readApi();
let total = 0;
try {
  for (const scenario of SCENARIOS) total += await runScenario(api, scenario);
  print(total === 0 ? 'Batteria pulita: nessun problema.' : `Problemi trovati: ${total}`);
  process.exitCode = total === 0 ? 0 : 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
