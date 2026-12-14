import { loadEnv } from './env';

const base = { DATABASE_URL: 'postgresql://x@localhost/db', EMAIL_TOKEN_SECRET: 'x'.repeat(32) };

describe('configuration : purge des données API-CORE (D17)', () => {
  it('par défaut : API-CORE locale, sans barre finale ; jeton facultatif hors production', () => {
    const env = loadEnv({ ...base, API_CORE_INTERNAL_URL: 'http://core:3000/internal/' });
    expect(env.API_CORE_INTERNAL_URL).toBe('http://core:3000/internal');
    expect(loadEnv(base).API_CORE_INTERNAL_URL).toBe('http://localhost:3000/internal');
    expect(loadEnv(base).ACCOUNT_PURGE_TOKEN).toBeUndefined();
  });

  it('production : ACCOUNT_PURGE_TOKEN obligatoire, 32 caractères minimum', () => {
    const prod = { ...base, NODE_ENV: 'production', JWT_PRIVATE_KEY: 'pem' };
    expect(() => loadEnv(prod)).toThrow(/ACCOUNT_PURGE_TOKEN/);
    expect(() => loadEnv({ ...prod, ACCOUNT_PURGE_TOKEN: 'court' })).toThrow(/ACCOUNT_PURGE_TOKEN/);
    expect(loadEnv({ ...prod, ACCOUNT_PURGE_TOKEN: 'y'.repeat(32) }).ACCOUNT_PURGE_TOKEN).toHaveLength(32);
  });
});
