import pg from 'pg';
import type { WaitlistStore } from './waitlist.js';

/** Anything with pg's query method: a Pool, or a Client in tests. */
export interface Queryable {
  query(text: string, values: unknown[]): Promise<unknown>;
}

/** The waitlist table, with parameterised queries only. consent_at is the server's time when the tick arrived. */
export function pgStore(db: Queryable): WaitlistStore {
  return {
    async add(email) {
      // ON CONFLICT: an address already on the list gives no error (and no error text that quotes it).
      await db.query('INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now()) ON CONFLICT (email) DO NOTHING', [email]);
    },
    async remove(email) {
      await db.query('DELETE FROM public.waitlist WHERE email = $1', [email]);
    },
  };
}

/**
 * The production pool. DATABASE_URL is the only key, and it lives in server environment variables.
 * On Vercel the connection must be TLS checked against DATABASE_CA_CERT (Supabase's CA); without it, it fails.
 */
export function poolFromEnv(env: NodeJS.ProcessEnv = process.env): pg.Pool {
  const connectionString = env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  const ca = env.DATABASE_CA_CERT;
  if (env.VERCEL && !ca) throw new Error('DATABASE_CA_CERT is not set');
  // pg lets ssl settings in the connection string replace the ssl object below, which could switch the check off.
  if (ca && /[?&](ssl|sslmode|sslrootcert|sslcert|sslkey|uselibpqcompat)=/i.test(connectionString)) {
    throw new Error('Remove the ssl settings from DATABASE_URL; DATABASE_CA_CERT sets them');
  }
  return new pg.Pool({
    connectionString,
    ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
    max: 1,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 10_000,
    statement_timeout: 5_000,
  });
}
