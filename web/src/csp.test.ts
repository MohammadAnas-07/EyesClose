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

const PATHS = ['/', '/start', '/start/x', '/data', '/help', '/help/no-nominee', '/assets/x.js', '/og-image.png', '/sitemap.xml', '/api/waitlist', '/api/leave', '/does-not-exist'];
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
      // 'none' is stricter than 'self': the pages use no <base> tag.
      expect(directives.get('base-uri')).toEqual(["'none'"]);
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
          'X-Frame-Options',
        ].sort(),
      );
      expect(headers['Referrer-Policy']).toBe('no-referrer');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['X-Frame-Options']).toBe('DENY');
      // No preload: getting off the browsers' preload list is slow and hard.
      expect(headers['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains');
      expect(headers['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
    }
  });

  it('sends each header from one rule only, so no path gets two values', () => {
    for (const path of [...PATHS, ...LEAVE]) {
      const keys = vercel.headers.filter((r) => new RegExp(`^${r.source}$`).test(path)).flatMap((r) => r.headers.map((h) => h.key));
      expect(keys.length, path).toBe(new Set(keys).size);
    }
  });
});
