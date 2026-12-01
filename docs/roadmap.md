# Roadmap

Stato aggiornato al **1 dicembre 2026**. Si procede una milestone alla volta: si chiude solo quando il criterio di "fatto" è verificato davvero, non quando la build passa.

| #   | Milestone                                                                                             | Stato     | Criterio di "fatto"                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------- |
| M0  | Scaffolding: workspaces, TypeScript, ESLint e Prettier, contracts, configurazione con zod             | **Fatta** | `npm run lint`, `npm test`, `npm run typecheck` e `npm run build` verdi                                             |
| M1  | Client libSQL, migrazioni, `GET /api/health`, verifica della ricerca vettoriale sul file locale       | **Fatta** | `/api/health` risponde `{status:"ok",db:"up"}` e `vector_distance_cos` funziona in locale                           |
| M2  | Ingestion: client Spoonacular, mapper, frasi caratteristiche, embedding, script CLI ed endpoint admin | **Fatta** | `npm run ingest -- --limit 20` popola il database e lo script è rilanciabile senza duplicati                        |
| M3  | RAG: query ibrida, servizio di ricerca, tool `searchRecipes`, taratura della soglia                   | **Fatta** | Cinque query di prova restituiscono ricette pertinenti e rispettano i filtri rigidi                                 |
| M4  | Agent loop, adapter OpenAI in streaming, eventi SSE, memoria conversazionale                          | **Fatta** | Con `curl -N`: richiesta vaga senza `tool_start`, richiesta completa con `tool_start → recipes → text_delta → done` |
| M5  | Sicurezza: helmet, CORS, rate limit, gestione centralizzata degli errori                              | **Fatta** | Test con supertest su 400, 404 e 429                                                                                |
| M6  | Frontend: token, temi chiaro e scuro, font, reset, shell, servizio tema                               | **Fatta** | Entrambi i temi corretti e contrasti verificati                                                                     |
| M7  | Chat: `ChatApi`, parser SSE, `ChatStore`, componenti di presentazione                                 | **Fatta** | Conversazione completa funzionante in locale                                                                        |
| M8  | Accessibilità, responsive, smoke test nel browser                                                     | **Fatta** | Lighthouse accessibilità a 100, console pulita, navigazione da tastiera                                             |
| M9  | Test unitari sul nucleo                                                                               | **Fatta** | `npm test` verde con i casi elencati in [ARCHITECTURE.md](../ARCHITECTURE.md)                                       |
| M10 | Deploy: Turso, Render, Netlify, ingestion in produzione                                               | **Fatta** | URL pubblico funzionante e conversazione che sopravvive a un redeploy                                               |
| M11 | Documentazione finale e presentazione PDF                                                             | **Fatta** | README e ARCHITECTURE allineati al codice; PDF con link al repository                                               |

Se il tempo stringe, si taglia in quest'ordine: prima il dettaglio ricetta dentro la card (resta nel testo), poi l'endpoint admin di ingestion (resta lo script CLI).

## Cosa deve fare a mano chi sviluppa

Queste cose non le può fare l'assistente: richiedono account personali, carte di credito o l'interfaccia web di un servizio.

### Subito (blocca M2)

Fatti: commit di M0 e repository GitHub <https://github.com/AgataDiCalogero/chatbot-ai> collegato; `backend/.env` compilato con le chiavi Spoonacular e OpenAI e un `ADMIN_TOKEN` (9 ottobre 2026). I punti che seguono restano come guida per chi clona il repo.

1. **Creare `backend/.env`** partendo da `backend/.env.example` (`cp backend/.env.example backend/.env`).
2. **Chiave Spoonacular**: registrarsi su <https://spoonacular.com/food-api>, copiare la chiave (piano gratuito) in `backend/.env`.
3. **Chiave OpenAI**: creare la chiave su <https://platform.openai.com/api-keys>, verificare che il progetto abbia credito (pochi dollari bastano) e scegliere il modello chat di fascia "mini" da <https://platform.openai.com/docs/models> (`gpt-5-mini` supporta function calling e streaming). Entrambi vanno in `backend/.env`.

### Prima di M10 (deploy)

Fatti il 1 dicembre 2026: database su Turso, backend su Render e frontend su Netlify (<https://planty-chef.netlify.app>). I punti che seguono restano come guida per chi clona il repo.

Procedura completa, nell'ordine giusto, in [setup.md](setup.md#deploy). In sintesi:

4. **Account Turso** (<https://turso.tech>) e CLI: `turso db create planty-chef --from-file backend/data/planty-chef.db`, poi URL e token del database.
5. **Account Render**: nuovo Blueprint dal repository, inserire i valori chiesti (`DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `OPENAI_API_KEY`, `CORS_ORIGINS`), controllare `/api/health`.
6. **Account Netlify**: importare il repository, copiare l'URL del sito in `CORS_ORIGINS` su Render.
7. **Verifica**: conversazione con ricette, redeploy manuale su Render, la conversazione è ancora lì.

### Alla fine (M11)

8. **Presentazione PDF** con la motivazione delle scelte e il link al repository. Il materiale è già in [decisions.md](decisions.md) e [ARCHITECTURE.md](../ARCHITECTURE.md); il file va chiamato "Progetto Agenti AI per Sviluppo di Nome Cognome".
