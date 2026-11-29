// Runs against a real Postgres: Docker locally (npm run db:up), the Postgres service in CI.
// Locally it is skipped when no database is set; in CI (REQUIRE_DB=1) a missing database fails the run.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without type declarations
import { resolveDatabaseUrl } from '../scripts/migrate.mjs';
import { pgStore } from './store.js';
import { createHandlers, createLimiter } from './waitlist.js';

const url = resolveDatabaseUrl() as string | null;
if (!url && process.env.REQUIRE_DB) throw new Error('REQUIRE_DB is set but there is no DATABASE_URL');

const MARK = 'dbtest-7731';
const addr = (n: string) => `${n}.${MARK}@example.com`;

describe.skipIf(!url)('the waitlist table', () => {
  let admin: pg.Client;

  beforeAll(async () => {
    const migrate = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/migrate.mjs', import.meta.url)), 'up'], {
      env: { ...process.env, DATABASE_URL: url! },
      encoding: 'utf8',
    });
    expect(migrate.status, migrate.stderr).toBe(0);
    admin = new pg.Client({ connectionString: url! });
    await admin.connect();
  });

  afterAll(async () => {
    await admin?.query('RESET ROLE');
    await admin?.query('DELETE FROM public.waitlist WHERE email LIKE $1', [`%${MARK}%`]);
    await admin?.end();
  });

  /** Runs one statement as a role, inside a transaction that is always rolled back. Returns the error code. */
  async function as(role: string, sql: string, values: unknown[] = []): Promise<string | null> {
    await admin.query('BEGIN');
    try {
      await admin.query(`SET LOCAL ROLE ${role}`);
      await admin.query(sql, values);
      return null;
    } catch (error) {
      return (error as { code?: string }).code ?? 'unknown';
    } finally {
      await admin.query('ROLLBACK');
    }
  }

  it('has only email, consent_at and created_at', async () => {
    const { rows } = await admin.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'waitlist' ORDER BY ordinal_position",
    );
    expect(rows.map((r) => r.column_name)).toEqual(['email', 'consent_at', 'created_at']);
    const rls = await admin.query("SELECT relrowsecurity FROM pg_class WHERE oid = 'public.waitlist'::regclass");
    expect(rls.rows[0].relrowsecurity).toBe(true);
  });

  it('gives anon and authenticated no access at all', async () => {
    await admin.query('INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now()) ON CONFLICT DO NOTHING', [addr('seen')]);
    for (const role of ['anon', 'authenticated']) {
      expect(await as(role, 'SELECT * FROM public.waitlist'), role).toBe('42501');
      expect(await as(role, 'SELECT count(*) FROM public.waitlist'), role).toBe('42501');
      expect(await as(role, 'INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now())', [addr(role)]), role).toBe('42501');
      expect(await as(role, 'UPDATE public.waitlist SET consent_at = now()'), role).toBe('42501');
      expect(await as(role, 'DELETE FROM public.waitlist'), role).toBe('42501');
    }
  });

  it('lets only the server role add and delete, and nobody update', async () => {
    expect(await as('waitlist_writer', 'INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now())', [addr('writer')])).toBeNull();
    expect(await as('waitlist_writer', 'DELETE FROM public.waitlist WHERE email = $1', [addr('seen')])).toBeNull();
    expect(await as('waitlist_writer', 'UPDATE public.waitlist SET consent_at = now()')).toBe('42501');
    // It cannot read when people joined, or set created_at itself.
    expect(await as('waitlist_writer', 'SELECT created_at, consent_at FROM public.waitlist')).toBe('42501');
    expect(await as('waitlist_writer', 'INSERT INTO public.waitlist (email, consent_at, created_at) VALUES ($1, now(), now())', [addr('w2')])).toBe('42501');
  });

  it('refuses addresses that are not lowercase or are too long', async () => {
    expect(await as('waitlist_writer', 'INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now())', [addr('UPPER')])).toBe('23514');
    expect(await as('waitlist_writer', 'INSERT INTO public.waitlist (email, consent_at) VALUES ($1, now())', [`${'a'.repeat(250)}@x.co`])).toBe('23514');
  });

  /**
   * Inside a transaction that is always rolled back: loads rows straight in (trigger off) so the table is one row
   * short of a limit, then, as the server role, joins twice through the real handler. The first fits, the second
   * hits the limit. Both must get the same answer, and only the first is stored.
   */
  async function oneShortOf(limit: 'max_rows' | 'max_new_per_day') {
    const max = (await admin.query(`SELECT waitlist_private.${limit}() AS n`)).rows[0].n as number;
    const today = "created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'";
    const existing = (await admin.query(`SELECT count(*)::int AS n FROM public.waitlist${limit === 'max_rows' ? '' : ` WHERE ${today}`}`)).rows[0].n as number;
    // Rows for the total cap are dated two days ago, so they do not touch the per-day limit.
    const createdAt = limit === 'max_rows' ? "now() - interval '2 days'" : 'now()';
    await admin.query('BEGIN');
    try {
      await admin.query('ALTER TABLE public.waitlist DISABLE TRIGGER waitlist_limits');
      await admin.query(
        `INSERT INTO public.waitlist (email, consent_at, created_at)
         SELECT 'fill' || i || '.${MARK}@example.com', now(), ${createdAt} FROM generate_series(1, $1::int) i`,
        [max - existing - 1],
      );
      await admin.query('ALTER TABLE public.waitlist ENABLE TRIGGER waitlist_limits');
      await admin.query('SET LOCAL ROLE waitlist_writer');
      const handlers = createHandlers({ store: pgStore(admin), callers: createLimiter(100, 60_000), addresses: createLimiter(100, 60_000) });
      const post = (email: string) =>
        handlers.join(
          new Request('https://eyesclose.test/api/waitlist', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
            body: JSON.stringify({ email, consent: true }),
          }),
        );
      const fits = await post(addr(`${limit}-fits`));
      const over = await post(addr(`${limit}-over`));
      expect([fits.status, await fits.json()]).toEqual([200, { ok: true }]);
      expect([over.status, await over.json()]).toEqual([200, { ok: true }]);
      const stored = async (e: string) => (await admin.query('SELECT 1 FROM public.waitlist WHERE email = $1', [e])).rowCount;
      expect(await stored(addr(`${limit}-fits`))).toBe(1);
      expect(await stored(addr(`${limit}-over`))).toBe(0);
      return max;
    } finally {
      await admin.query('ROLLBACK');
    }
  }

  it('stops adding rows at the total cap, with the same answer', async () => {
    expect(await oneShortOf('max_rows')).toBe(5000);
  });

  it('stops adding rows at the daily limit, with the same answer', async () => {
    expect(await oneShortOf('max_new_per_day')).toBe(500);
  });

  it('keeps the limit functions out of reach of the API roles', async () => {
    for (const role of ['anon', 'authenticated', 'waitlist_writer']) {
      expect(await as(role, 'SELECT waitlist_private.max_rows()'), role).toBe('42501');
      expect(await as(role, 'SELECT waitlist_private.enforce_limits()'), role).not.toBeNull();
    }
  });

  it('joins, keeps one row for a repeat, and leaves with a real delete, as the server role', async () => {
    const client = new pg.Client({ connectionString: url! });
    await client.connect();
    await client.query('SET ROLE waitlist_writer');
    try {
      const handlers = createHandlers({ store: pgStore(client), callers: createLimiter(100, 60_000), addresses: createLimiter(100, 60_000) });
      const post = (email: string) =>
        handlers.join(
          new Request('https://eyesclose.test/api/waitlist', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
            body: JSON.stringify({ email, consent: true, website: '' }),
          }),
        );
      const leave = (email: string) =>
        handlers.leave(
          new Request('https://eyesclose.test/api/leave', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin' },
            body: new URLSearchParams({ email }).toString(),
          }),
        );

      const first = await post(addr('Flow'));
      const again = await post(addr('flow'));
      expect([first.status, await first.text()]).toEqual([again.status, await again.text()]);
      const rows = await admin.query('SELECT email, consent_at, created_at FROM public.waitlist WHERE email = $1', [addr('flow')]);
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0].consent_at).toBeInstanceOf(Date);

      const gone = await leave(addr('flow'));
      const never = await leave(addr('never-joined'));
      expect([gone.status, gone.headers.get('location')]).toEqual([303, '/leave/done']);
      expect([never.status, never.headers.get('location')]).toEqual([303, '/leave/done']);
      expect((await admin.query('SELECT 1 FROM public.waitlist WHERE email = $1', [addr('flow')])).rowCount).toBe(0);
    } finally {
      await client.end();
    }
  });
});
