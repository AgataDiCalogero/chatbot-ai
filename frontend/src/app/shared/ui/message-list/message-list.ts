import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import { Mascot } from '../mascot/mascot';
import { MessageBubble } from '../message-bubble/message-bubble';
import { QuickReplies } from '../quick-replies/quick-replies';
import { ToolChip } from '../tool-chip/tool-chip';
import type { QuickReply } from '../quick-replies/quick-reply';
import type { ChatMessageDto, ToolActivity } from '@planty-chef/contracts';

/**
 * Lista ordinata dei messaggi più il chip del tool in corso. Le risposte pronte stanno
 * sotto la mascotte a chat vuota e in coda all'ultima bolla dell'assistente.
 * Non è una live region: gli annunci li fa lo store a fine risposta. Dumb.
 */
@Component({
  selector: 'pc-message-list',
  imports: [Mascot, MessageBubble, QuickReplies, ToolChip],
  templateUrl: './message-list.html',
  styleUrl: './message-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageList {
  readonly messages = input.required<ChatMessageDto[]>();
  readonly activeTool = input<ToolActivity | null>(null);
  readonly streaming = input(false);
  readonly suggestions = input<readonly QuickReply[]>([]);
  readonly pick = output<string>();

  protected readonly text = UI_TEXT.chat;
}
