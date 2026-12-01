/** Esito di una corsa di ingestion (script CLI o POST /api/admin/ingest). */
export interface IngestionResult {
  /** Ricette ricevute da Spoonacular. */
  fetched: number;
  /** Ricette saltate: già presenti nel database o senza ingredienti o procedimento. */
  skipped: number;
  /** Ricette scritte nel database in questa corsa. */
  ingested: number;
}
