import { TestBed } from '@angular/core/testing';
import { Composer } from './composer';

describe('Composer', () => {
  async function setup(busy = false) {
    await TestBed.configureTestingModule({ imports: [Composer] }).compileComponents();
    const fixture = TestBed.createComponent(Composer);
    fixture.componentRef.setInput('busy', busy);
    const sent: string[] = [];
    fixture.componentInstance.send.subscribe((value) => sent.push(value));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const textarea = el.querySelector<HTMLTextAreaElement>('textarea');
    const button = el.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!textarea || !button) throw new Error('composer non renderizzato');
    return { fixture, sent, textarea, button };
  }

  async function type(
    fixture: { whenStable(): Promise<unknown> },
    textarea: HTMLTextAreaElement,
    value: string,
  ) {
    textarea.value = value;
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  function pressEnter(textarea: HTMLTextAreaElement, shiftKey: boolean): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: 'Enter', shiftKey, cancelable: true });
    textarea.dispatchEvent(event);
    return event;
  }

  it('Invio invia il testo ripulito e svuota il campo', async () => {
    const { fixture, sent, textarea } = await setup();
    await type(fixture, textarea, '  una zuppa veloce  ');

    const event = pressEnter(textarea, false);
    await fixture.whenStable();

    expect(event.defaultPrevented).toBe(true);
    expect(sent).toEqual(['una zuppa veloce']);
    expect(textarea.value).toBe('');
    expect(document.activeElement).toBe(textarea);
  });

  it('Maiusc+Invio va a capo e non invia', async () => {
    const { fixture, sent, textarea } = await setup();
    await type(fixture, textarea, 'prima riga');

    const event = pressEnter(textarea, true);

    expect(event.defaultPrevented).toBe(false);
    expect(sent).toEqual([]);
  });

  it('con testo vuoto il bottone è aria-disabled e non emette', async () => {
    const { fixture, sent, textarea, button } = await setup();
    await type(fixture, textarea, '   ');

    expect(button.getAttribute('aria-disabled')).toBe('true');
    pressEnter(textarea, false);
    button.click();
    await fixture.whenStable();
    expect(sent).toEqual([]);
  });

  it('mentre è occupato resta raggiungibile ma non invia', async () => {
    const { fixture, sent, textarea, button } = await setup(true);
    await type(fixture, textarea, 'ancora una');

    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Risposta in arrivo');
    pressEnter(textarea, false);
    await fixture.whenStable();
    expect(sent).toEqual([]);
    expect(textarea.value).toBe('ancora una');
  });
});
