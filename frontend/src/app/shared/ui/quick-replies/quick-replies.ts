import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import type { QuickReply } from './quick-reply';

/** Risposte pronte: chip cliccabili che inviano il testo; l'azione secondaria sta da parte. Dumb. */
@Component({
  selector: 'pc-quick-replies',
  templateUrl: './quick-replies.html',
  styleUrl: './quick-replies.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuickReplies {
  readonly options = input.required<readonly QuickReply[]>();
  readonly disabled = input(false);
  readonly pick = output<string>();

  protected readonly label = UI_TEXT.quickReplies.label;
  protected readonly choices = computed(() => this.options().filter((o) => !o.secondary));
  protected readonly secondary = computed(() => this.options().filter((o) => o.secondary));
}
