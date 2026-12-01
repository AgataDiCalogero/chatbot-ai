import { CHAT_LIMITS } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import type { ChatMessageDto, ConversationHistoryResponse } from '@planty-chef/contracts';
import type { MemoryRepository } from './memory.repository.ts';
import type { MemoryItem, StoredMemoryItem } from './memory.types.ts';

export interface MemoryService {
  createConversation(): Promise<string>;
  /** Storico per la UI: solo messaggi utente e assistente. */
  getHistory(conversationId: string): Promise<ConversationHistoryResponse>;
  /** Finestra degli ultimi item (messaggi e tool) da dare all'LLM. */
  loadWindow(conversationId: string): Promise<MemoryItem[]>;
  append(conversationId: string, items: readonly MemoryItem[]): Promise<StoredMemoryItem[]>;
}

function toDto(entry: StoredMemoryItem): ChatMessageDto | null {
  const { item } = entry;
  if (item.kind === 'user') {
    return {
      id: entry.id,
      role: 'user',
      content: item.content,
      recipes: [],
      createdAt: entry.createdAt,
    };
  }
  if (item.kind === 'assistant') {
    return {
      id: entry.id,
      role: 'assistant',
      content: item.content,
      recipes: item.recipes,
      createdAt: entry.createdAt,
    };
  }
  return null;
}

/**
 * La finestra non deve iniziare con un risultato di tool orfano della sua chiamata:
 * il provider lo rifiuterebbe. Si scartano gli item iniziali fino al primo messaggio utente.
 */
function trimToUserMessage(items: MemoryItem[]): MemoryItem[] {
  const start = items.findIndex((item) => item.kind === 'user');
  return start <= 0 ? items : items.slice(start);
}

export function createMemoryService(repository: MemoryRepository): MemoryService {
  async function ensureExists(conversationId: string): Promise<void> {
    if (!(await repository.conversationExists(conversationId))) {
      throw new AppError('CONVERSATION_NOT_FOUND');
    }
  }

  return {
    createConversation: () => repository.createConversation(),

    async getHistory(conversationId) {
      await ensureExists(conversationId);
      const entries = await repository.listAll(conversationId);
      const messages = entries.map(toDto).filter((dto): dto is ChatMessageDto => dto !== null);
      return { id: conversationId, messages };
    },

    async loadWindow(conversationId) {
      await ensureExists(conversationId);
      const entries = await repository.listRecent(conversationId, CHAT_LIMITS.HISTORY_WINDOW);
      return trimToUserMessage(entries.map((entry) => entry.item));
    },

    async append(conversationId, items) {
      await ensureExists(conversationId);
      return repository.append(conversationId, items);
    },
  };
}
