import { AppError, toApiErrorBody } from '../../shared/errors/app-error.ts';
import { ConversationParamsSchema, SendMessageSchema } from './chat.schemas.ts';
import { openSse } from './sse.ts';
import type { CreateConversationResponse } from '@planty-chef/contracts';
import type { RequestHandler, Response } from 'express';
import type { Logger } from '../../shared/logger.ts';
import type { AgentService } from '../agent/agent.service.ts';
import type { MemoryService } from '../memory/memory.service.ts';

export interface ChatDependencies {
  memory: MemoryService;
  agent: AgentService;
  logger: Logger;
}

function parseConversationId(params: unknown): string {
  const parsed = ConversationParamsSchema.safeParse(params);
  if (!parsed.success) {
    throw new AppError('CONVERSATION_NOT_FOUND');
  }
  return parsed.data.id;
}

export function createConversationHandler(deps: ChatDependencies): RequestHandler {
  return async (_req, res, next) => {
    try {
      const body: CreateConversationResponse = { id: await deps.memory.createConversation() };
      res.status(201).json(body);
    } catch (error) {
      next(error);
    }
  };
}

export function getHistoryHandler(deps: ChatDependencies): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(await deps.memory.getHistory(parseConversationId(req.params)));
    } catch (error) {
      next(error);
    }
  };
}

async function streamTurn(
  deps: ChatDependencies,
  res: Response,
  turn: { conversationId: string; message: string; signal: AbortSignal },
): Promise<void> {
  const sse = openSse(res);
  try {
    await deps.agent.runTurn({ ...turn, emit: (event) => sse.send(event) });
  } catch (error) {
    const appError =
      error instanceof AppError ? error : new AppError('INTERNAL_ERROR', { cause: error });
    deps.logger.error(
      { err: error, conversationId: turn.conversationId },
      'turno fallito a stream aperto',
    );
    sse.send({ type: 'error', ...toApiErrorBody(appError).error });
  } finally {
    sse.close();
  }
}

/**
 * Risposta in SSE. Gli errori prima dell'apertura dello stream passano dall'error handler;
 * quelli a metà stream diventano un evento `error`, perché lo stato HTTP è già partito.
 */
export function sendMessageHandler(deps: ChatDependencies): RequestHandler {
  return async (req, res, next) => {
    const body = SendMessageSchema.safeParse(req.body);
    if (!body.success) {
      next(new AppError('VALIDATION_ERROR', { cause: body.error }));
      return;
    }

    let conversationId: string;
    try {
      conversationId = parseConversationId(req.params);
      await deps.memory.getHistory(conversationId);
    } catch (error) {
      next(error);
      return;
    }

    const abort = new AbortController();
    res.on('close', () => abort.abort());
    await streamTurn(deps, res, {
      conversationId,
      message: body.data.message,
      signal: abort.signal,
    });
  };
}
