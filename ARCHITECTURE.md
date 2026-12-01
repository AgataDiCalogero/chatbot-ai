# Architettura

Documento vivo: descrive l'architettura di destinazione e segna cosa è già costruito. Le motivazioni delle scelte stanno in [docs/decisions.md](docs/decisions.md).

Legenda stato: **Fatto (Mx)** = presente nel repo · **Pianificato (Mx)** = previsto per quella milestone.

## Vista d'insieme

```
┌─ frontend (Angular) ──────────────┐     ┌─ backend (Express) ─────────────────────────┐
│ ChatPage (smart)                  │     │ routes → controller → service → repository  │
│  └ ChatStore (signals)            │ SSE │                                             │
│     └ ChatApi ────────────────────┼────▶│ ChatController                              │
│ componenti dumb (message, card…)  │     │  └ AgentService  ── loop max 4 iterazioni   │
└───────────────────────────────────┘     │       ├ MemoryService   → conversations/messages
                                          │       ├ LlmClient (port) → OpenAI (adapter) │
                                          │       └ ToolRegistry                        │
                                          │            ├ searchRecipes                  │
                                          │            └ getRecipeDetails               │
                                          │                 └ RecipeSearchService       │
                                          │                      ├ EmbeddingService     │
                                          │                      └ RecipeRepository     │
                                          └──────────────────────────┬──────────────────┘
                                                                     │
                                              libSQL (file in locale / Turso in produzione)
                                              tabelle: recipes · conversations · messages
```

## Flusso di un messaggio

Stato: **Fatto (M4)**.

1. Il frontend invia `POST /api/conversations/:id/messages` e riceve una risposta `text/event-stream`.
2. `MemoryService` carica la finestra degli ultimi messaggi dal database e vi aggiunge il messaggio dell'utente.
3. `AgentService` chiama l'LLM in streaming, passando system prompt, storico e definizioni dei tool.
4. Se il modello emette una chiamata a un tool:
   - il backend manda subito un evento `tool_start` (alimenta il chip "sto cercando" in UI);
   - `RecipeToolExecutor` (`modules/rag/recipe-tools.ts`) valida gli argomenti con zod ed esegue il tool;
   - i risultati vengono inviati come evento `recipes` e reimmessi nel contesto dell'LLM.
5. Il testo finale arriva al client pezzo per pezzo con eventi `text_delta`, poi `done`.
6. `MemoryService` salva messaggio utente, chiamate ai tool, risultati e risposta dell'assistente.

