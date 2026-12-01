import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ChatApi } from './core/api/chat-api';
import { App } from './app';
import { ThemeService } from './core/theme/theme.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    // jsdom non implementa scrollTo: l'auto-scroll della chat lo chiama in requestAnimationFrame.
    Element.prototype.scrollTo ??= () => undefined;
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: ChatApi,
          useValue: { createConversation: () => of({ id: 'c1' }), getHistory: () => of(null) },
        },
      ],
    }).compileComponents();
  });

  it('ha header, main e footer con lo skip link verso la chat', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Planty Chef');
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('main#chat')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
    expect(el.querySelector('a.skip-link')?.getAttribute('href')).toBe('#chat');
  });

  it('cambia tema dal menu e lo chiude', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('pc-theme-menu button');

    trigger?.click();
    await fixture.whenStable();
    const items = [...el.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');
    expect(items.map((i) => i.textContent?.trim())).toEqual(['Chiaro', 'Scuro', 'Terra', 'Auto']);

    items.find((i) => i.textContent?.trim() === 'Terra')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(ThemeService).preference()).toBe('earth');
    expect(document.documentElement.getAttribute('data-theme')).toBe('earth');
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(trigger?.textContent).toContain('Terra');
  });
});
