import { LiveAnnouncer } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { ChatApi } from '../../core/api/chat-api';
import { ChatStore } from './chat.store';
import type { ChatStreamEvent, RecipeCardDto } from '@planty-chef/contracts';

const CARD: RecipeCardDto = {
  id: 1,
  title: 'Soup',
  summary: 's',
  imageUrl: null,
  sourceUrl: null,
  readyInMinutes: 10,
  servings: 2,
  vegan: true,
  glutenFree: true,
  dairyFree: true,
  details: null,
};

describe('ChatStore', () => {
  let stream: Subject<ChatStreamEvent>;
  let api: {
    createConversation: () => unknown;
    getHistory: () => unknown;
    sendMessage: () => unknown;
  };
  let announced: string[];

  beforeEach(() => {
    localStorage.clear();
    stream = new Subject<ChatStreamEvent>();
    announced = [];
    api = {
      createConversation: () => of({ id: 'c-new' }),
      getHistory: () => of({ id: 'c-old', messages: [] }),
      sendMessage: () => stream.asObservable(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ChatApi, useValue: api },
        { provide: LiveAnnouncer, useValue: { announce: (t: string) => announced.push(t) } },
      ],
    });
  });

  it('senza id salvato crea una conversazione e la salva', () => {
    const store = TestBed.inject(ChatStore);

    store.init();

    expect(store.status()).toBe('idle');
    expect(localStorage.getItem('planty-chef.conversation')).toBe('c-new');
  });

  it('con id salvato ripristina lo storico', () => {
    localStorage.setItem('planty-chef.conversation', 'c-old');
    api.getHistory = () =>
      of({
        id: 'c-old',
        messages: [{ id: 'm', role: 'user', content: 'ciao', recipes: [], createdAt: '' }],
      });
    const store = TestBed.inject(ChatStore);

    store.init();

    expect(store.messages().map((m) => m.content)).toEqual(['ciao']);
    expect(announced).toContain('Conversazione ripristinata');
  });

  it('se lo storico non esiste più riparte da una conversazione nuova', () => {
    localStorage.setItem('planty-chef.conversation', 'gone');
    api.getHistory = () => throwError(() => new HttpErrorResponse({ status: 404 }));
    const store = TestBed.inject(ChatStore);

    store.init();

    expect(localStorage.getItem('planty-chef.conversation')).toBe('c-new');
    expect(store.status()).toBe('idle');
  });

  it('invia e traduce lo stream in messaggi, tool attivo e card', () => {
    const store = TestBed.inject(ChatStore);
    store.init();

    store.send('zuppa');
    expect(store.status()).toBe('streaming');
    expect(store.messages().map((m) => m.role)).toEqual(['user', 'assistant']);

    stream.next({
      type: 'tool_start',
      tool: 'searchRecipes',
      criteria: {
        query: 'soup',
        diet: null,
        intolerances: [],
        dishType: null,
        maxReadyTime: null,
        excludeIngredients: [],
      },
    });
    expect(store.activeTool()?.tool).toBe('searchRecipes');

    stream.next({ type: 'recipes', recipes: [CARD] });
    stream.next({ type: 'text_delta', delta: 'Ecco ' });
    stream.next({ type: 'text_delta', delta: 'una zuppa.' });
    stream.next({ type: 'done', messageId: 'srv-1' });
    stream.complete();

    const last = store.messages().at(-1);
    expect(last).toMatchObject({ id: 'srv-1', content: 'Ecco una zuppa.', recipes: [CARD] });
    expect(store.activeTool()).toBeNull();
    expect(store.status()).toBe('idle');
    expect(announced).toEqual([
      'Cerco ricette',
      '1 ricette trovate',
      'Risposta completata. Ecco una zuppa.',
    ]);
  });

  it('in errore toglie la bolla vuota, tiene il messaggio utente ed espone il codice', () => {
    const store = TestBed.inject(ChatStore);
    store.init();

    store.send('ciao');
    stream.next({ type: 'error', code: 'LLM_UNAVAILABLE', message: 'x' });

    expect(store.error()).toBe('LLM_UNAVAILABLE');
    expect(store.messages().map((m) => m.role)).toEqual(['user']);
    expect(store.status()).toBe('idle');
  });

  it('traduce un errore HTTP di rete e quello 429 del backend', () => {
    const store = TestBed.inject(ChatStore);
    store.init();
    api.sendMessage = () => throwError(() => new HttpErrorResponse({ status: 0 }));
    store.send('a');
    expect(store.error()).toBe('NETWORK');

    api.sendMessage = () =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 429,
            error: { error: { code: 'RATE_LIMITED', message: '' } },
          }),
      );
    store.send('b');
    expect(store.error()).toBe('RATE_LIMITED');
  });

  it('non invia mentre sta ricevendo e ignora i messaggi vuoti', () => {
    const store = TestBed.inject(ChatStore);
    store.init();

    store.send('   ');
    expect(store.messages()).toEqual([]);

    store.send('uno');
    store.send('due');
    expect(store.messages().filter((m) => m.role === 'user')).toHaveLength(1);
  });

  it('Nuova chat da chat vuota chiede solo il focus', () => {
    const store = TestBed.inject(ChatStore);
    store.init();
    let created = 0;
    api.createConversation = () => {
      created += 1;
      return of({ id: 'c-x' });
    };

    store.newChat();

    expect(store.focusRequests()).toBe(1);
    expect(created).toBe(0);
  });

  it('Nuova chat svuota e crea un’altra conversazione', () => {
    const store = TestBed.inject(ChatStore);
    store.init();
    store.send('ciao');
    stream.complete();

    store.newChat();

    expect(store.messages()).toEqual([]);
    expect(store.status()).toBe('idle');
  });
});
