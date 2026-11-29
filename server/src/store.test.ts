import { describe, expect, it } from 'vitest';
import { poolFromEnv } from './store.js';

const URL_ = 'postgres://u:p@db.example.test:6543/postgres';

describe('poolFromEnv', () => {
  it('refuses to run on Vercel without the CA certificate', () => {
    expect(() => poolFromEnv({ VERCEL: '1', DATABASE_URL: URL_ })).toThrow('DATABASE_CA_CERT is not set');
  });

  it('refuses ssl settings in the URL that could switch off the certificate check', () => {
    for (const q of ['?sslmode=no-verify', '?sslmode=require', '?x=1&ssl=true', '?uselibpqcompat=true&sslmode=require']) {
      expect(() => poolFromEnv({ VERCEL: '1', DATABASE_URL: URL_ + q, DATABASE_CA_CERT: 'pem' }), q).toThrow(/Remove the ssl settings/);
    }
  });

  it('checks the certificate when the CA is given', async () => {
    const pool = poolFromEnv({ VERCEL: '1', DATABASE_URL: URL_, DATABASE_CA_CERT: 'pem' });
    expect(pool.options.ssl).toEqual({ ca: 'pem', rejectUnauthorized: true });
    await pool.end();
  });
});
