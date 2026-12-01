import { quickRepliesFor } from './quick-replies';
import type { ChatMessageDto, RecipeCardDto } from '@planty-chef/contracts';

function card(id: number, title: string): RecipeCardDto {
  return {
    id,
    title,
    summary: 's',
    imageUrl: null,
    sourceUrl: null,
    readyInMinutes: null,
    servings: null,
    vegan: true,
    glutenFree: true,
    dairyFree: true,
    details: null,
  };
}

function assistant(content: string, recipes: RecipeCardDto[] = []): ChatMessageDto {
  return { id: 'a', role: 'assistant', content, recipes, createdAt: '' };
}

const labels = (messages: ChatMessageDto[]) => quickRepliesFor(messages).map((r) => r.label);

describe('quickRepliesFor', () => {
  it('a chat vuota propone richieste di partenza che inviano lo stesso testo', () => {
    const replies = quickRepliesFor([]);

    expect(replies.length).toBeGreaterThan(0);
    expect(replies.every((reply) => reply.label === reply.text)).toBe(true);
  });

  it('dopo una domanda sulla dieta propone vegana e vegetariana', () => {
    const replies = labels([assistant('Preferisci vegana o vegetariana?')]);

    expect(replies).toContain('Vegana');
    expect(replies).toContain('Vegetariana');
    expect(replies).not.toContain('Entro 30 minuti');
  });

  it('se la domanda nomina un piatto ma chiede la dieta, propone solo la dieta', () => {
    expect(labels([assistant('Preferisci un dolce vegano o vegetariano?')])).toEqual([
      'Vegana',
      'Vegetariana',
    ]);
  });

  it('dopo una domanda esplicita sul tipo di piatto propone i piatti', () => {
    expect(labels([assistant('Che tipo di piatto cerchi?')])).toContain('Un dolce');
  });

  it('dopo una domanda sul tempo e sulle intolleranze unisce le opzioni senza doppioni', () => {
    const replies = labels([
      assistant('Hai un limite di tempo o ingredienti da evitare, tipo glutine?'),
    ]);

    expect(replies).toContain('Entro 30 minuti');
    expect(replies).toContain('Senza glutine');
    expect(new Set(replies).size).toBe(replies.length);
  });

  it('sotto le ricette propone i titoli accorciati che chiedono i dettagli, più una ricerca nuova', () => {
    const replies = quickRepliesFor([
      assistant('Ecco due idee.', [
        card(1, 'Lentil Soup'),
        card(2, 'Quinoa and Chickpea Salad with Sun-Dried Tomatoes'),
      ]),
    ]);

    expect(replies.map((r) => r.label)).toEqual([
      'Lentil Soup',
      'Quinoa and Chickpea…',
      'Cerca qualcos’altro',
    ]);
    expect(replies[1]?.text).toBe(
      'Ingredienti e procedimento di Quinoa and Chickpea Salad with Sun-Dried Tomatoes',
    );
    expect(replies.map((r) => r.secondary === true)).toEqual([false, false, true]);
  });

  it('sotto un dettaglio già mostrato propone solo una ricerca nuova', () => {
    const shown = {
      ...card(1, 'Lentil Soup'),
      details: { ingredients: ['a'], instructions: ['b'] },
    };

    expect(labels([assistant('Ecco il procedimento.', [shown])])).toEqual(['Cerca qualcos’altro']);
  });

  it('guarda solo l’ultima domanda, non il resto del testo', () => {
    const replies = labels([
      assistant('Pronto in 20 minuti, senza latticini. Preferisci vegana o vegetariana?'),
    ]);

    expect(replies).toEqual(['Vegana', 'Vegetariana']);
  });

  it('dopo che sono comparse ricette, una domanda senza ricette non propone niente', () => {
    const replies = quickRepliesFor([
      assistant('Ecco.', [card(1, 'Lentil Soup')]),
      { id: 'u', role: 'user', content: 'altro', recipes: [], createdAt: '' },
      assistant('Vuoi un’alternativa senza latticini o entro 30 minuti?'),
    ]);

    expect(replies).toEqual([]);
  });

  it('non propone niente senza domanda né ricette, o dopo un messaggio utente', () => {
    expect(labels([assistant('Buon appetito.')])).toEqual([]);
    expect(
      labels([{ id: 'u', role: 'user', content: 'ciao', recipes: [], createdAt: '' }]),
    ).toEqual([]);
  });
});
