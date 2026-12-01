# Setup e avvio locale

## Prerequisiti

| Strumento | Versione               | Note                                                       |
| --------- | ---------------------- | ---------------------------------------------------------- |
| Node.js   | 22.13+ oppure 24 (LTS) | Testato su 22.14 e 24.22; con Node 26 vedi "Problemi noti" |
| npm       | ≥ 11.19.1              | npm 11.2 ha un bug sui workspace, vedi "Problemi noti"     |
| Git       | qualsiasi recente      | —                                                          |

## Installazione

```bash
npm install          # dalla root: installa tutti i workspace in un solo node_modules
cp backend/.env.example backend/.env
```

Poi compila `backend/.env` con le chiavi (tabella sotto). Il file è escluso da git: i segreti non vanno mai committati.

## Variabili d'ambiente

Sono validate all'avvio da `backend/src/config/env.schema.ts`. Se qualcosa manca o è malformato, il server **non parte** e stampa quale variabile è sbagliata, senza mai mostrarne il valore.

| Variabile                | Obbligatoria         | Default                      | Dove si ottiene / a cosa serve                                                                                    |
| ------------------------ | -------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`               | no                   | `development`                | `development`, `test` o `production`                                                                              |
| `PORT`                   | no                   | `3000`                       | Porta del backend                                                                                                 |
| `LOG_LEVEL`              | no                   | `info`                       | Livelli pino: da `fatal` a `trace`, oppure `silent`                                                               |
| `DATABASE_URL`           | no                   | `file:./data/planty-chef.db` | File locale in sviluppo; in produzione un URL `libsql://` di Turso (in produzione il file locale viene rifiutato) |
| `DATABASE_AUTH_TOKEN`    | solo con Turso       | —                            | Token del database Turso                                                                                          |
| `OPENAI_API_KEY`         | **sì**               | —                            | <https://platform.openai.com/api-keys> (serve credito sul progetto)                                               |
| `OPENAI_CHAT_MODEL`      | **sì**               | —                            | Nome del modello chat attuale di fascia "mini": verificalo su <https://platform.openai.com/docs/models>           |
| `OPENAI_EMBEDDING_MODEL` | no                   | `text-embedding-3-small`     | Cambiandolo va rigenerato tutto il database vettoriale                                                            |
| `SPOONACULAR_API_KEY`    | solo per l'ingestion | —                            | <https://spoonacular.com/food-api> (piano gratuito)                                                               |
| `ADMIN_TOKEN`            | no                   | —                            | Almeno 32 caratteri; protegge l'endpoint di ingestion. Se assente, l'endpoint resta disabilitato                  |
| `CORS_ORIGINS`           | no                   | `http://localhost:4200`      | Origini ammesse, separate da virgola                                                                              |

Per generare un `ADMIN_TOKEN`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Comandi

Tutti dalla root del repo.

| Comando                               | Effetto                                        |
| ------------------------------------- | ---------------------------------------------- |
| `npm run dev`                         | Backend (`:3000`) e frontend (`:4200`) insieme |
| `npm run dev:api` / `npm run dev:web` | Uno solo dei due                               |
| `npm run build`                       | Build di produzione di entrambi                |
| `npm test`                            | Test di tutti i workspace                      |
| `npm run typecheck`                   | Solo controllo dei tipi                        |
| `npm run lint`                        | ESLint su tutto il monorepo                    |
| `npm run format`                      | Prettier in scrittura                          |
| `npm run ingest -- --limit 20`        | Popola il database ricette (disponibile da M2) |

## Problemi noti

**npm 11.2: `Cannot read properties of null (reading 'edgesOut')`**
Bug della risoluzione delle peer dependency nei workspace. Aggiorna npm:

```bash
npm i -g npm@11.19.1
```

**Il primo `npm test` va in timeout sul frontend**
Su Windows, al primo avvio a freddo jsdom impiega circa 20 secondi e il worker di Vitest può superare il timeout. Rilancia: dalla seconda esecuzione l'ambiente si avvia in meno di un secondo.

**Con Node 26 falliscono i test del frontend (`Cannot read properties of undefined (reading 'clear')`)**
Node 26 espone un `localStorage` globale che, senza l'opzione `--localstorage-file`, vale `undefined` e prende il posto di quello di jsdom nei test di `ChatStore`. Il codice dell'applicazione non è coinvolto: con Node 22 e 24 la suite è verde (verificato su 24.22 e 26.12). Usa una versione LTS, per esempio `nvm use 24`.

**Il backend non parte e stampa "Configurazione non valida"**
È il comportamento voluto (fail-fast): mancano variabili obbligatorie in `backend/.env`. Il messaggio elenca quali.

