import type { ElementRef } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { errorMessage } from '../../core/errors/error-messages';
import { UI_TEXT } from '../../core/i18n/ui-text';
import { Composer } from '../../shared/ui/composer/composer';
import { ErrorBanner } from '../../shared/ui/error-banner/error-banner';
import { MessageList } from '../../shared/ui/message-list/message-list';
import { ChatStore } from './chat.store';
import { quickRepliesFor } from './quick-replies';

const BOTTOM_THRESHOLD_PX = 48;

/** Unico componente smart della chat: inietta lo store e distribuisce i dati ai figli. */
@Component({
  selector: 'pc-chat-page',
  imports: [MessageList, Composer, ErrorBanner],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPage {
  protected readonly store = inject(ChatStore);
  protected readonly text = UI_TEXT;

  protected readonly streaming = computed(() => this.store.status() === 'streaming');
  protected readonly booting = computed(() => this.store.status() === 'booting');
  protected readonly quickReplies = computed(() =>
    this.store.canSend() ? quickRepliesFor(this.store.messages()) : [],
  );
  protected readonly errorText = computed(() => {
    const code = this.store.error();
    return code ? errorMessage(code) : null;
  });
  /** Vero se l'utente ha scorso in su mentre arrivavano messaggi: compare "Nuovi messaggi". */
  protected readonly hasUnseen = signal(false);

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly composer = viewChild.required(Composer);
  private atBottom = true;

  constructor() {
    this.store.init();
    // Effetto esterno: "Nuova chat" (nell'header) chiede il focus sul composer.
    effect(() => {
      if (this.store.focusRequests() > 0) {
        this.composer().focus();
      }
    });
    // Effetto esterno: scorrere il contenitore quando cambiano i messaggi.
    effect(() => {
      this.store.messages();
      this.store.activeTool();
      if (this.atBottom) {
        this.scrollToBottom();
      } else {
        this.hasUnseen.set(true);
      }
    });
  }

  protected onScroll(): void {
    const el = this.scroller().nativeElement;
    this.atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX;
    if (this.atBottom) {
      this.hasUnseen.set(false);
    }
  }

  protected scrollToBottom(): void {
    const el = this.scroller().nativeElement;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight }));
    this.atBottom = true;
    this.hasUnseen.set(false);
  }

  protected send(message: string): void {
    this.atBottom = true;
    this.store.send(message);
  }
}
