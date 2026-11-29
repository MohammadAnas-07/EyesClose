// No email is sent, and the server talks to nothing but the database. This fails if that changes.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const serverCode = [
  ...readdirSync(new URL('server/src/', root))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => `server/src/${f}`),
  ...readdirSync(new URL('api/', root))
    .filter((f) => f.endsWith('.ts'))
    .map((f) => `api/${f}`),
];

describe('outbound traffic from the server', () => {
  it('has one runtime dependency: the Postgres driver', () => {
    const pkg = JSON.parse(read('server/package.json')) as { dependencies?: Record<string, string> };
    expect(Object.keys(pkg.dependencies ?? {})).toEqual(['pg']);
    const root = JSON.parse(read('package.json')) as { dependencies?: Record<string, string> };
    expect(root.dependencies ?? {}).toEqual({});
  });

  it('has no email-sending package anywhere in the lockfile', () => {
    const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, unknown> };
    const names = Object.keys(lock.packages);
    for (const banned of ['resend', 'nodemailer', '@sendgrid/', 'mailgun', 'postmark', '@aws-sdk/client-ses', 'emailjs', 'smtp']) {
      expect(names.filter((n) => n.includes(`node_modules/${banned}`)), banned).toEqual([]);
    }
  });

  it('makes no network calls of its own and imports only pg and Node crypto', () => {
    expect(serverCode.length).toBeGreaterThan(3);
    for (const file of serverCode) {
      const code = read(file);
      expect(code, file).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|resend|nodemailer|smtp|sendMail/i);
      const imports = [...code.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]!);
      for (const spec of imports) expect(spec, `${file} imports ${spec}`).toMatch(/^(\.{1,2}\/|pg$|node:crypto$)/);
    }
  });
});
