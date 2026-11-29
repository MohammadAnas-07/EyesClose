/**
 * The waitlist endpoints: join (POST /api/waitlist, JSON, from the landing page script) and leave
 * (POST /api/leave, a plain HTML form that works without JavaScript).
 *
 * Rules: only an email address and a consent tick come in. Nothing is sent anywhere except the database.
 * The same answer is given whether or not an address is on the list. Logs never contain an address.
 */
import { createHash, randomBytes } from 'node:crypto';

export interface WaitlistStore {
  /** Adds the address. Does nothing if it is already there. */
  add(email: string): Promise<void>;
  /** Deletes the address. Does nothing if it is not there. */
  remove(email: string): Promise<void>;
}

export const MAX_EMAIL_LENGTH = 254;
export const MAX_BODY_BYTES = 1024;
/** The only fields the landing page may send. `extra` is the honeypot: people never see it, bots fill it. Its name means nothing to autofill. */
export const JOIN_FIELDS = ['email', 'consent', 'extra'] as const;

// The HTML spec's email pattern (what <input type="email"> checks), plus at least one dot in the domain.
// ASCII only, so look-alike letters cannot make a second copy of an address. No nested repeats, so no ReDoS,
// and the length is capped before it runs.
const EMAIL =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Returns the address lowercased and trimmed, or null if it is not a plain email address. */
export function cleanEmail(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_EMAIL_LENGTH + 2) return null;
  const email = value.trim().toLowerCase();
  return email.length <= MAX_EMAIL_LENGTH && EMAIL.test(email) ? email : null;
}

/**
 * Counts tries per key in fixed windows. Keys are hashed with a random salt made when the process starts,
 * so the map holds no IP address or email in plain text, and the hashes mean nothing after a restart.
 * shortcut: in memory, per server instance, reset on a cold start; move to a shared store if abuse shows up.
 */
export function createLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const salt = randomBytes(16);
  const hits = new Map<string, { count: number; resetAt: number }>();
  const hash = (key: string) => createHash('sha256').update(salt).update(key).digest('base64url');
  return {
    allow(key: string): boolean {
      const t = now();
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
      const h = hash(key);
      const entry = hits.get(h);
      if (!entry || entry.resetAt <= t) {
        hits.set(h, { count: 1, resetAt: t + windowMs });
        return true;
      }
      entry.count += 1;
      return entry.count <= limit;
    },
    forget(key: string) {
      hits.delete(hash(key));
    },
  };
}
export type Limiter = ReturnType<typeof createLimiter>;

export interface Deps {
  store: WaitlistStore;
  /** Tries per caller, shared by join and leave. */
  callers: Limiter;
  /** Real database writes per address on join. */
  addresses: Limiter;
}

const NO_STORE = { 'Cache-Control': 'no-store' };

function json(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

const REJECTED = 'Sorry, that did not work. Please go back and try again.';
function rejected(status: number): Response {
  return new Response(REJECTED, { status, headers: { ...NO_STORE, 'Content-Type': 'text/plain; charset=utf-8' } });
}

function seeOther(path: string): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: path } });
}

/**
 * Same origin only. Our pages send no referrer, so browsers send `Origin: null` on a form post, and that is
 * never accepted (any site can send it). Modern browsers send Sec-Fetch-Site, which a page cannot fake.
 */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

/** The caller, for rate limits only. Vercel sets x-real-ip itself, so a client cannot choose it. Never stored. */
function caller(request: Request): string {
  return request.headers.get('x-real-ip') ?? 'unknown';
}

/** Reads at most MAX_BODY_BYTES of UTF-8. Returns null if the body is bigger or not valid UTF-8. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return null;
  }
}

function mediaType(request: Request): string {
  return (request.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
}

/** Logs what failed without the address, the request or the database's message (which can quote values). */
function logFailure(where: string, error: unknown) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'unknown';
  console.error(`${where}: database error`, code);
}

export function createHandlers(deps: Deps) {
  return {
    async join(request: Request): Promise<Response> {
      if (!sameOrigin(request)) return rejected(403);
      if (mediaType(request) !== 'application/json') return rejected(415);
      if (!deps.callers.allow(caller(request))) return json(429, { error: 'busy' });
      const text = await readBody(request);
      if (text === null) return rejected(413);

      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return rejected(400);
      }
      if (typeof data !== 'object' || data === null || Array.isArray(data)) return rejected(400);
      const fields = data as Record<string, unknown>;
      if (!Object.keys(fields).every((k) => (JOIN_FIELDS as readonly string[]).includes(k))) return rejected(400);

      // A bot filled the hidden field: say yes, store nothing.
      if (typeof fields.extra === 'string' && fields.extra !== '') return json(200, { ok: true });
      if (fields.consent !== true) return json(400, { error: 'consent' });
      const email = cleanEmail(fields.email);
      if (!email) return json(400, { error: 'email' });

      // The same address again within the window: same answer, no database write.
      if (!deps.addresses.allow(email)) return json(200, { ok: true });
      try {
        await deps.store.add(email);
      } catch (error) {
        deps.addresses.forget(email);
        logFailure('waitlist join', error);
        return json(500, { error: 'server' });
      }
      return json(200, { ok: true });
    },

    async leave(request: Request): Promise<Response> {
      if (!sameOrigin(request)) return rejected(403);
      if (mediaType(request) !== 'application/x-www-form-urlencoded') return rejected(415);
      if (!deps.callers.allow(caller(request))) return seeOther('/leave/error');
      const text = await readBody(request);
      if (text === null) return rejected(413);

      const form = new URLSearchParams(text);
      if ([...form.keys()].some((k) => k !== 'email') || form.getAll('email').length !== 1) return rejected(400);
      const email = cleanEmail(form.get('email'));
      if (!email) return seeOther('/leave/check');
      try {
        await deps.store.remove(email);
      } catch (error) {
        logFailure('waitlist leave', error);
        return seeOther('/leave/error');
      }
      // So joining again straight after leaving really adds the address.
      deps.addresses.forget(email);
      return seeOther('/leave/done');
    },
  };
}
