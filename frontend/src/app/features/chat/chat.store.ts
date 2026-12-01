import { LiveAnnouncer } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { ChatApi } from '../../core/api/chat-api';
import { toUiErrorCode } from '../../core/errors/error-messages';
import { UI_TEXT } from '../../core/i18n/ui-text';
import type { ChatMessageDto, ChatStreamEvent, ToolActivity } from '@planty-chef/contracts';
import type { UiErrorCode } from '../../core/errors/error-messages';

export type ChatStatus = 'booting' | 'idle' | 'streaming';

const STORAGE_KEY = 'planty-chef.conversation';

/** Id locale dei messaggi non ancora confermati dal backend. */
function localId(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Facciata a signals della chat: traduce gli eventi SSE in stato per i componenti.
 * È l'unico posto che conosce ChatApi; i componenti dumb ricevono solo i signal.
 */
@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly api = inject(ChatApi);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage ?? null;

  private readonly conversationId = signal<string | null>(null);
  readonly messages = signal<ChatMessageDto[]>([]);
  readonly status = signal<ChatStatus>('booting');
  readonly activeTool = signal<ToolActivity | null>(null);
  readonly error = signal<UiErrorCode | null>(null);

  /** Contatore: ogni incremento chiede alla pagina di riportare il focus nel composer. */
  readonly focusRequests = signal(0);

  readonly canSend = computed(() => this.status() === 'idle');
  readonly isEmpty = computed(() => this.messages().length === 0);

  /** Ripristina la conversazione salvata; se il backend non la riconosce, ne apre una nuova. */
  init(): void {
    const stored = this.storage?.getItem(STORAGE_KEY);
    if (!stored) {
      this.startConversation();
      return;
    }
    this.api.getHistory(stored).subscribe({
      next: (history) => {
        this.conversationId.set(history.id);
        this.messages.set(history.messages);
        this.status.set('idle');
        if (history.messages.length > 0) {
          void this.announcer.announce(UI_TEXT.announce.historyRestored);
        }
      },
      error: () => this.startConversation(),
    });
  }

  /** Da chat già vuota riporta solo il focus nel composer, senza aprire un'altra conversazione. */
  newChat(): void {
    this.focusRequests.update((n) => n + 1);
    if (this.isEmpty() || this.status() === 'booting') {
      return;
    }
    this.messages.set([]);
    this.error.set(null);
    this.activeTool.set(null);
    this.startConversation();
  }

  send(text: string): void {
    const conversationId = this.conversationId();
    const message = text.trim();
    if (!conversationId || !message || !this.canSend()) {
      return;
    }
    this.error.set(null);
    this.status.set('streaming');
    const now = new Date().toISOString();
    this.messages.update((list) => [
      ...list,
      { id: localId(), role: 'user', content: message, recipes: [], createdAt: now },
      { id: localId(), role: 'assistant', content: '', recipes: [], createdAt: now },
    ]);

    this.api.sendMessage(conversationId, message).subscribe({
      next: (event) => this.apply(event),
      error: (err: unknown) => this.fail(toUiErrorCode(err)),
      complete: () => this.finish(),
    });
  }

  private apply(event: ChatStreamEvent): void {
    switch (event.type) {
      case 'text_delta':
        this.patchLast((m) => ({ ...m, content: m.content + event.delta }));
        break;
      case 'tool_start':
        this.activeTool.set(event);
        void this.announcer.announce(
          event.tool === 'searchRecipes'
            ? UI_TEXT.announce.searching
            : UI_TEXT.announce.loadingDetails,
        );
        break;
      case 'recipes':
        this.activeTool.set(null);
        this.patchLast((m) => ({ ...m, recipes: event.recipes }));
        void this.announcer.announce(UI_TEXT.announce.recipesFound(event.recipes.length));
        break;
      case 'done':
        this.patchLast((m) => ({ ...m, id: event.messageId }));
        break;
      case 'error':
        this.fail(event.code);
        break;
    }
  }

  private finish(): void {
    const last = this.messages().at(-1);
    if (last?.role === 'assistant' && last.content) {
      void this.announcer.announce(`${UI_TEXT.announce.answerReady}. ${last.content}`);
    }
    this.activeTool.set(null);
    this.status.set('idle');
  }

  /** In errore la bolla vuota dell'assistente sparisce; il messaggio utente resta. */
  private fail(code: UiErrorCode): void {
    this.error.set(code);
    this.activeTool.set(null);
    this.messages.update((list) => {
      const last = list.at(-1);
      return last?.role === 'assistant' && !last.content ? list.slice(0, -1) : list;
    });
    this.status.set('idle');
    if (code === 'CONVERSATION_NOT_FOUND') {
      this.startConversation();
    }
  }

  private patchLast(patch: (message: ChatMessageDto) => ChatMessageDto): void {
    this.messages.update((list) => {
      const last = list.at(-1);
      return last ? [...list.slice(0, -1), patch(last)] : list;
    });
  }

  private startConversation(): void {
    this.status.set('booting');
    this.api.createConversation().subscribe({
      next: ({ id }) => {
        this.conversationId.set(id);
        this.storage?.setItem(STORAGE_KEY, id);
        this.status.set('idle');
      },
      error: (err: unknown) => {
        this.error.set(toUiErrorCode(err));
        this.status.set('idle');
      },
    });
  }
}
