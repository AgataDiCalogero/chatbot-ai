# Decisioni tecniche

Ogni voce dice cosa è stato deciso, perché, cosa è stato scartato e cosa comporta. Serve a non rimettere in discussione le stesse scelte e a motivarle nella presentazione finale.

## 1. La RAG è un tool dell'LLM, non una chiamata fissa

**Decisione**: il modello riceve `searchRecipes` e `getRecipeDetails` come function call e decide da solo quando usarle.
**Perché**: è il requisito centrale del corso. Chiamare la RAG a ogni messaggio sprecherebbe risorse e cercherebbe su richieste incomplete ("vorrei una ricetta").
**Scartato**: retrieval a ogni turno; classificatore di intenti scritto a mano.
**Conseguenze**: serve un loop agente con guardia sulle iterazioni; la qualità dipende molto dal system prompt.

## 2. OpenAI come unico provider

**Decisione**: Responses API per la chat con function calling, `text-embedding-3-small` per gli embedding.
**Perché**: una sola chiave e un solo SDK coprono chat ed embedding.
**Scartato**: Anthropic, che non ha un'API di embedding e avrebbe richiesto un secondo provider (Voyage o simili); embedding locali con transformers.js, che appesantiscono il cold start su Render.
**Conseguenze**: il nome del modello chat sta in `OPENAI_CHAT_MODEL`, non nel codice, così si aggiorna senza toccare il sorgente.

## 3. libSQL e Turso al posto di SQLite semplice

**Decisione**: `@libsql/client`, file locale in sviluppo e database Turso in produzione.
**Perché**: il disco di Render sul piano gratuito è effimero e si azzera a ogni sleep o redeploy, il che cancellerebbe proprio la persistenza richiesta dal progetto. libSQL è compatibile con SQLite e in più ha tipi e funzioni vettoriali native.
**Scartato**: `better-sqlite3` con file locale (memoria persa in produzione); Postgres gestito (abbandonava SQLite e aggiungeva un servizio in più); file JSON (poco robusti).
**Conseguenze**: le API del client sono asincrone; la validazione dell'env rifiuta un `file:` in produzione, per evitare di scoprire il problema dopo il deploy.

## 4. Ricerca ibrida in una sola query SQL

**Decisione**: filtri rigidi sui metadati e ordinamento per `vector_distance_cos` nella stessa query.
**Perché**: la similarità semantica da sola non garantisce i vincoli: "senza glutine" può restituire ricette con glutine, il che in un dominio alimentare è un problema di sicurezza, non solo di qualità.
**Scartato**: filtrare in JavaScript dopo il retrieval (scarta risultati già scelti e ne restituisce meno del dovuto).
**Verificato in M1**: `F32_BLOB`, `vector32()` e `vector_distance_cos()` funzionano anche sul database locale (test `src/infrastructure/db/vector-search.spec.ts`), quindi il ripiego con il coseno calcolato in JavaScript non serve.

## 5. Le card non vengono dal testo dell'LLM

**Decisione**: lo stream manda un evento `recipes` con i dati presi dal database; l'LLM produce solo il testo di accompagnamento.
**Perché**: rende strutturalmente impossibile che titoli, link o tempi di preparazione siano inventati.
**Conseguenze**: il system prompt dice al modello di non ripetere link e ingredienti per esteso, perché li mostra già la UI.

## 6. Niente Markdown nella risposta

**Decisione**: il testo dell'LLM viene mostrato come testo semplice (`white-space: pre-line`), senza librerie Markdown e senza `innerHTML`.
**Perché**: azzera la superficie di XSS, evita una dipendenza e un sanitizzatore, e non complica lo streaming carattere per carattere.
**Conseguenze**: la struttura sta nelle card, non nella formattazione del testo.

## 7. Streaming SSE su POST

