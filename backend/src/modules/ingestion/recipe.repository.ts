import type { Client } from '../../infrastructure/db/client.ts';
import type { NormalizedRecipe } from './ingestion.types.ts';

export interface RecipeToStore {
  recipe: NormalizedRecipe;
  characteristicSentence: string;
  embedding: number[];
  embeddingModel: string;
}

export interface RecipeRepository {
  /** Id già presenti: l'ingestion li salta e riprende da dove si era fermata. */
  listIds(): Promise<Set<number>>;
  /** Inserisce o aggiorna per id, in una sola transazione per lotto. */
  upsertMany(items: readonly RecipeToStore[]): Promise<void>;
}

const UPSERT_SQL = `
INSERT INTO recipes (
  id, title, summary, source_url, image_url, ready_in_minutes, servings,
  vegan, vegetarian, gluten_free, dairy_free, dish_types, cuisines, tags,
  ingredients, instructions, characteristic_sentence, embedding, embedding_model, ingested_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, vector32(?), ?, ?)
ON CONFLICT(id) DO UPDATE SET
  title = excluded.title,
  summary = excluded.summary,
  source_url = excluded.source_url,
  image_url = excluded.image_url,
  ready_in_minutes = excluded.ready_in_minutes,
  servings = excluded.servings,
  vegan = excluded.vegan,
  vegetarian = excluded.vegetarian,
  gluten_free = excluded.gluten_free,
  dairy_free = excluded.dairy_free,
  dish_types = excluded.dish_types,
  cuisines = excluded.cuisines,
  tags = excluded.tags,
  ingredients = excluded.ingredients,
  instructions = excluded.instructions,
  characteristic_sentence = excluded.characteristic_sentence,
  embedding = excluded.embedding,
  embedding_model = excluded.embedding_model,
  ingested_at = excluded.ingested_at
`;

/** I booleani diventano 0/1 e le liste JSON: libSQL non ha tipi nativi per nessuno dei due. */
function toArgs(item: RecipeToStore, ingestedAt: string): (string | number | null)[] {
  const { recipe } = item;
  return [
    recipe.id,
    recipe.title,
    recipe.summary,
    recipe.sourceUrl,
    recipe.imageUrl,
    recipe.readyInMinutes,
    recipe.servings,
    Number(recipe.vegan),
    Number(recipe.vegetarian),
    Number(recipe.glutenFree),
    Number(recipe.dairyFree),
    JSON.stringify(recipe.dishTypes),
    JSON.stringify(recipe.cuisines),
    JSON.stringify(recipe.tags),
    JSON.stringify(recipe.ingredients),
    JSON.stringify(recipe.instructions),
    item.characteristicSentence,
    JSON.stringify(item.embedding),
    item.embeddingModel,
    ingestedAt,
  ];
}

export function createRecipeRepository(db: Client): RecipeRepository {
  return {
    async listIds() {
      const result = await db.execute('SELECT id FROM recipes');
      return new Set(result.rows.map((row) => Number(row.id)));
    },

    async upsertMany(items) {
      if (items.length === 0) {
        return;
      }
      const ingestedAt = new Date().toISOString();
      await db.batch(
        items.map((item) => ({ sql: UPSERT_SQL, args: toArgs(item, ingestedAt) })),
        'write',
      );
    },
  };
}
