import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanEmail, createHandlers, createLimiter, type WaitlistStore } from './waitlist.js';

const ORIGIN = 'https://eyesclose.test';

function fakeStore(fail = false) {
  const emails = new Set<string>();
  const store: WaitlistStore = {
    add: vi.fn(async (e: string) => {
      if (fail) throw Object.assign(new Error('duplicate key value: Key (email)=(secret@example.com)'), { code: '23505' });
      emails.add(e);
    }),
    remove: vi.fn(async (e: string) => {
      if (fail) throw Object.assign(new Error('boom secret@example.com'), { code: '08006' });
      emails.delete(e);
    }),
  };
  return { store, emails };
}

function setup(opts: { fail?: boolean; callerLimit?: number } = {}) {
  const { store, emails } = fakeStore(opts.fail);
  const handlers = createHandlers({
    store,
    callers: createLimiter(opts.callerLimit ?? 100, 60_000),
    addresses: createLimiter(1, 60_000),
  });
  return { handlers, store, emails };
}

function join(body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/waitlist`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function leave(body: string, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/leave`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'same-origin', ...headers },
    body,
  });
}

afterEach(() => vi.restoreAllMocks());

describe('cleanEmail', () => {
  it('lowercases and trims a good address', () => {
    expect(cleanEmail('  Test.Person+list@Example.CO.in ')).toBe('test.person+list@example.co.in');
  });

  it.each([
    '',
    'no-at-sign',
    'a@b',
    'a@@b.com',
    'two words@example.com',
    '<script>alert(1)</script>@example.com',
    'x@<script>.com',
    'a@-bad.com',
    'tést@example.com',
    'a@exa​mple.com',
    `${'a'.repeat(65)}@example.com`,
    `a@${'b'.repeat(250)}.com`,
    'a'.repeat(10_000),
  ])('rejects %j', (value) => {
    expect(cleanEmail(value)).toBeNull();
  });

  it('rejects things that are not strings', () => {
    for (const value of [undefined, null, 42, ['a@b.com'], { email: 'a@b.com' }]) expect(cleanEmail(value)).toBeNull();
  });
});