**Decisione**: la risposta di `POST /api/conversations/:id/messages` è `text/event-stream`; il frontend la legge con `HttpClient` (backend fetch, eventi di progress).
**Perché**: `EventSource` supporta solo GET, e un messaggio lungo non sta bene in query string. Con `HttpClient` restano interceptor e testabilità.
**Conseguenze**: serve un parser incrementale dei frame (funzione pura, testabile); gli annunci per gli screen reader vanno fatti a fine messaggio, non a ogni frammento.

## 8. La memoria sta nel nostro database

**Decisione**: richieste con `store: false`; il contesto viene ricostruito a ogni turno dalla tabella `messages`, salvando anche chiamate e risultati dei tool.
**Perché**: il requisito è la persistenza conversazionale; delegarla al provider la renderebbe invisibile e legata al suo ciclo di vita.
**Conseguenze**: all'LLM va una finestra degli ultimi messaggi, non tutta la storia, per tenere sotto controllo i token.

## 9. Monorepo con npm workspaces, senza Nx

**Decisione**: tre workspace (`backend`, `frontend`, `packages/contracts`) con npm.
**Perché**: un progetto da poche ore non ripaga la configurazione di Nx; npm workspaces bastano per un lockfile unico e una sola versione di TypeScript e Vitest.
**Conseguenze**: niente cache dei task, che a questa scala non serve.

## 10. Il contratto condiviso è fatto di soli file `.d.ts`

**Decisione**: `packages/contracts` contiene solo dichiarazioni di tipo, importate con `import type`.
**Perché**: un'unica fonte di verità per gli eventi SSE e i DTO, senza aggiungere codice a runtime e senza uno step di build in più.
**Scartato**: duplicare i tipi nei due workspace (divergono); pacchetto TypeScript compilato (richiede build ordinata anche su Netlify e Render).
**Conseguenze**: nel pacchetto non può esserci codice eseguibile; le costanti a runtime vivono nel workspace che le usa.

## 11. Una sola conversazione attiva

**Decisione**: nessuna sidebar con lo storico; una chat attiva, ripristinata al reload, più un pulsante "Nuova chat".
**Perché**: soddisfa il requisito di memoria e libera circa due ore, spese invece su streaming e accessibilità.
**Conseguenze**: l'id conversazione sta nel `localStorage`; se il backend non lo riconosce più, la UI riparte in silenzio da una chat nuova.

## 12. Due tool invece di uno

**Decisione**: `searchRecipes` restituisce schede compatte, `getRecipeDetails` restituisce ingredienti e procedimento su richiesta.
**Perché**: tiene leggero il contesto (non si spediscono tutte le istruzioni di tre ricette ogni volta) e mostra un agent loop con più strumenti.
**Conseguenze**: nel dialogo compare un secondo giro di tool call quando l'utente chiede il dettaglio, che è anche un buon esempio da mostrare nella presentazione.

## 13. Migrazioni come moduli TypeScript

**Decisione**: lo schema sta in `backend/src/infrastructure/db/migrations.ts` come stringhe SQL, non in file `.sql` separati.
**Perché**: `tsc` compila i `.ts` ma non copia gli asset in `dist`, quindi dei file `.sql` andrebbero copiati con uno step di build in più, che su Render è una cosa in più che può rompersi. Così il numero di dimensioni dell'embedding arriva dalle costanti e non viene duplicato.
**Conseguenze**: si perde l'evidenziazione della sintassi SQL. Le migrazioni vengono applicate a ogni avvio e registrate in `schema_migrations`, quindi rilanciarle non cambia nulla.

## 14. Ingestion con `diet=vegetarian` e scarto delle ricette senza procedimento

**Decisione**: una sola query Spoonacular con `diet=vegetarian`, che comprende le ricette vegane; i flag `vegan` e `vegetarian` si leggono dalla ricetta. Le ricette che arrivano senza passi di procedimento vengono scartate dal mapper.
**Perché**: due query (vegan e vegetarian) duplicherebbero risultati e punti di quota; la sintassi OR del parametro `diet` non era verificabile. Nella prova con 20 ricette, 6 sono arrivate senza `analyzedInstructions` nonostante `instructionsRequired=true`: senza procedimento la card e il tool `getRecipeDetails` non avrebbero nulla da mostrare.
**Conseguenze**: il dataset è un po' più piccolo del limite richiesto. Il conteggio `skipped` somma ricette già presenti e ricette scartate.

