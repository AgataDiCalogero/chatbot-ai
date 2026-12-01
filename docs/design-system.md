# Design system

Direzione visiva: **botanico premium**, scelta il 9 ottobre 2026 su tre mockup (decisione 17). Curve morbide, superfici in vetro smerigliato, forme sfocate che derivano lentamente sullo sfondo, tipografia editoriale. Tre temi: **Chiaro** (carta), **Scuro** (grafite e arancio) e **Terra** (muschio, corteccia, sabbia, rame). I token sono in `frontend/src/styles/_tokens.scss`; la preferenza di tema (chiaro, scuro, terra, auto) sta in `core/theme/theme.service.ts` e nel menu `pc-theme-menu`, salvata in `localStorage`.

## Palette

Rapporti di contrasto calcolati con la formula WCAG, riportati come `chiaro / scuro / terra`.

| Token                   | Chiaro               | Scuro               | Terra                      | Uso                                                             |
| ----------------------- | -------------------- | ------------------- | -------------------------- | --------------------------------------------------------------- |
| `--color-bg`            | `#F4F1EA`            | `#121211`           | `#1E241C`                  | Sfondo dell'app (con gradiente radiale verso `--color-bg-deep`) |
| `--color-bg-deep`       | `#E8E3D6`            | `#1A1A18`           | `#2A2F22`                  | Fondo del gradiente                                             |
| `--color-surface`       | `#FBF9F4`            | `#1D1D1B`           | `#283026`                  | Tendine e superfici opache                                      |
| `--color-glass`         | bianco 55%           | bianco 6%           | crema 7%                   | Bolle dell'assistente, card, header (con `backdrop-filter`)     |
| `--color-glass-strong`  | bianco 80%           | bianco 10%          | crema 12%                  | Chip e stati hover                                              |
| `--color-sunken`        | bianco 70%           | nero 30%            | nero 28%                   | Composer                                                        |
| `--color-border`        | testo 12%            | testo 12%           | testo 14%                  | Bordi delle superfici in vetro                                  |
| `--color-border-strong` | `#857F72`            | `#7C786D`           | `#847C66`                  | Bordi dei campi (3.53 / 4.25 / 3.82, criterio 1.4.11)           |
| `--color-text`          | `#1A1A17`            | `#F1EDE4`           | `#EFE6D3`                  | Testo principale (15.46 / 16.04 / 12.78)                        |
| `--color-text-muted`    | `#5F5B51`            | `#A39E92`           | `#B4AB93`                  | Testo secondario (6.00 / 7.02 / 6.94)                           |
| `--color-primary`       | `#2F6A46`            | `#A7D9A0`           | `#CDB97F`                  | Titolo in corsivo, bolla utente, icone (5.69 / 11.67 / 8.19)    |
| `--color-on-primary`    | `#F4F1EA`            | `#121211`           | `#1E241C`                  | Testo su primary (5.69 / 11.67 / 8.19)                          |
| `--color-accent`        | `#C2491F`            | `#FF7A45`           | `#D9814F`                  | Solo decorativo: gradiente del bottone invio                    |
| `--color-accent-text`   | `#A63D17`            | `#FF8F5E`           | `#E4956A`                  | Tag delle card (5.64 / 8.34 / 6.65)                             |
| `--color-focus`         | `#A63D17`            | `#FFB58F`           | `#F0C39A`                  | Anello di focus (5.64 / 10.94 / 9.80 sullo sfondo)              |
| `--color-danger`        | `#A8261C`            | `#F2A79E`           | `#F0A9A0`                  | Errori (6.29 / 9.64 / 8.22)                                     |
| `--color-blob-1..3`     | verdi e pesca chiari | verdi e terra scuri | muschio, corteccia, sabbia | Forme sfocate di sfondo, decorative                             |

Vincoli da rispettare sempre:

