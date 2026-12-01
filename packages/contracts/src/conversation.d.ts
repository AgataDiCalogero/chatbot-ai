import type { RecipeCardDto } from './recipe.js';

export type ChatRole = 'user' | 'assistant';

/** Risposta di POST /api/conversations. */
export interface CreateConversationResponse {
  id: string;
}

/** Corpo di POST /api/conversations/:id/messages. */
export interface SendMessageRequest {
  message: string;
}

/** Messaggio visibile in UI (le chiamate ai tool restano interne alla memoria del backend). */
export interface ChatMessageDto {
  id: string;
  role: ChatRole;
  content: string;
  recipes: RecipeCardDto[];
  /** ISO 8601 */
  createdAt: string;
}

/** Risposta di GET /api/conversations/:id/messages. */
export interface ConversationHistoryResponse {
  id: string;
  messages: ChatMessageDto[];
}
