// @vitest-environment node
import { readFileSync } from 'node:fs';
import { productionHeadersFor } from '../vite.config';

// Guards the "nothing leaves your phone" promise: a change that loosens the CSP fails here.
const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

function directivesFor(path: string) {
  const csp = productionHeadersFor(path)['Content-Security-Policy']!;
  return {
    csp,
    directives: new Map(
      csp.split(';').map((d) => {
        const [name, ...values] = d.trim().split(/\s+/);
        return [name!, values] as const;
      }),
    ),
  };
}

const PATHS = ['/', '/start', '/start/x', '/data', '/help/no-nominee', '/api/waitlist', '/api/leave', '/does-not-exist'];
const LEAVE = ['/leave', '/leave/', '/leave/done', '/leave/check', '/leave/error', '/leave/index.html'];

describe('Content-Security-Policy', () => {
  it('gives every path exactly one CSP', () => {
    for (const path of [...PATHS, ...LEAVE]) {
      const rules = vercel.headers.filter(
        (r) => new RegExp(`^${r.source}$`).test(path) && r.headers.some((h) => h.key === 'Content-Security-Policy'),
      );
      expect(rules, path).toHaveLength(1);
    }
  });

  it('blocks everything by default and allows only our own origin', () => {
    for (const path of [...PATHS, ...LEAVE]) {
      const { directives } = directivesFor(path);
      expect(directives.get('default-src')).toEqual(["'none'"]);
      for (const name of ['script-src', 'style-src', 'font-src', 'connect-src']) expect(directives.get(name), path).toEqual(["'self'"]);
      expect(directives.get('img-src')).toEqual(["'self'", 'data:']);
    }
  });

  it('has no unsafe keywords and no third-party origins', () => {
    for (const path of [...PATHS, ...LEAVE]) expect(directivesFor(path).csp, path).not.toMatch(/unsafe-|https?:|\*/);
  });

  it('keeps framing, forms, plugins and string-to-HTML sinks locked', () => {
    for (const path of [...PATHS, ...LEAVE]) {
      const { directives } = directivesFor(path);
      expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
      expect(directives.get('object-src')).toEqual(["'none'"]);
      expect(directives.get('require-trusted-types-for')).toEqual(["'script'"]);
    }
    for (const path of PATHS) expect(directivesFor(path).directives.get('form-action'), path).toEqual(["'none'"]);
  });

  it("differs on /leave only by form-action 'self', so its plain form can post to our own server", () => {
    const strict = directivesFor('/').csp;
    for (const path of LEAVE) {
      expect(directivesFor(path).csp, path).toBe(strict.replace("form-action 'none'", "form-action 'self'"));
    }
  });

  it('keeps the other security headers on every path', () => {
    for (const path of [...PATHS, ...LEAVE]) {
      const headers = productionHeadersFor(path);
      expect(Object.keys(headers).sort(), path).toEqual(
        [
          'Content-Security-Policy',
          'Cross-Origin-Opener-Policy',
          'Permissions-Policy',
          'Referrer-Policy',
          'Strict-Transport-Security',
          'X-Content-Type-Options',
        ].sort(),
      );
      expect(headers['Referrer-Policy']).toBe('no-referrer');
    }
  });
});
