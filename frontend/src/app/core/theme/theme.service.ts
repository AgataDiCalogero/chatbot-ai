import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal, untracked } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'earth' | 'system';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'earth', 'system'];

const STORAGE_KEY = 'planty-chef.theme';
const TRANSITION_CLASS = 'theme-transition';
const TRANSITION_MS = 600;

function isPreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/**
 * Preferenza di tema dell'utente. `system` lascia decidere `prefers-color-scheme` al CSS;
 * le altre la forzano tramite `data-theme` sulla radice del documento.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = this.document.defaultView?.localStorage ?? null;

  readonly preference = signal<ThemePreference>(this.readStored());

  constructor() {
    effect(() => {
      const value = this.preference();
      const root = this.document.documentElement;
      untracked(() => this.fadeColors(root));
      if (value === 'system') {
        root.removeAttribute('data-theme');
      } else {
        root.setAttribute('data-theme', value);
      }
      this.storage?.setItem(STORAGE_KEY, value);
    });
  }

  setPreference(value: ThemePreference): void {
    this.preference.set(value);
  }

  /** Sfuma i colori durante il cambio; la classe sparisce a transizione finita. */
  private fadeColors(root: HTMLElement): void {
    root.classList.add(TRANSITION_CLASS);
    this.document.defaultView?.setTimeout(
      () => root.classList.remove(TRANSITION_CLASS),
      TRANSITION_MS,
    );
  }

  private readStored(): ThemePreference {
    const stored = this.storage?.getItem(STORAGE_KEY);
    return isPreference(stored) ? stored : 'system';
  }
}
