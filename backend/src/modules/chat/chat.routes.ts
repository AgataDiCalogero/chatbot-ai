import { Router } from 'express';
import {
  createConversationHandler,
  getHistoryHandler,
  sendMessageHandler,
} from './chat.controller.ts';
import type { ChatDependencies } from './chat.controller.ts';

export function createChatRouter(deps: ChatDependencies): Router {
  const router = Router();
  router.post('/', createConversationHandler(deps));
  router.get('/:id/messages', getHistoryHandler(deps));
  router.post('/:id/messages', sendMessageHandler(deps));
  return router;
}
