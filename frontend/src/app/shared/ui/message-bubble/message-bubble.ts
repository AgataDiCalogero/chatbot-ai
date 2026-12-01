import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import { Mascot } from '../mascot/mascot';
import { QuickReplies } from '../quick-replies/quick-replies';
import { RecipeCard } from '../recipe-card/recipe-card';
import type { QuickReply } from '../quick-replies/quick-reply';
import type { ChatMessageDto } from '@planty-chef/contracts';

/** Un messaggio della conversazione, con le card se ci sono. Il testo è reso come testo. Dumb. */
@Component({
  selector: 'pc-message-bubble',
  imports: [Mascot, QuickReplies, RecipeCard],
  templateUrl: './message-bubble.html',
  styleUrl: './message-bubble.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageBubble {
  readonly message = input.required<ChatMessageDto>();
  /** Vero mentre il testo sta ancora arrivando: la bolla è `aria-busy`. */
  readonly streaming = input(false);
  /** Risposte pronte in coda alla bolla: solo per l'ultimo messaggio dell'assistente. */
  readonly suggestions = input<readonly QuickReply[]>([]);
  readonly pick = output<string>();

  protected readonly text = UI_TEXT.chat;
}
