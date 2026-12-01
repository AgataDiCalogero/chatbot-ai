/** Una risposta pronta: etichetta breve sulla pillola, testo completo che viene inviato. */
export interface QuickReply {
  label: string;
  text: string;
  /** Azione di ripiego (per esempio una ricerca nuova): sta da parte, non tra le scelte. */
  secondary?: boolean;
}
