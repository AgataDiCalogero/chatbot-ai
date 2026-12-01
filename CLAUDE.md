# Istruzioni di progetto per l'assistente AI

Regole per chi lavora su questo repo con Claude Code. Le decisioni già prese non si rimettono in discussione senza motivo: stanno in [docs/decisions.md](docs/decisions.md).

## Contesto

Planty Chef: chatbot Angular + Node che consiglia ricette plant-based con una RAG esposta come **tool** dell'LLM. Progetto didattico (corso start2impact), budget circa 13 ore, valutato su qualità del codice, separazione dei layer, sicurezza e accessibilità. **Non** è un'applicazione enterprise: niente astrazioni premature, niente feature non richieste.

Stato corrente e definizione di "fatto" per milestone: [docs/roadmap.md](docs/roadmap.md). È la prima cosa da leggere a inizio sessione.

## Regola anti-allucinazione

1. Prima di citare un file, una funzione o uno script, **verifica che esista** (`Read`, `Glob`, `Grep`). Gran parte dell'architettura descritta nei documenti è ancora pianificata.
2. Nei documenti, ciò che non esiste va marcato `Pianificato (Mx)`. Mai descrivere codice non scritto al presente indicativo.
3. Se una cosa non è verificabile (nessuna chiave API, nessun browser, backend non raggiungibile), **dillo nella risposta** invece di assumere che funzioni.
4. Per librerie e API esterne (OpenAI, libSQL, Angular) si consulta la documentazione aggiornata con Context7, non la memoria.

## Comandi

Dalla root del repo:

| Comando                        | Quando                                |
| ------------------------------ | ------------------------------------- |
| `npm run dev`                  | Sviluppo: backend e frontend insieme  |
| `npm test`                     | Prima di proporre un commit           |
| `npm run lint`                 | Prima di proporre un commit           |
| `npm run typecheck`            | Dopo modifiche ai tipi o ai contratti |
| `npm run format`               | Dopo aver scritto nuovi file          |
| `npm run ingest -- --limit 20` | Popolare il database ricette (da M2)  |

## Regole di codice non negoziabili

1. **Dimensioni**: massimo 200 righe per file, 30 per funzione, complessità 10. Sono regole ESLint: se scattano, si divide, non si disabilita la regola.
2. **Direzione delle dipendenze**: `routes → controller → service → repository/infrastructure`. Mai all'indietro. I controller non contengono logica, i repository contengono solo SQL con parametri bindati.
3. **`process.env` si legge solo in `backend/src/config/env.ts`.** Limiti e soglie stanno in `backend/src/config/constants.ts`: niente numeri magici sparsi.
4. **Niente `any`**: ai confini (env, body HTTP, argomenti dei tool, risposte Spoonacular) si valida con zod. Gli argomenti che arrivano dall'LLM sono input non fidato.
5. **Errori**: si lancia `AppError(code)` e risponde un solo error handler. Mai stack trace verso il client.
6. **Niente Markdown e niente `innerHTML`** per l'output dell'LLM: si rende come testo. Le informazioni strutturate (ricette) passano per le card, che leggono dati del database.
7. **Angular**: componenti standalone con `OnPush`; `input.required` e `output()`; stato derivato con `computed`; `effect` solo per effetti esterni; control flow nativo (`@if`, `@for`). Solo il componente smart inietta lo store, i componenti dumb no.
8. **Stringhe UI**: tutte in `frontend/src/app/core/i18n/ui-text.ts`. Colori e misure: solo nei token SCSS, mai valori esadecimali nei componenti.
9. **Accessibilità**: ogni componente nuovo passa per le regole di [docs/design-system.md](docs/design-system.md) (semantica, focus, contrasto, live region). Il lint dei template ha già le regole di accessibilità attive.

## Workflow

- Si lavora **una milestone alla volta**, nell'ordine di [docs/roadmap.md](docs/roadmap.md).
- A fine milestone: `npm test`, `npm run lint`, aggiornamento dei documenti, poi **proposta di commit** con messaggio in inglese (Conventional Commits) e lista dei file.
- **I commit li fa l'utente.** Non eseguire `git add`, `git commit`, `git push`. Niente comandi distruttivi (`reset --hard`, `push --force`) senza richiesta esplicita.
- Per lavori di UI non basta che la build passi: serve uno smoke test nel browser (MCP chrome-devtools), oppure va detto chiaramente che non è stato fatto.

## Manutenzione dei documenti

A fine milestone, aggiorna ciò che è cambiato:

| Documento               | Quando aggiornarlo                                        |
| ----------------------- | --------------------------------------------------------- |
| `docs/roadmap.md`       | Sempre: stato della milestone e prossimo passo            |
| `README.md`             | Stato, script nuovi, link al deploy                       |
| `ARCHITECTURE.md`       | Nuovi moduli, cambi di flusso o di modello dati           |
| `docs/api.md`           | Nuovi endpoint, eventi SSE o codici di errore             |
| `docs/design-system.md` | Nuovi token o componenti UI                               |
| `docs/decisions.md`     | Ogni volta che si sceglie tra due strade o si cambia idea |

## Trappole di questo ambiente (verificate sul campo)

- **npm 11.2 fallisce** con `Cannot read properties of null (reading 'edgesOut')` quando aggiunge pacchetti ai workspace. Serve npm ≥ 11.19.1 (fissato in `packageManager`).
- **Windows**: il primo `npm test` può andare in timeout sul frontend perché jsdom ci mette circa 20 secondi ad avviarsi a freddo. Dalla seconda esecuzione scende sotto il secondo. Non è un test rotto.
- **Import con estensione `.ts`**: il backend usa `rewriteRelativeImportExtensions`, quindi si importa `./env.schema.ts` e `tsc` riscrive in `.js` nell'output. Non "correggere" togliendo l'estensione.
- **`packages/contracts` contiene solo file `.d.ts`**: è un pacchetto di soli tipi, importato con `import type`. Non metterci codice eseguibile, altrimenti il build si rompe (non viene compilato da nessuno).
- **`.gitignore`**: i pattern con uno slash interno valgono solo dalla root (`.angular/cache/` non copriva `frontend/.angular/`). Usare forme senza slash interno.
- **Migrazioni**: stanno in `src/infrastructure/db/migrations.ts` come stringhe SQL, non in file `.sql` (vedi decisione 13). Si aggiunge una voce all'array `MIGRATIONS`, non si modifica una migrazione già applicata.
- **Ricerca vettoriale**: verificata funzionante sul database locale in M1 (`vector-search.spec.ts`). Non serve calcolare il coseno in JavaScript.
- **Spoonacular**: `instructionsRequired=true` non garantisce `analyzedInstructions` nella risposta di `complexSearch` (6 su 20 nella prova di M2): il mapper scarta quelle ricette, non è un bug dell'ingestion. Piano gratuito: 150 punti al giorno, un 402 significa quota finita.
- **Dev server**: il backend legge `.env` con `--env-file-if-exists`, quindi parte anche senza file, ma poi la validazione zod blocca l'avvio se mancano le chiavi obbligatorie. È voluto (fail-fast).