Guardie: massimo 4 iterazioni del loop (l'ultima con `tool_choice: 'none'`, così il modello deve rispondere a parole), timeout sull'LLM, e `AbortController` collegato alla disconnessione del client, così un utente che chiude la pagina smette di consumare token. Il turno viene salvato in memoria solo a fine giro: se l'LLM fallisce o risponde senza testo, non resta nulla di parziale e il client riceve un evento `error`.

L'adapter della Responses API (`infrastructure/openai/responses-stream.ts`) usa `reasoning.effort: 'low'` e un limite di output che comprende i token di ragionamento dei modelli gpt-5: una risposta `incomplete` è trattata come errore, non come testo vuoto.

## Layer del backend

| Layer          | Cartella                                              | Responsabilità                                                     | Stato         |
| -------------- | ----------------------------------------------------- | ------------------------------------------------------------------ | ------------- |
| Config         | `src/config/`                                         | Validazione env con zod, costanti applicative                      | Fatto (M0)    |
| Infrastructure | `src/infrastructure/`                                 | Client libSQL e migrazioni (M1); adapter OpenAI e Spoonacular (M2) | Fatto (M1-M2) |
| HTTP           | `src/modules/<modulo>/` (routes, controller, schemas) | Rotte, validazione input, scrittura SSE                            | Fatto (M1-M5) |
| Agent          | `src/modules/agent/`                                  | System prompt, loop LLM, registry dei tool                         | Fatto (M4)    |
| RAG            | `src/modules/rag/`                                    | Embedding della query, ricerca ibrida, soglia di pertinenza        | Fatto (M3)    |
| Memory         | `src/modules/memory/`                                 | Persistenza e ricostruzione della conversazione                    | Fatto (M4)    |
| Ingestion      | `src/modules/ingestion/`                              | ETL Spoonacular: fetch, normalizzazione, frasi, embedding          | Fatto (M2)    |

Regola: le dipendenze vanno in una sola direzione, `routes → controller → service → repository/infrastructure`. La composizione delle dipendenze avviene in un unico punto (`container.ts`), senza framework di dependency injection.

## Ricerca ibrida

Stato: **Fatto (M3)**, in `src/modules/rag/`: `RecipeSearchRepository` (query qui sotto), `RecipeSearchService` (embedding della query e soglia) e `recipe-tools.ts` (definizioni dei due tool per la Responses API con `zodResponsesFunction`, rivalidazione degli argomenti ed esecuzione). Il loop che li invoca sta in `src/modules/agent/` (M4).

La sola similarità semantica non garantisce i vincoli rigidi: una ricerca per "senza glutine" può restituire ricette con glutine. Quindi una sola query SQL fa entrambe le cose:

```sql
SELECT id, title, ..., vector_distance_cos(embedding, vector32(:queryEmbedding)) AS distance
FROM recipes
WHERE (:diet IS NULL OR ...)          -- filtri rigidi sui metadati
  AND (:maxReadyTime IS NULL OR ready_in_minutes <= :maxReadyTime)
ORDER BY distance
LIMIT :topK;
```

I risultati oltre la soglia `RAG.SIMILARITY_MAX_DISTANCE` (0,6) vengono scartati: meglio rispondere "non ho trovato niente" che proporre una ricetta non pertinente. Quelli sopra `RAG.WEAK_MATCH_DISTANCE` (0,45) arrivano al modello come `fit: alternative` invece di `match`, così dice quando il piatto chiesto non c'è e propone il resto come alternativa (decisione 19). I filtri su `dish_types` e `ingredients` usano `json_each` sulle colonne JSON; l'esclusione di un ingrediente è un `LIKE` senza distinzione di maiuscole.

## Modello dati

Stato: **Fatto (M1)**. Le migrazioni sono moduli TypeScript (`src/infrastructure/db/migrations.ts`) e non file `.sql`, perché `tsc` non copia gli asset in `dist`; vengono applicate a ogni avvio e sono registrate in `schema_migrations`.

- `recipes`: dati della ricetta (titolo, summary ripulito dall'HTML, ingredienti e istruzioni in JSON), flag di dieta (`vegan`, `vegetarian`, `gluten_free`, `dairy_free`), la frase caratteristica generata dall'LLM e il suo `embedding F32_BLOB(1536)`.
- `conversations`: identificativo e date.
- `messages`: `kind` fra `user`, `assistant`, `tool_call`, `tool_result`, più `content` o `payload` JSON, ordinati da `seq`.

Le chiamate ai tool vengono salvate perché servono ai follow-up ("dammi gli ingredienti della seconda"). In UI però si mostrano solo i messaggi `user` e `assistant`.

## Ingestion delle ricette

Stato: **Fatto (M2)**. Una sola pipeline (`IngestionService`) usata sia dallo script `npm run ingest -- --limit N` sia da `POST /api/admin/ingest`.

1. `SpoonacularClient` chiama `complexSearch` con `diet=vegetarian` (che comprende le ricette vegane), `addRecipeInformation`, `fillIngredients` e `instructionsRequired`, a pagine di 100; la risposta è validata con zod.
2. `recipe.mapper.ts` toglie l'HTML dal summary, normalizza ingredienti e istruzioni (ordine dei passi, doppioni, spazi) e scarta le ricette che arrivano senza procedimento: succede anche con `instructionsRequired`.
3. `SentenceGenerator` chiede all'LLM, con structured output a gruppi di 10, una frase caratteristica in inglese per ricetta: è quella che viene vettorizzata, non il summary.
4. `EmbeddingService` calcola gli embedding a gruppi di 50 con `text-embedding-3-small` a 1536 dimensioni.
5. `RecipeRepository` scrive con `INSERT … ON CONFLICT(id) DO UPDATE` e `vector32()`.

Ogni pagina viene salvata prima di chiedere la successiva e al rilancio gli id già presenti vengono saltati: un errore di quota (Spoonacular risponde 402) non perde il lavoro fatto. Senza `SPOONACULAR_API_KEY` il servizio non viene costruito e la rotta admin non esiste.

## Memoria conversazionale

Stato: **Fatto (M4)**, in `src/modules/memory/`. All'LLM va una finestra degli ultimi 20 item (`CHAT_LIMITS.HISTORY_WINDOW`), tagliata in modo da non iniziare con un risultato di tool senza la sua chiamata.

La memoria sta nel database, non presso il provider LLM: le richieste usano `store: false` e il contesto viene ricostruito a ogni turno dalla tabella `messages`. Così la conversazione sopravvive a riavvii e redeploy, e il requisito di persistenza è soddisfatto da codice nostro.

## Sicurezza HTTP

Stato: **Fatto (M5)**, in `src/middleware/security.ts`. Helmet con le impostazioni di default (l'API serve solo JSON ed SSE), CORS limitato alle origini di `CORS_ORIGINS` e ai metodi GET e POST, rate limit per IP su `POST /api/conversations/:id/messages` (10 al minuto) e su `/api/admin` (5 all'ora). I limiti rispondono tramite l'error handler, quindi il 429 ha lo stesso corpo di tutti gli altri errori; `trust proxy` è attivo perché su Render l'app sta dietro un proxy. Il corpo JSON è limitato a 10 kB e il messaggio a 1000 caratteri.

## Frontend

Stato: **Fatto (M6-M8)**.

- `App` è la shell: header con "Nuova chat" e menu del tema, `main` con la chat, footer. Inietta `ThemeService` e `ChatStore` solo per le due azioni globali.
- `ChatPage` (`features/chat/`) è il componente smart della chat: inietta `ChatStore`, distribuisce dati ai figli, gestisce l'auto-scroll (solo se l'utente è già in fondo, altrimenti compare "Nuovi messaggi") e riporta il focus nel composer.
- `ChatStore` è una facciata a signals (`messages`, `status`, `activeTool`, `error`, `focusRequests`) che traduce gli eventi SSE in stato, salva l'id conversazione in `localStorage` e lo ripristina al reload (se il backend non lo riconosce più, riparte in silenzio da una chat nuova). Gli annunci agli screen reader passano da `LiveAnnouncer` del CDK: avvio della ricerca, ricette trovate, risposta completata.
- I componenti dumb in `shared/ui/` ricevono `input()` ed emettono `output()`, senza iniettare servizi: `pc-message-list`, `pc-message-bubble`, `pc-recipe-card`, `pc-tool-chip`, `pc-composer`, `pc-error-banner`, `pc-theme-menu`.
- `ChatApi` (`core/api/`) incapsula le chiamate HTTP; lo stream SSE arriva come eventi di progresso di `HttpClient` con backend fetch, e `sse-parser.ts` è una funzione pura che trasforma il testo parziale in eventi tipizzati. L'origine del backend viene da `environments/` tramite il token `API_BASE_URL`.
- `quick-replies.ts` (`features/chat/`) è una funzione pura che decide le risposte rapide (`QuickReply`: etichetta breve e testo inviato): richieste di partenza a chat vuota, titoli delle ricette mostrate che chiedono i dettagli più "Cerca qualcos'altro" sotto una risposta con card, opzioni mirate (dieta, tempo, intolleranze, piatto) sotto una domanda. Le rende `pc-message-list`: sotto la mascotte a chat vuota, in coda all'ultima bolla dell'assistente altrimenti.
- Gli errori HTTP diventano un codice (`core/errors/error-messages.ts`) e il testo per l'utente sta in `core/i18n/ui-text.ts`, come tutte le altre stringhe.

## Test

Stato: **Fatto (M9)**. Vitest in entrambi i workspace, senza chiamate reali a OpenAI o Spoonacular: il backend usa un database libSQL in memoria con le migrazioni vere e un `LlmClient` finto; il frontend usa jsdom con `ChatApi` sostituita.

| Area           | File                                                 | Casi coperti                                                                                              |
| -------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Config         | `config/env.schema.spec.ts`                          | Default, variabile mancante senza stampare segreti, CORS, database remoto obbligatorio in produzione      |
| Database       | `infrastructure/db/*.spec.ts`                        | Migrazioni idempotenti, vincoli sui tipi di messaggio, ricerca vettoriale nativa con filtri               |
| Ingestion      | `modules/ingestion/*.spec.ts`                        | Mapper (HTML, passi, ripieghi), frasi, pipeline rilanciabile e quota esaurita, rotta admin con token      |
| Ricerca ibrida | `modules/rag/*.spec.ts`                              | Soglia, filtri rigidi, topK, valori bindati (apici), tool con argomenti non validi e risultato vuoto      |
| Agent loop     | `modules/agent/agent.service.spec.ts`                | Richiesta vaga senza tool, richiesta completa con eventi in ordine, ultima iterazione, errori non salvati |
| Memoria        | `modules/memory/memory.service.spec.ts`              | Finestra, ordine, isolamento tra conversazioni, id sconosciuto                                            |
| HTTP           | `modules/*/*.routes.spec.ts`, `middleware/*.spec.ts` | 400, 404, 429 nel formato condiviso, SSE con evento `error`, helmet e CORS                                |
| Frontend: core | `core/api/*.spec.ts`, `core/theme/*.spec.ts`         | Parser SSE con frame spezzati, `ChatApi`, tema salvato e applicato                                        |
| Frontend: chat | `features/chat/*.spec.ts`                            | `ChatStore` (eventi, errori, ripristino, nuova chat), risposte rapide                                     |
| Frontend: UI   | `shared/ui/**/*.spec.ts`, `app.spec.ts`              | Composer (Invio, Maiusc+Invio, `aria-disabled`), card (niente `img` senza URL, link), shell e menu tema   |

## Deploy

Stato: **Fatto (M10)**, procedura in [docs/setup.md](docs/setup.md#deploy). L'applicazione è su <https://planty-chef.netlify.app>, l'API su <https://planty-chef-api.onrender.com>. Tre servizi: Turso per il database (copia del dataset locale, decisione 20), Render per il backend ([render.yaml](render.yaml): build con `tsc`, avvio con `node dist/server.js`, health check su `/api/health`, segreti inseriti nella dashboard), Netlify per il frontend ([netlify.toml](netlify.toml): build Angular con base `frontend`, redirect della SPA). Il frontend conosce l'origine del backend da `environments/environment.ts`; il backend accetta solo l'origine Netlify tramite `CORS_ORIGINS`.

## Design pattern usati

| Pattern              | Dove                                                  | Perché                                              |
| -------------------- | ----------------------------------------------------- | --------------------------------------------------- |
| Architettura a layer | backend                                               | Separare HTTP, dominio e persistenza                |
| Ports & Adapters     | `LlmClient` con adapter OpenAI e fake nei test        | Testare l'agent loop senza chiamate reali           |
| Repository           | `RecipeRepository`, `ConversationRepository`          | Isolare l'SQL dal dominio                           |
| Strategy             | `ToolRegistry`, implementazioni di ricerca vettoriale | Aggiungere tool senza toccare il loop               |
| Factory              | `createApp`, `createDbClient`                         | Costruire l'app con dipendenze iniettabili nei test |
| Facade               | `ChatStore`                                           | Un'unica superficie di stato per la UI              |
| Observer             | eventi SSE, signals                                   | Propagare aggiornamenti incrementali                |
