# Contratto API

I tipi di questo documento vivono in `packages/contracts/src/` e sono importati sia dal backend sia dal frontend: quel pacchetto è la fonte di verità, questo documento la spiega.

Lo stato di ciascun endpoint è indicato nella tabella.

## Endpoint

| Metodo | Path                              | Descrizione                                                                                      | Stato          |
| ------ | --------------------------------- | ------------------------------------------------------------------------------------------------ | -------------- |
| `GET`  | `/api/health`                     | Stato del servizio e del database; il frontend lo usa anche per "svegliare" il backend su Render | **Fatto (M1)** |
| `POST` | `/api/conversations`              | Crea una conversazione, risponde `201` con l'id                                                  | **Fatto (M4)** |
| `GET`  | `/api/conversations/:id/messages` | Storico per ricostruire la chat dopo un reload                                                   | **Fatto (M4)** |
| `POST` | `/api/conversations/:id/messages` | Invia un messaggio, risponde in streaming SSE                                                    | **Fatto (M4)** |
| `POST` | `/api/admin/ingest`               | Avvia l'ingestion delle ricette; richiede `Authorization: Bearer <ADMIN_TOKEN>`                  | **Fatto (M2)** |

### GET /api/health

```json
{ "status": "ok", "db": "up" }
```

`status` vale `degraded` se il database non risponde.

### POST /api/conversations

Risposta `201`:

```json
{ "id": "3f2a…" }
```

L'id è un UUID generato dal server. Chi lo possiede può leggere la conversazione: non c'è autenticazione, quindi l'id è di fatto una chiave di accesso e non va condiviso.

### GET /api/conversations/:id/messages

```json
{
  "id": "3f2a…",
  "messages": [
    {
      "id": "…",
      "role": "assistant",
      "content": "Ecco due primi senza glutine…",
      "recipes": [],
      "createdAt": "2026-09-21T10:00:00.000Z"
    }
  ]
}
```

Le chiamate ai tool restano nella memoria del backend e non compaiono qui.

### POST /api/conversations/:id/messages

Richiesta:

```json
{ "message": "Un primo senza glutine pronto in 30 minuti" }
```

Il messaggio può essere lungo da 1 a 1000 caratteri (`CHAT_LIMITS.MAX_MESSAGE_LENGTH`).

Risposta: `Content-Type: text/event-stream`. Ogni evento è un frame `data: <json>\n\n`; ogni 15 secondi viene inviato un commento `: ping` per tenere viva la connessione.

### POST /api/admin/ingest

Richiede `Authorization: Bearer <ADMIN_TOKEN>`; il confronto è a tempo costante. La rotta esiste solo se nel `.env` ci sono sia `ADMIN_TOKEN` sia `SPOONACULAR_API_KEY`, altrimenti risponde `404`.

Richiesta (corpo opzionale):

```json
{ "limit": 20 }
```

`limit` è un intero tra 1 e 500 (default 250). La chiamata è sincrona e con centinaia di ricette dura qualche minuto.

Risposta (`IngestionResult`):

```json
{ "fetched": 20, "skipped": 6, "ingested": 14 }
```

`skipped` conta sia le ricette già presenti nel database sia quelle scartate perché senza ingredienti o procedimento.

## Eventi dello stream

Tipo `ChatStreamEvent` in `packages/contracts/src/chat-stream.d.ts`.

| Evento       | Payload                                                                               | Significato                                                                           |
| ------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `tool_start` | `{ tool: 'searchRecipes', criteria }` oppure `{ tool: 'getRecipeDetails', recipeId }` | L'LLM ha deciso di cercare: alimenta il chip in UI e l'annuncio per gli screen reader |
| `recipes`    | `{ recipes: RecipeCardDto[] }`                                                        | Schede prese dal database, mostrate come card                                         |
| `text_delta` | `{ delta: string }`                                                                   | Pezzo di testo della risposta                                                         |
| `done`       | `{ messageId: string }`                                                               | Risposta completata e salvata                                                         |
| `error`      | `{ code: ErrorCode, message: string }`                                                | Errore a metà stream: la connessione si chiude subito dopo                            |

Esempio di sequenza per una richiesta completa:

```
tool_start → recipes → text_delta × N → done
```

Per una richiesta ancora vaga, l'LLM chiede chiarimenti e la sequenza è solo `text_delta × N → done`, senza `tool_start`: è la prova che la RAG viene chiamata solo quando serve.

## Errori

Le risposte di errore non in streaming hanno questo corpo, senza stack trace né dettagli interni:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "…" } }
```

| Codice                   | HTTP | Quando                                                                               |
| ------------------------ | ---- | ------------------------------------------------------------------------------------ |
| `VALIDATION_ERROR`       | 400  | Corpo o parametri non validi                                                         |
| `NOT_FOUND`              | 404  | Rotta inesistente                                                                    |
| `UNAUTHORIZED`           | 401  | Token admin mancante o errato                                                        |
| `CONVERSATION_NOT_FOUND` | 404  | Id conversazione inesistente                                                         |
| `RATE_LIMITED`           | 429  | Troppe richieste dallo stesso IP: 10 messaggi al minuto in chat, 5 ingestion all'ora |
| `LLM_UNAVAILABLE`        | 502  | Il provider LLM ha risposto con un errore                                            |
| `LLM_TIMEOUT`            | 504  | Il provider LLM non ha risposto in tempo                                             |
| `INTERNAL_ERROR`         | 500  | Tutto il resto                                                                       |

Il frontend traduce il codice in un messaggio italiano (`core/errors/error-messages.ts`, pianificato M7): i testi per l'utente non arrivano dal backend.

## Tool dell'LLM

Definizioni ed esecuzione in `backend/src/modules/rag/recipe-tools.ts` (M3); il loop che li chiama è `modules/agent/agent.service.ts` (M4). Gli argomenti generati dal modello vengono **rivalidati con zod** prima dell'esecuzione: sono input non fidato.

**`searchRecipes`**

| Argomento            | Tipo                              | Note                                   |
| -------------------- | --------------------------------- | -------------------------------------- |
| `query`              | `string`                          | In inglese, come il dataset            |
| `diet`               | `'vegan' \| 'vegetarian' \| null` | —                                      |
| `intolerances`       | `('gluten' \| 'dairy')[]`         | Filtro rigido                          |
| `dishType`           | enum \| `null`                    | Sottoinsieme dei dishTypes Spoonacular |
| `maxReadyTime`       | `number \| null`                  | Minuti                                 |
| `excludeIngredients` | `string[]`                        | In inglese                             |

Restituisce al massimo 3 ricette, oppure una lista vuota se nessuna supera la soglia di pertinenza.

**`getRecipeDetails`**: prende `{ id }` e restituisce ingredienti e procedimento di una ricetta già proposta.
