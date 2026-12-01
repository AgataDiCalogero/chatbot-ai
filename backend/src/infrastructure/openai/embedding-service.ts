import { RAG } from '../../config/constants.ts';
import { AppError } from '../../shared/errors/app-error.ts';
import { toLlmAppError } from './openai-errors.ts';
import type { OpenAI } from './openai-client.ts';

export interface EmbeddingService {
  readonly model: string;
  /** Un vettore per ogni testo, nello stesso ordine dell'input. */
  embed(texts: readonly string[]): Promise<number[][]>;
}

/** Stesso modello e stesse dimensioni per ingestion e query: altrimenti le distanze non hanno senso. */
export function createEmbeddingService(openai: OpenAI, model: string): EmbeddingService {
  return {
    model,
    async embed(texts) {
      if (texts.length === 0) {
        return [];
      }

      let vectors: number[][];
      try {
        const response = await openai.embeddings.create({
          model,
          input: [...texts],
          dimensions: RAG.EMBEDDING_DIMENSIONS,
        });
        vectors = response.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
      } catch (error) {
        throw toLlmAppError(error);
      }

      const wrongSize = vectors.find((vector) => vector.length !== RAG.EMBEDDING_DIMENSIONS);
      if (vectors.length !== texts.length || wrongSize) {
        throw new AppError('LLM_UNAVAILABLE', {
          detail: 'OpenAI: numero o dimensione degli embedding inattesi',
        });
      }
      return vectors;
    },
  };
}
