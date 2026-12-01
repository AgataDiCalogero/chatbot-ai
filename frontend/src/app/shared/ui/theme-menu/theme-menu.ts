import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { UI_TEXT } from '../../../core/i18n/ui-text';
import { THEME_PREFERENCES } from '../../../core/theme/theme.service';
import type { ThemePreference } from '../../../core/theme/theme.service';

export interface ThemeOption {
  value: ThemePreference;
  label: string;
}

/**
 * Menu a tendina per il tema: bottone con `aria-expanded`, elenco di `menuitemradio`,
 * frecce per spostarsi, Esc o click fuori per chiudere, focus che torna al bottone.
 * Dumb: riceve la scelta corrente ed emette la nuova.
 */
@Component({
  selector: 'pc-theme-menu',
  templateUrl: './theme-menu.html',
  styleUrl: './theme-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeMenu {
  readonly value = input.required<ThemePreference>();
  readonly valueChange = output<ThemePreference>();

  protected readonly text = UI_TEXT.theme;
  protected readonly options: readonly ThemeOption[] = THEME_PREFERENCES.map((value) => ({
    value,
    label: UI_TEXT.theme[value],
  }));
  protected readonly open = signal(false);
  /** Vero se il bottone sta nella metà sinistra dello schermo: la tendina si apre verso destra. */
  protected readonly opensToStart = signal(false);
  protected readonly currentLabel = computed(() => UI_TEXT.theme[this.value()]);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.openAndFocus(this.options.findIndex((option) => option.value === this.value()));
    }
  }

  protected select(value: ThemePreference): void {
    this.valueChange.emit(value);
    this.close();
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.openAndFocus(event.key === 'ArrowDown' ? 0 : this.options.length - 1);
    }
  }

  protected onMenuKeydown(event: KeyboardEvent, index: number): void {
    const last = this.options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: index === last ? 0 : index + 1,
      ArrowUp: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      this.focusItem(next);
    } else if (event.key === 'Escape' || event.key === 'Tab') {
      this.close();
    }
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  private openAndFocus(index: number): void {
    const rect = this.trigger().nativeElement.getBoundingClientRect();
    const viewportWidth = this.host.nativeElement.ownerDocument.defaultView?.innerWidth ?? 0;
    this.opensToStart.set(rect.left + rect.width / 2 < viewportWidth / 2);
    this.open.set(true);
    // Gli item esistono solo dopo il render del blocco @if: si aspetta un frame.
    requestAnimationFrame(() => this.focusItem(Math.max(index, 0)));
  }

  private focusItem(index: number): void {
    this.items()[index]?.nativeElement.focus();
  }

  private close(): void {
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }
}