1. **Vetro e contrasto**: le superfici `glass` sono semitrasparenti, quindi il contrasto del testo si misura sul colore di sfondo sottostante (`--color-bg`), che è il caso peggiore.
2. **Anello di focus**: sempre `outline: 3px solid var(--color-focus); outline-offset: 2px`, così l'anello confina con lo sfondo della pagina e non con il bottone.
3. **Movimento**: le forme di sfondo e le animazioni di ingresso si fermano con `prefers-reduced-motion`.

Il tema chiaro sta su `:root`; lo scuro si attiva con `prefers-color-scheme` (se l'utente non ha forzato chiaro o terra) e con `[data-theme="dark"]`; terra solo con `[data-theme="earth"]`.

## Tipografia

Font self-hosted tramite `@fontsource`, senza CDN esterne: niente richieste verso terzi, niente problemi di GDPR e nessun blocco del rendering.

| Ruolo              | Font                                                    | Fallback                  |
| ------------------ | ------------------------------------------------------- | ------------------------- |
| Titoli e incipit   | Cormorant Garamond 400-600, corsivo per gli accenti     | `Georgia, serif`          |
| Testo e UI         | Manrope Variable                                        | `system-ui, sans-serif`   |
| Etichette tecniche | Space Mono 400 (maiuscoletto spaziato, classe `.label`) | `ui-monospace, monospace` |

Scala in rem: `label .68` · `xs .8125` · `sm .875` · `md 1` · `lg 1.125` · `xl 1.375` · `2xl 1.9`.
Interlinea: `1.15` per i titoli, `1.5` per il testo, `1.65` per le bolle lunghe.

## Altri token

- **Spaziature** (base 4px): `--space-1` … `--space-7` = 4, 8, 12, 16, 24, 32, 48px.
- **Raggi**: `sm 6px`, `md 12px`, `lg 22px` (bolle e card), `pill 999px`.
- **Vetro**: `--blur-glass 14px`.
- **Ombre**: `--shadow-sm` e `--shadow-md`, più diffuse e scure nei temi scuri.
- **Movimento**: `--duration-fast 120ms`, `--duration-base 200ms`, `--duration-slow 600ms`, `--ease-out cubic-bezier(.2,.8,.2,1)`; azzerati con `prefers-reduced-motion`.
- **Layout**: `--chat-max-width 48rem`, `--tap-target 2.75rem`, altezza in `100dvh` più `env(safe-area-inset-bottom)` per il composer su mobile.
- **Breakpoint** (variabili SCSS, perché le custom property non funzionano nelle media query): `sm 600px`, `md 900px`.

## Componenti (M7)

Tutti in `frontend/src/app/shared/ui/`, dumb, con `OnPush`, prefisso `pc`:

| Componente          | Cosa fa                                                                                                                                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pc-theme-menu`     | Menu a tendina del tema: `aria-expanded`, `menuitemradio`, frecce, Esc, click fuori                                                                                                                                                                       |
| `pc-message-list`   | Lista ordinata di messaggi più il chip del tool; stato vuoto con invito; non è una live region                                                                                                                                                            |
| `pc-message-bubble` | `article` con etichetta nascosta ("Tu:", "Planty Chef:"), `aria-busy` in streaming, card dentro                                                                                                                                                           |
| `pc-recipe-card`    | Scheda in vetro: immagine decorativa, titolo `lang="en"` su due righe al massimo, tag, link in fondo; con il dettaglio (liste) passa a due colonne da `sm`                                                                                                |
| `pc-tool-chip`      | "Cerco ricette: vegana · senza glutine · entro 30 min", foglia che ondeggia                                                                                                                                                                               |
| `pc-composer`       | Textarea che cresce col testo, Invio invia, Maiusc+Invio a capo, bottone `aria-disabled`                                                                                                                                                                  |
| `pc-error-banner`   | `role="alert"` con il messaggio tradotto dal codice di errore                                                                                                                                                                                             |
| `pc-quick-replies`  | Risposte rapide: chip in vetro a chat vuota, in contorno dentro la bolla; l'azione di ripiego è un bottone ghost a destra. Le opzioni le decide `features/chat/quick-replies.ts`                                                                          |
| `pc-mascot`         | Mascotte per tema in SVG inline (avocado nel chiaro, broccolino nello scuro, pera nella terra; la scelta vive nei token `--mascot-*`) (occhi che sbattono, braccio che saluta, dondolio): stato vuoto e avatar delle risposte; stesso segno nella favicon |

## Movimento

Tutto su trasformazioni, opacità e sfocatura, mai su proprietà che causano reflow; ogni animazione si spegne con `prefers-reduced-motion`.

- **Ingresso**: header, chat e footer entrano in cascata (classe `.reveal`, ritardo `--i × --stagger`), dal basso e sfocati.
- **Sfondo**: le forme sfocate derivano (20 s) e respirano (9 s).
- **Conversazione**: bolle e card sbocciano; le card in cascata; cursore che pulsa in coda al testo in streaming; chip con bagliore che scorre e foglia che ondeggia.
- **Composer**: onda dal bottone all'invio, gradiente che scorre quando è occupato, alone al focus del campo.
- **Tema**: al cambio i colori sfumano in 600 ms (classe `theme-transition` messa da `ThemeService`).

## Accessibilità (obiettivo WCAG 2.2 AA)

Regole che ogni componente nuovo deve rispettare.

**Struttura**

- `header`, `main`, `footer` espliciti e skip link "Vai alla chat". Sotto 600 px le azioni dell'header ("Nuova chat" e tema) sono icone tonde da 44 px allineate in alto col titolo: il testo resta per gli screen reader (`visually-hidden` per "Nuova chat", `aria-label` per il tema).
- I messaggi sono una lista ordinata di `article`, ognuno con un'etichetta nascosta ("Tu:", "Planty Chef:").

**Streaming e annunci**

- La lista dei messaggi **non** è una live region: altrimenti lo screen reader leggerebbe ogni frammento in arrivo.
- Mentre la risposta arriva, la bolla ha `aria-busy="true"`.
- Al completamento, il testo intero viene annunciato una volta sola in `polite` tramite `LiveAnnouncer`.
- Anche l'avvio della ricerca viene annunciato ("Cerco ricette: vegan, senza glutine, entro 30 minuti").

**Tastiera e focus**

- Invio invia, Maiusc+Invio va a capo; l'hint è collegato con `aria-describedby`.
- Dopo l'invio e dopo "Nuova chat" il focus resta o torna nella textarea.
- Il bottone di invio usa `aria-disabled` mentre è occupato, così resta raggiungibile.
- Anello di focus visibile su ogni elemento interattivo, con la regola dell'offset vista sopra.

**Contenuti**

- Le immagini delle ricette sono decorative (`alt=""`): il titolo adiacente è già l'informazione. Hanno `width` e `height` per evitare salti di layout e `loading="lazy"`.
- I titoli delle ricette sono in inglese e vanno marcati `lang="en"`.
- I link esterni hanno `rel="noopener noreferrer"` e un testo nascosto "(si apre in una nuova scheda)".
- Nessuna informazione affidata al solo colore.

**Misure e movimento**

- Area cliccabile di almeno 44×44px per le azioni principali.
- Layout leggibile a 320px e con zoom al 200%, senza scorrimento orizzontale.
- L'auto-scroll avviene solo se l'utente è già in fondo; altrimenti compare un pulsante "Nuovi messaggi".

**Verifica (M8, 9 ottobre 2026)**: Lighthouse accessibilità 100 a chat vuota e con conversazione piena (dopo aver corretto l'ordine dei titoli: card a `h2`, sezioni a `h3`); percorso da tastiera skip link → Nuova chat → tema → link della card → textarea → Invia, tutti con anello di focus; nessuno scorrimento orizzontale a 320 px; composer sempre visibile con zoom al 200%; console pulita. Resta da fare a mano la prova con NVDA.
