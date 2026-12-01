import { UI_TEXT } from '../../core/i18n/ui-text';
import type { QuickReply } from '../../shared/ui/quick-replies/quick-reply';
import type { ChatMessageDto, RecipeCardDto } from '@planty-chef/contracts';

const Q = UI_TEXT.quickReplies;
/** Oltre questa lunghezza il titolo sulla pillola viene accorciato all'ultima parola intera. */
const LABEL_MAX_CHARS = 24;

interface Topic {
  pattern: RegExp;
  options: readonly string[];
}

/** Ogni argomento che l'assistente può chiedere, con le risposte pronte da proporre. */
const TOPICS: readonly Topic[] = [
  { pattern: /vegan|vegetarian/i, options: Q.diet },
  { pattern: /tempo|minut|velo|lung/i, options: Q.time },
  { pattern: /glutine|lattic|lattos|intolleran|allerg|evitare/i, options: Q.intolerances },
  // Solo domande esplicite sul tipo di piatto: i nomi dei piatti compaiono anche in altre domande.
  {
    pattern:
      /tipo di piatto|che piatto|quale piatto|cosa (vuoi|ti va|preferisci) (cucinare|mangiare|preparare)/i,
    options: Q.dish,
  },
];

function plain(texts: readonly string[]): QuickReply[] {
  return texts.map((text) => ({ label: text, text }));
}

function shortTitle(title: string): string {
  if (title.length <= LABEL_MAX_CHARS) {
    return title;
  }
  const cut = title.slice(0, LABEL_MAX_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

/** Sotto una risposta con ricette: una pillola per ricetta mostrata, poi una ricerca nuova. */
function afterRecipes(recipes: readonly RecipeCardDto[]): QuickReply[] {
  const details = recipes[0]?.details
    ? []
    : recipes.map((recipe) => ({
        label: shortTitle(recipe.title),
        text: `${Q.detailsOf} ${recipe.title}`,
      }));
  return [...details, { label: Q.searchAgain, text: Q.searchAgain, secondary: true }];
}

/** L'ultima frase che finisce con un punto interrogativo: il resto del testo non conta. */
function lastQuestion(content: string): string {
  const questions = content.match(/[^.!?\n]*\?/g);
  return questions?.at(-1) ?? content;
}

function afterQuestion(content: string): QuickReply[] {
  const matched = TOPICS.filter((topic) => topic.pattern.test(content)).flatMap(
    (topic) => topic.options,
  );
  return plain([...new Set(matched.length > 0 ? matched : [...Q.diet, ...Q.time])]);
}

/**
 * Funzione pura: dato lo stato della chat restituisce i suggerimenti da mostrare.
 * A chat vuota propone richieste di partenza; sotto le ricette i dettagli di una di esse o una
 * ricerca nuova; dopo una domanda dell'assistente le risposte utili per quella domanda.
 */
export function quickRepliesFor(messages: readonly ChatMessageDto[]): readonly QuickReply[] {
  if (messages.length === 0) {
    return plain(Q.starters);
  }
  const last = messages.at(-1);
  if (!last || last.role !== 'assistant') {
    return [];
  }
  if (last.recipes.length > 0) {
    return afterRecipes(last.recipes);
  }
  // Le risposte alle domande servono solo al chiarimento iniziale: dopo le prime ricette
  // una domanda dell'assistente riguarda ciò che ha mostrato, e le opzioni fisse non c'entrano.
  const recipesShown = messages.some((message) => message.recipes.length > 0);
  if (recipesShown || !last.content.includes('?')) {
    return [];
  }
  return afterQuestion(lastQuestion(last.content));
}