## 15. Soglia di pertinenza a 0,6 di distanza coseno

**Decisione**: `RAG.SIMILARITY_MAX_DISTANCE` resta 0,6, confermata dai dati invece che stimata.
**Perché**: su 83 ricette e 5 query di prova (embedding `text-embedding-3-small`), le ricette davvero pertinenti stanno tra 0,32 e 0,47, quelle plausibili tra 0,50 e 0,57, mentre una richiesta fuori tema ("how to repair a bicycle tyre") non scende sotto 0,86 e uno smoothie proposto per "quick vegan soup" sta a 0,646. Lo 0,6 separa i due gruppi con margine da entrambi i lati.
**Conseguenze**: con un dataset piccolo alcune query sensate possono tornare vuote; il tool lo dice al modello, che propone di allentare un vincolo. La soglia va ricontrollata se cambia il modello di embedding.

## 16. Ragionamento basso e risposta incompleta trattata come errore

**Decisione**: le chiamate chat usano `reasoning.effort: 'low'`, `max_output_tokens` a 2000 e l'evento `response.incomplete` diventa un `AppError`; l'agent rifiuta e non salva una risposta senza testo.
**Perché**: nella prova dal vivo di M4 un turno di dettaglio ricetta è arrivato con testo vuoto ed è finito in memoria così. Con gpt-5-mini i token di ragionamento contano nel limite di output, e l'adapter ignorava l'evento `incomplete`. Dopo la modifica lo stesso turno risponde per intero; la causa resta un'ipotesi coerente, non osservata nei log.
**Conseguenze**: una risposta tagliata produce un evento `error` in chat invece di un messaggio vuoto. Se serve più ragionamento (richieste più complesse) si alza lo sforzo, non il limite.

## 17. Direzione visiva "botanico premium" con tre temi

**Decisione**: si abbandona la direzione "terroso e caldo" iniziale (Fraunces e Nunito Sans, carta piatta) per una direzione con curve morbide, vetro smerigliato, forme sfocate di sfondo e tipografia editoriale (Cormorant Garamond, Manrope, Space Mono), con tre temi: chiaro, scuro e terra. Il tema si sceglie da un menu a tendina accessibile invece che da un gruppo di pulsanti.
**Perché**: la prima shell era corretta ma anonima. Su tre mockup confrontati, sono piaciuti le curve del secondo e i colori del terzo; con quattro opzioni il gruppo di pulsanti era disordinato.
**Conseguenze**: tutti i contrasti sono stati rimisurati sui tre temi (tabella in design-system.md): il testo sta sopra 4.5 e bordi e focus sopra 3 in ogni tema. Il vetro semitrasparente obbliga a misurare il contrasto sullo sfondo sottostante. Le animazioni di sfondo si fermano con `prefers-reduced-motion`.

## 18. Assistente proattivo: una domanda al massimo, poi si cerca

**Decisione**: il system prompt impone al massimo una domanda di chiarimento, solo se manca il tipo di piatto; per il resto cerca subito con i vincoli dichiarati e, se la ricerca è vuota, allenta da solo un vincolo (tempo, poi piatto, poi dieta) dicendolo all'utente. In UI compaiono risposte rapide cliccabili.
**Perché**: nella prova del 9 ottobre 2026 l'assistente ha fatto cinque domande di fila prima di cercare, e su un dataset di 83 ricette combinazioni strette come "dolce vegano senza glutine in 30 minuti" sono vuote. Proporre prima e affinare dopo è più utile e più vicino a come si usa una chat.
**Conseguenze**: il criterio di M4 ("richiesta vaga senza tool_start") resta valido solo quando manca il tipo di piatto. Il loop dell'agent (massimo 4 iterazioni) copre una ricerca più un paio di rilanci. Il dataset va portato a 250 ricette prima del deploy.

