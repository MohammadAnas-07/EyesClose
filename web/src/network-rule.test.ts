// @vitest-environment node
// The ESLint "no network calls" rule has exactly one exception: web/public/waitlist.js may call fetch.
// This fails if the exception grows, or if app code starts using the waitlist file.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
// @ts-expect-error plain .js config without type declarations
import config, { NETWORK_EXCEPTION } from '../../eslint.config.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({ cwd: root });

function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? files(path) : [path.replaceAll('\\', '/')];
  });
}

async function banned(file: string) {
  const cfg = (await eslint.calculateConfigForFile(join(root, file))) as { rules: Record<string, unknown[]> };
  const globals = (cfg.rules['no-restricted-globals'] ?? []).slice(1) as { name: string }[];
  const props = (cfg.rules['no-restricted-properties'] ?? []).slice(1) as { object: string; property: string }[];
  return { globals: globals.map((g) => g.name).sort(), props: props.map((p) => `${p.object}.${p.property}`).sort() };
}

const ALL = { globals: ['EventSource', 'WebSocket', 'XMLHttpRequest', 'fetch'], props: ['globalThis.fetch', 'navigator.sendBeacon', 'window.fetch'] };

describe('the no-network rule', () => {
  it('names one exception, the waitlist file, in one config block', () => {
    expect(NETWORK_EXCEPTION).toBe('web/public/waitlist.js');
    const blocks = (config as { files?: string[]; ignores?: string[] }[]).filter(
      (b) => b.files?.includes(NETWORK_EXCEPTION) || b.ignores?.includes(NETWORK_EXCEPTION),
    );
    expect(blocks).toHaveLength(2); // the main rule ignores it, and its own block re-bans everything but fetch
  });

  it('bans every network API in form, letter and help code and the plain page scripts', async () => {
    const guarded = [
      ...files('web/src/features/form'),
      ...files('web/src/features/letters'),
      ...files('web/src/features/help'),
      ...files('web/public').filter((f) => f.endsWith('.js') && f !== NETWORK_EXCEPTION),
    ].filter((f) => /\.(tsx?|js)$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(guarded.length).toBeGreaterThan(20);
    for (const file of guarded) expect(await banned(file), file).toEqual(ALL);
  });

  it('allows the waitlist file fetch only', async () => {
    expect(await banned(NETWORK_EXCEPTION)).toEqual({ globals: ['EventSource', 'WebSocket', 'XMLHttpRequest'], props: ['navigator.sendBeacon'] });
  });

  it('keeps the waitlist file out of the app, the checklist and the letters', () => {
    const code = [...files('web/src'), ...files('web/start'), ...files('web/help')].filter(
      (f) => /\.(tsx?|html)$/.test(f) && !/\.test\.tsx?$/.test(f),
    );
    for (const file of code) expect(readFileSync(join(root, file), 'utf8'), file).not.toMatch(/waitlist/i);
    // Only the home page loads it.
    const pages = files('web').filter((f) => f.endsWith('.html') && !f.startsWith('web/dist') && !f.includes('node_modules'));
    expect(pages.filter((f) => readFileSync(join(root, f), 'utf8').includes('src="/waitlist.js"'))).toEqual(['web/index.html']);
  });

  it('keeps the payload to email, consent and the honeypot', () => {
    const code = readFileSync(join(root, NETWORK_EXCEPTION), 'utf8');
    expect(code.match(/JSON\.stringify\(\{[^}]*\}\)/g)).toEqual([
      'JSON.stringify({ email: email.value.trim(), consent: consent.checked, website: website.value })',
    ]);
  });
});