describe('POST /api/waitlist', () => {
  it('stores a good address, lowercased', async () => {
    const { handlers, emails } = setup();
    const res = await handlers.join(join({ email: 'New.Person@Example.com', consent: true, website: '' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect([...emails]).toEqual(['new.person@example.com']);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('gives the same answer for an address that is already on the list', async () => {
    const { handlers, store } = setup();
    const first = await handlers.join(join({ email: 'twice@example.com', consent: true }));
    const second = await handlers.join(join({ email: 'TWICE@example.com', consent: true }));
    expect([first.status, await first.text()]).toEqual([second.status, await second.text()]);
    // The second send inside the window does not touch the database.
    expect(store.add).toHaveBeenCalledTimes(1);
  });

  it('drops a filled honeypot quietly', async () => {
    const { handlers, emails } = setup();
    const res = await handlers.join(join({ email: 'bot@example.com', consent: true, website: 'http://spam.example' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(emails.size).toBe(0);
  });

  it('rejects a bad address, a script tag and a long string', async () => {
    const { handlers, emails } = setup();
    for (const email of ['not an email', '<script>alert(1)</script>', `${'a'.repeat(300)}@example.com`, 42]) {
      const res = await handlers.join(join({ email, consent: true }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'email' });
    }
    expect(emails.size).toBe(0);
  });

  it('needs the consent tick', async () => {
    const { handlers, emails } = setup();
    for (const consent of [false, 'true', 1, undefined]) {
      expect((await handlers.join(join({ email: 'a@example.com', consent }))).status).toBe(400);
    }
    expect(emails.size).toBe(0);
  });

  it('rejects any other field, so nothing else can be sent', async () => {
    const { handlers, emails } = setup();
    for (const body of [
      { email: 'a@example.com', consent: true, name: 'Test' },
      '{"email":"a@example.com","consent":true,"__proto__":{"x":1}}',
      '["a@example.com"]',
      'null',
      'not json',
    ]) {
      const res = await handlers.join(join(body));
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.text()).toBe('Sorry, that did not work. Please go back and try again.');
    }
    expect(emails.size).toBe(0);
  });

  it('accepts JSON only', async () => {
    const { handlers } = setup();
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', '']) {
      const res = await handlers.join(join({ email: 'a@example.com', consent: true }, { 'content-type': type }));
      expect(res.status, type).toBe(415);
    }
  });

  it('rejects a big body', async () => {
    const { handlers, emails } = setup();
    const big = JSON.stringify({ email: 'a@example.com', consent: true, website: 'x'.repeat(5000) });
    expect((await handlers.join(join(big))).status).toBe(413);
    expect((await handlers.join(join('{}', { 'content-length': '999999' }))).status).toBe(413);
    expect(emails.size).toBe(0);
  });

  it('accepts our own origin only', async () => {
    const { handlers, emails } = setup();
    const ok = { email: 'a@example.com', consent: true };
    for (const headers of [
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { 'sec-fetch-site': 'none' },
      { 'sec-fetch-site': '', origin: ORIGIN },
    ]) {
      expect((await handlers.join(join(ok, headers))).status, JSON.stringify(headers)).toBe(403);
    }
    // Older browsers without Sec-Fetch-Site: an exact Origin match only. "null" is never enough.
    const noFetchSite = (origin?: string) => {
      const req = join(ok);
      req.headers.delete('sec-fetch-site');
      if (origin) req.headers.set('origin', origin);
      return req;
    };
    expect((await handlers.join(noFetchSite('null'))).status).toBe(403);
    expect((await handlers.join(noFetchSite('https://evil.example'))).status).toBe(403);
    expect((await handlers.join(noFetchSite())).status).toBe(403);
    expect(emails.size).toBe(0);
    expect((await handlers.join(noFetchSite(ORIGIN))).status).toBe(200);
  });

  it('limits tries per caller', async () => {
    const { handlers } = setup({ callerLimit: 3 });
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await handlers.join(join({ email: `p${i}@example.com`, consent: true }))).status);
    expect(statuses).toEqual([200, 200, 200, 429, 429]);
    // Another caller is not affected.
    expect((await handlers.join(join({ email: 'other@example.com', consent: true }, { 'x-real-ip': '198.51.100.9' }))).status).toBe(200);
  });

  it('gives a calm error, and logs no address or database text, when the database fails', async () => {
    const { handlers } = setup({ fail: true });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await handlers.join(join({ email: 'secret@example.com', consent: true }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server' });
    expect(log).toHaveBeenCalledWith('waitlist join: database error', '23505');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|example|Key/);
  });
});

describe('POST /api/leave', () => {
  it('deletes the address and sends the person to the done page', async () => {
    const { handlers, emails } = setup();
    await handlers.join(join({ email: 'going@example.com', consent: true }));
    const res = await handlers.leave(leave('email=Going%40Example.com'));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/leave/done');
    expect(emails.size).toBe(0);
  });

  it('gives the same answer for an address that is not on the list', async () => {
    const { handlers } = setup();
    const res = await handlers.leave(leave('email=never-joined%40example.com'));
    expect([res.status, res.headers.get('location'), await res.text()]).toEqual([303, '/leave/done', '']);
  });

  it('lets someone join again straight after leaving', async () => {
    const { handlers, emails } = setup();
    await handlers.join(join({ email: 'back@example.com', consent: true }));
    await handlers.leave(leave('email=back%40example.com'));
    await handlers.join(join({ email: 'back@example.com', consent: true }));
    expect([...emails]).toEqual(['back@example.com']);
  });

  it('sends a bad address to the check page', async () => {
    const { handlers, store } = setup();
    for (const body of ['email=nope', 'email=%3Cscript%3E', 'email=']) {
      expect((await handlers.leave(leave(body))).headers.get('location')).toBe('/leave/check');
    }
    expect(store.remove).not.toHaveBeenCalled();
  });

  it('rejects other fields, other content types, big bodies and other origins', async () => {
    const { handlers, store } = setup();
    expect((await handlers.leave(leave('email=a%40example.com&x=1'))).status).toBe(400);
    expect((await handlers.leave(leave('email=a%40example.com&email=b%40example.com'))).status).toBe(400);
    expect((await handlers.leave(leave('email=a%40example.com', { 'content-type': 'application/json' }))).status).toBe(415);
    expect((await handlers.leave(leave(`email=${'a'.repeat(2000)}`))).status).toBe(413);
    expect((await handlers.leave(leave('email=a%40example.com', { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect(store.remove).not.toHaveBeenCalled();
  });

  it('shares the rate limit with join', async () => {
    const { handlers } = setup({ callerLimit: 2 });
    await handlers.join(join({ email: 'a@example.com', consent: true }, { 'x-real-ip': '192.0.2.1' }));
    await handlers.leave(leave('email=a%40example.com', { 'x-real-ip': '192.0.2.1' }));
    const res = await handlers.leave(leave('email=a%40example.com', { 'x-real-ip': '192.0.2.1' }));
    expect(res.headers.get('location')).toBe('/leave/error');
  });

  it('sends a database failure to the error page and logs no address', async () => {
    const { handlers } = setup({ fail: true });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await handlers.leave(leave('email=secret%40example.com'));
    expect(res.headers.get('location')).toBe('/leave/error');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|example|boom/);
  });
});

describe('createLimiter', () => {
  it('opens again after the window', () => {
    let t = 0;
    const limiter = createLimiter(1, 1000, () => t);
    expect(limiter.allow('k')).toBe(true);
    expect(limiter.allow('k')).toBe(false);
    t = 1000;
    expect(limiter.allow('k')).toBe(true);
  });
});
