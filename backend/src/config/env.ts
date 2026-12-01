import { parseEnv } from './env.schema.ts';

/** Configurazione validata all'avvio. È l'unico punto del codice che legge process.env. */
export const env = parseEnv(process.env);
