import OpenAI from 'openai';
import { LLM } from '../../config/constants.ts';
import type { Env } from '../../config/env.schema.ts';

export type { OpenAI };

/** Un solo client per chat, structured output ed embedding: timeout e retry dalle costanti. */
export function createOpenAIClient(env: Pick<Env, 'OPENAI_API_KEY'>): OpenAI {
  return new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    timeout: LLM.TIMEOUT_MS,
    maxRetries: LLM.MAX_RETRIES,
  });
}