## 19. Risultati "deboli" dichiarati, nessuna domanda di filtro, risposte rapide nella bolla

**Decisione**: il tool `searchRecipes` passa al modello anche un giudizio sulla distanza di ogni risultato (`fit: match` sotto `RAG.WEAK_MATCH_DISTANCE`, 0,45, altrimenti `alternative`) e il prompt gli chiede di confrontare i titoli con la richiesta e dire in una frase quando il piatto chiesto non c'è. Dopo i risultati niente domanda di restringimento: l'utente ha le card davanti. Le card di un turno sono quelle dell'ultimo tool, non la somma delle ricerche. Le risposte rapide stanno dentro la bolla dell'assistente (titoli delle ricette che chiedono i dettagli, in contorno, allineati al testo) con "Cerca qualcos'altro" come azione ghost a destra; a chat vuota stanno sotto la mascotte.
**Perché**: nella prova del 9 ottobre 2026 "burger di ceci senza glutine" restituiva tre hummus presentati come "burger-style" e l'assistente chiedeva "vuoi solo le vegane?" fra tre ricette già visibili. Le distanze misurate su 232 ricette e 9 query stanno fra 0,37 e 0,50 per i match buoni e fra 0,50 e 0,52 per gli hummus: la soglia da sola non separa, serve che il modello guardi i titoli. Le card accumulate su due ricerche producevano id doppi in UI e un testo che descriveva ricette diverse da quelle mostrate.
**Conseguenze**: `RecipeSearchService.search` restituisce card con distanza; gli id, i nomi dei tool e i campi grezzi del tool non vanno mai mostrati all'utente (è nel prompt). Le etichette si chiamano `match` e `alternative` e non `strong`/`weak` perché il modello tende a ripeterle: "alternativa" in italiano è una parola naturale, "risultato weak" no (visto nella batteria del 9 ottobre). Le intolleranze non si allentano mai (vincolo di salute): si allentano tempo, tipo di piatto e dieta, in quest'ordine. Se nessun risultato è un match il modello rifà una ricerca con una query più semplice prima di rispondere. Il modello non ricopia ingredienti e passi nel testo: li mostra la card, che con il dettaglio passa a due colonne; li scrive solo se l'utente lo chiede esplicitamente. Il prompt è organizzato a sezioni (`<role>`, `<output_format>`, `<flow>`, `<honesty>`, `<presenting_results>`, `<recipe_details>`) come raccomanda la guida di prompting per i modelli gpt-5, e viene verificato con una batteria di conversazioni contro il backend locale (id citati, etichette interne, Markdown, inglese fuori dai titoli, domande di restringimento, liste ricopiate). I controlli automatizzabili (id, nomi interni, Markdown, righe numerate, uso e numero dei tool) stanno in `backend/src/scripts/prompt-eval.ts` e si lanciano con `npm run eval:prompt`; gli altri restano una lettura a mano delle risposte.

## 20. Il database di produzione è una copia di quello locale

**Decisione**: Turso parte da `backend/data/planty-chef.db` (`turso db create --from-file`), non da una nuova ingestion in produzione. L'endpoint admin e lo script restano come strada di ripopolamento.
**Perché**: il dataset locale (232 ricette, frasi caratteristiche ed embedding) è stato verificato nelle prove di M8 e M9; rifare l'ingestion costerebbe almeno due giorni di quota Spoonacular (150 punti al giorno), chiamate OpenAI e darebbe un dataset diverso da quello su cui sono stati tarati soglia e prompt.
**Conseguenze**: il file locale non si rigenera più; se in futuro cambia il modello di embedding si ricrea il database da zero e si ricopia. Le migrazioni restano idempotenti, quindi il backend può partire su un database già popolato.
