import type { InValue } from '@libsql/client';
import type { RecipeCardDto, RecipeDetailsDto } from '@planty-chef/contracts';
import type { Client } from '../../infrastructure/db/client.ts';
import type { SearchCriteria } from './search-criteria.schema.ts';

export interface ScoredRecipe {
  card: RecipeCardDto;
  /** Distanza coseno dalla query: 0 identica, 2 opposta. */
  distance: number;
}

export interface RecipeSearchRepository {
  /** Filtri rigidi e ordinamento per distanza in una sola query. */
  search(criteria: SearchCriteria, embedding: number[], topK: number): Promise<ScoredRecipe[]>;
  findDetails(id: number): Promise<(RecipeCardDto & { details: RecipeDetailsDto }) | null>;
}

const CARD_COLUMNS = `id, title, summary, image_url, source_url, ready_in_minutes, servings,
  vegan, gluten_free, dairy_free`;

type Row = Record<string, InValue | undefined>;

function toNumberOrNull(value: InValue | undefined): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function toCard(row: Row): RecipeCardDto {
  return {
    id: Number(row.id),
    title: String(row.title),
    summary: String(row.summary),
    imageUrl: row.image_url === null || row.image_url === undefined ? null : String(row.image_url),
    sourceUrl:
      row.source_url === null || row.source_url === undefined ? null : String(row.source_url),
    readyInMinutes: toNumberOrNull(row.ready_in_minutes),
    servings: toNumberOrNull(row.servings),
    vegan: Number(row.vegan) === 1,
    glutenFree: Number(row.gluten_free) === 1,
    dairyFree: Number(row.dairy_free) === 1,
    details: null,
  };
}

interface WhereClause {
  sql: string;
  args: InValue[];
}

/** Ogni filtro è un pezzo di WHERE con i suoi parametri bindati: niente SQL costruito da stringhe utente. */
function buildWhere(criteria: SearchCriteria): WhereClause {
  const parts: string[] = [];
  const args: InValue[] = [];

  if (criteria.diet === 'vegan') parts.push('vegan = 1');
  if (criteria.diet === 'vegetarian') parts.push('vegetarian = 1');
  if (criteria.intolerances.includes('gluten')) parts.push('gluten_free = 1');
  if (criteria.intolerances.includes('dairy')) parts.push('dairy_free = 1');
  if (criteria.dishType !== null) {
    parts.push('EXISTS (SELECT 1 FROM json_each(dish_types) WHERE value = ?)');
    args.push(criteria.dishType);
  }
  if (criteria.maxReadyTime !== null) {
    parts.push('ready_in_minutes IS NOT NULL AND ready_in_minutes <= ?');
    args.push(criteria.maxReadyTime);
  }
  for (const ingredient of criteria.excludeIngredients) {
    parts.push(
      "NOT EXISTS (SELECT 1 FROM json_each(ingredients) WHERE lower(value) LIKE '%' || ? || '%')",
    );
    args.push(ingredient.toLowerCase());
  }

  return { sql: parts.length > 0 ? `WHERE ${parts.join(' AND ')}` : '', args };
}

export function createRecipeSearchRepository(db: Client): RecipeSearchRepository {
  return {
    async search(criteria, embedding, topK) {
      const where = buildWhere(criteria);
      const result = await db.execute({
        sql: `SELECT ${CARD_COLUMNS}, vector_distance_cos(embedding, vector32(?)) AS distance
              FROM recipes ${where.sql}
              ORDER BY distance
              LIMIT ?`,
        args: [JSON.stringify(embedding), ...where.args, topK],
      });
      return result.rows.map((row) => ({ card: toCard(row), distance: Number(row.distance) }));
    },

    async findDetails(id) {
      const result = await db.execute({
        sql: `SELECT ${CARD_COLUMNS}, ingredients, instructions FROM recipes WHERE id = ?`,
        args: [id],
      });
      const row = result.rows[0];
      if (!row) {
        return null;
      }
      const details: RecipeDetailsDto = {
        ingredients: JSON.parse(String(row.ingredients)) as string[],
        instructions: JSON.parse(String(row.instructions)) as string[],
      };
      return { ...toCard(row), details };
    },
  };
}
