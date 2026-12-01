import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.schema.ts';

const REQUIRED = {
  OPENAI_API_KEY: 'sk-test',
  OPENAI_CHAT_MODEL: 'test-model',
};

describe('parseEnv', () => {
  it('applica i default quando sono presenti solo le variabili obbligatorie', () => {
    const env = parseEnv(REQUIRED);

    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.DATABASE_URL).toBe('file:./data/planty-chef.db');
    expect(env.OPENAI_EMBEDDING_MODEL).toBe('text-embedding-3-small');
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:4200']);
  });

  it('fallisce indicando la variabile mancante', () => {
    expect(() => parseEnv({ OPENAI_CHAT_MODEL: 'test-model' })).toThrow(/OPENAI_API_KEY/);
  });

  it('non stampa i valori dei segreti nel messaggio di errore', () => {
    const secret = 'too-short-secret';
    expect(() => parseEnv({ ...REQUIRED, ADMIN_TOKEN: secret })).toThrow(/ADMIN_TOKEN/);
    expect(() => parseEnv({ ...REQUIRED, ADMIN_TOKEN: secret })).not.toThrow(secret);
  });

  it('tratta le stringhe vuote come variabili non impostate', () => {
    const env = parseEnv({ ...REQUIRED, ADMIN_TOKEN: '', SPOONACULAR_API_KEY: '  ' });

    expect(env.ADMIN_TOKEN).toBeUndefined();
    expect(env.SPOONACULAR_API_KEY).toBeUndefined();
  });

  it('converte CORS_ORIGINS in una lista di URL senza spazi', () => {
    const env = parseEnv({
      ...REQUIRED,
      CORS_ORIGINS: 'https://planty-chef.netlify.app, http://localhost:4200',
    });

    expect(env.CORS_ORIGINS).toEqual(['https://planty-chef.netlify.app', 'http://localhost:4200']);
  });

  it('rifiuta origini CORS che non sono URL', () => {
    expect(() => parseEnv({ ...REQUIRED, CORS_ORIGINS: 'not-a-url' })).toThrow(/CORS_ORIGINS/);
  });

  it('in produzione rifiuta un database su file locale', () => {
    expect(() => parseEnv({ ...REQUIRED, NODE_ENV: 'production' })).toThrow(/Turso/);
  });

  it('in produzione accetta un database remoto', () => {
    const env = parseEnv({
      ...REQUIRED,
      NODE_ENV: 'production',
      DATABASE_URL: 'libsql://planty-chef.turso.io',
    });

    expect(env.DATABASE_URL).toBe('libsql://planty-chef.turso.io');
  });
});
