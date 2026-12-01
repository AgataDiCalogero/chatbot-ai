# Planty Chef

Assistente AI che consiglia ricette plant-based, realizzato per **POF (Planty of Food)**, e-commerce di alimentazione vegetale e sostenibile.

Progetto finale del corso **"Agenti AI per Sviluppo"** (start2impact).

## Cosa fa

1. L'utente chatta in italiano ("vorrei qualcosa di veloce per stasera").
2. L'assistente fa domande di chiarimento finché la richiesta non è abbastanza precisa.
3. Solo a quel punto chiama il **tool di ricerca** sulla RAG: filtro sui metadati (dieta, intolleranze, tempo) più ricerca semantica per similarità coseno.
4. Risponde in italiano e mostra le **schede delle ricette prese dal database**, non generate dal modello.
5. La conversazione viene salvata, quindi sopravvive al reload della pagina.

Il punto chiave è che **la RAG è un tool dell'LLM**, non una chiamata fatta a ogni messaggio: è il modello a decidere quando ha raccolto abbastanza informazioni per cercare.

## Stack

| Parte              | Tecnologia                                           |
| ------------------ | ---------------------------------------------------- |
| Frontend           | Angular 21 (standalone, zoneless, signals, SCSS)     |
| Backend            | Node.js + Express 5 + TypeScript                     |
| LLM                | OpenAI Responses API (function calling)              |
| Embedding          | OpenAI `text-embedding-3-small` (1536 dimensioni)    |
| Database           | libSQL: file locale in sviluppo, Turso in produzione |
| Ricerca vettoriale | Nativa libSQL (`F32_BLOB`, `vector_distance_cos`)    |
| Dati ricette       | [Spoonacular API](https://spoonacular.com/food-api)  |
| Test               | Vitest (backend e frontend)                          |

## Stato

Tutte le milestone sono completate, da **M0 (scaffolding)** a **M11 (documentazione e presentazione)**: ingestion delle ricette da Spoonacular, ricerca ibrida esposta come tool dell'LLM, agent loop in streaming con memoria conversazionale, sicurezza HTTP, frontend con tre temi, accessibilità (Lighthouse 100, tastiera, 320 px, zoom 200%), test unitari sul nucleo (71 backend, 37 frontend) e deploy.
Dettaglio e definizione di "fatto" per ogni milestone: [docs/roadmap.md](docs/roadmap.md).

## Demo

- Applicazione: <https://planty-chef.netlify.app>
- Stato dell'API: <https://planty-chef-api.onrender.com/api/health>

Il backend gira sul piano gratuito di Render e si spegne dopo 15 minuti senza traffico: la prima richiesta può aspettare circa un minuto.

## Documentazione

| File                                           | Contenuto                                                                    |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| [docs/setup.md](docs/setup.md)                 | Prerequisiti, chiavi API, variabili d'ambiente, avvio locale, problemi noti  |
| [docs/roadmap.md](docs/roadmap.md)             | Milestone, stato, e cosa deve fare a mano chi sviluppa                       |
| [ARCHITECTURE.md](ARCHITECTURE.md)             | Layer, flusso di una richiesta, modello dati, design pattern                 |
| [docs/api.md](docs/api.md)                     | Endpoint HTTP, eventi dello stream SSE, codici di errore                     |
| [docs/design-system.md](docs/design-system.md) | Palette con contrasti verificati, tipografia, token, regole di accessibilità |
| [docs/decisions.md](docs/decisions.md)         | Decisioni tecniche con motivazione e alternative scartate                    |
| [CLAUDE.md](CLAUDE.md)                         | Regole di progetto per l'assistente AI che lavora sul codice                 |

## Avvio rapido

Servono Node 22.13+ oppure 24 (LTS) e npm ≥ 11.19.1. Con npm 11.2 i workspace non si installano e con Node 26 i test del frontend falliscono: entrambi i casi sono in [docs/setup.md](docs/setup.md).

```bash
npm install
cp backend/.env.example backend/.env   # poi compila le chiavi
npm run dev                            # API su :3000, UI su :4200
```

Il backend risponde su <http://localhost:3000/api/health>. Senza le chiavi in `backend/.env` non parte: è voluto, vedi [docs/setup.md](docs/setup.md).

## Script principali (dalla root)

| Comando               | Effetto                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Avvia backend e frontend insieme                                                                                                        |
| `npm run build`       | Compila entrambi i workspace                                                                                                            |
| `npm test`            | Esegue i test di tutti i workspace                                                                                                      |
| `npm run typecheck`   | Controllo dei tipi senza emettere file                                                                                                  |
| `npm run lint`        | ESLint su tutto il monorepo                                                                                                             |
| `npm run format`      | Formatta con Prettier                                                                                                                   |
| `npm run ingest`      | Popola il database delle ricette da Spoonacular (`-- --limit 20` per una prova); rilanciabile, salta le ricette già presenti            |
| `npm run eval:prompt` | Batteria di conversazioni che verifica il system prompt contro un backend in esecuzione (`-- --api <url>`); dieci chiamate vere all'LLM |

## Struttura

```
planty-chef/
├── backend/            API Express: agent, RAG, memoria, ingestion
├── frontend/           UI Angular in stile chat
├── packages/contracts/ Tipi condivisi backend/frontend (solo dichiarazioni)
└── docs/               Documentazione di progetto
```

## Crediti

Dati delle ricette forniti da [Spoonacular](https://spoonacular.com/food-api). Progetto didattico, non affiliato a POF.
