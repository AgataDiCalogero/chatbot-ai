import type { ElementRef } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';

/**
 * Textarea di invio. Invio invia, Maiusc+Invio va a capo. Mentre è occupato il bottone
 * resta raggiungibile (`aria-disabled`). Dumb: emette solo il testo.
 */
@Component({
  selector: 'pc-composer',
  templateUrl: './composer.html',
  styleUrl: './composer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Composer {
  readonly busy = input(false);
  readonly maxLength = input(1000);
  readonly send = output<string>();

  protected readonly text = UI_TEXT.chat;
  protected readonly draft = signal('');
  /** Vero per un istante dopo l'invio: fa partire l'onda sul bottone. */
  protected readonly justSent = signal(false);

  private readonly textarea = viewChild.required<ElementRef<HTMLTextAreaElement>>('textarea');

  focus(): void {
    this.textarea().nativeElement.focus();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.submit();
    }
  }

  protected onRippleEnd(): void {
    this.justSent.set(false);
  }

  protected submit(): void {
    const value = this.draft().trim();
    if (!value || this.busy()) {
      return;
    }
    this.send.emit(value);
    this.draft.set('');
    this.justSent.set(true);
    this.textarea().nativeElement.focus();
  }
}