## Deploy

Tre servizi gratuiti, collegati al repository GitHub: database su Turso, backend su Render ([render.yaml](../render.yaml)), frontend su Netlify ([netlify.toml](../netlify.toml)). L'ordine conta, perché ogni passo produce un valore che serve al successivo.

### 1. Turso: database e token

Il dataset locale (`backend/data/planty-chef.db`, 232 ricette con embedding) è quello definitivo: si copia su Turso invece di rifare l'ingestion in produzione (decisione 20). Con la [CLI di Turso](https://docs.turso.tech/cli/introduction) installata e autenticata (`turso auth login`):

```bash
turso db create planty-chef --from-file backend/data/planty-chef.db
turso db shell planty-chef "select count(*) from recipes"
turso db show planty-chef --url
turso db tokens create planty-chef
```

Il secondo comando deve rispondere 232. Il terzo dà `DATABASE_URL` (`libsql://planty-chef-<org>.turso.io`), il quarto `DATABASE_AUTH_TOKEN`. Se l'import rifiuta il file, va messo prima in modalità WAL (`sqlite3 backend/data/planty-chef.db "PRAGMA journal_mode='wal'; PRAGMA wal_checkpoint(truncate);"`) e ripetuto.

`--from-file` richiede `sqlite3` installato. Senza, si crea il database vuoto (`turso db create planty-chef`) e si carica un dump SQL di schema e dati con `turso db shell planty-chef < dump.sql`: è la strada usata per il deploy del 1 dicembre 2026.

### 2. Render: backend

Dashboard di Render → New → Blueprint → repository `chatbot-ai`. Render legge `render.yaml` e chiede i valori con `sync: false`: `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `OPENAI_API_KEY`, `SPOONACULAR_API_KEY` (serve solo all'endpoint admin: si può lasciare vuoto) e `CORS_ORIGINS`. Per `CORS_ORIGINS` si mette per ora `https://planty-chef.netlify.app` e si corregge dopo il passo 3 con l'URL vero del sito. `ADMIN_TOKEN` lo genera Render (`generateValue`) e si legge nella pagina Environment del servizio.

Al primo deploy il log deve mostrare `Planty Chef API in ascolto` e `https://planty-chef-api.onrender.com/api/health` deve rispondere `{"status":"ok","db":"up"}`. Le migrazioni girano a ogni avvio, quindi sul database copiato non cambia nulla. Se Render assegna un nome diverso a `planty-chef-api`, l'URL cambia e va aggiornato in `frontend/src/environments/environment.ts`.

Sul piano gratuito l'istanza si spegne dopo 15 minuti senza traffico e la prima richiesta può aspettare circa un minuto: il frontend lo sa e mostra lo stato di caricamento.

### 3. Netlify: frontend

Dashboard di Netlify → Add new site → Import from Git → repository `chatbot-ai`. `netlify.toml` imposta la base (`frontend`), il comando di build, la cartella da pubblicare (`dist/frontend/browser`, relativa alla base), Node 24 e il redirect della SPA: nella UI non serve cambiare niente. La base è `frontend` perché il runtime Angular che Netlify aggiunge da solo confronta la cartella pubblicata con l'`outputPath` di `angular.json` a partire da lì. Dopo il primo deploy si copia l'URL del sito (`https://<nome>.netlify.app`, cambiabile in Site configuration → Site details) in `CORS_ORIGINS` su Render, che riavvia il servizio da solo.

### 4. Verifica di "fatto"

1. Aprire il sito, fare una richiesta con ricette, chiedere i dettagli di una.
2. Su Render: Manual Deploy → Deploy latest commit. Al termine ricaricare il sito: la conversazione deve essere ancora lì (la memoria sta su Turso, non sul disco di Render).
3. In console del browser nessun errore e nessuna richiesta bloccata da CORS.

### Ingestion in produzione (solo se serve ripopolare)

Con `SPOONACULAR_API_KEY` impostata su Render, l'endpoint admin è attivo. Dal PC, con il token letto nella dashboard:

```powershell
curl.exe -X POST https://planty-chef-api.onrender.com/api/admin/ingest -H "Authorization: Bearer <ADMIN_TOKEN>" -H "Content-Type: application/json" -d "{\"limit\":250}"
```

Oppure lo script locale puntato a Turso: `DATABASE_URL` e `DATABASE_AUTH_TOKEN` di Turso nel file `.env`, poi `npm run ingest -- --limit 250`. In entrambi i casi il piano gratuito di Spoonacular (150 punti al giorno) può fermare il lavoro a metà: si rilancia il giorno dopo, le ricette già presenti vengono saltate.
