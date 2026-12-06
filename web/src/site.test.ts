// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, createServer, preview, type PreviewServer } from 'vite';
import { LEAVE_RESULTS, PAGES, STEP_COUNTS } from '../vite.config';
import { hasSource } from './features/form/checklist';
import { checklistItems } from './features/form/content';
import { letters } from './features/letters/content';
import { letterPreview } from './features/letters/preview';

// Builds the site and serves it with `vite preview`, which uses the same headers and rewrites as vercel.json.
const root = fileURLToPath(new URL('..', import.meta.url));
const configFile = resolve(root, 'vite.config.ts');
let outDir: string;
let server: PreviewServer;
let base: string;

beforeAll(async () => {
  // Share tags must be absolute https URLs. Locally SITE_URL falls back to http://localhost, so set it here.
  process.env.SITE_URL = 'https://eyesclose.example';
  outDir = mkdtempSync(join(tmpdir(), 'eyesclose-site-'));
  await build({ root, configFile, logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  server = await preview({ root, configFile, logLevel: 'silent', build: { outDir }, preview: { port: 0, open: false } });
  base = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
}, 120_000);

afterAll(async () => {
  await server?.close();
  rmSync(outDir, { recursive: true, force: true });
});

const get = async (path: string) => {
  const res = await fetch(base + path);
  return { status: res.status, csp: res.headers.get('content-security-policy'), body: await res.text() };
};
const title = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1];

/** Every URL the page itself would load: stylesheets, icons, scripts, images, preloads, and url() in its CSS. */
async function loadedUrls(html: string): Promise<string[]> {
  const urls = [
    ...[...html.matchAll(/<link\b[^>]*\brel="(?:stylesheet|icon|preload|modulepreload|manifest)"[^>]*\bhref="([^"]+)"/g)].map((m) => m[1]!),
    ...[...html.matchAll(/<(?:script|img|source|iframe)\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]!),
  ];
  for (const css of urls.filter((u) => u.endsWith('.css'))) {
    const text = await (await fetch(base + css)).text();
    urls.push(...[...text.matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]!));
  }
  return urls;
}

describe('the built site', () => {
  it('serves the landing page at / with only our menu and waitlist scripts and the production CSP', async () => {
    const page = await get('/');
    expect(page.status).toBe(200);
    expect(title(page.body)).toMatch(/^EyesClose: what to close after someone dies/);
    expect(page.body.match(/<script[^>]*>/gi)).toEqual(['<script src="/menu.js" defer>', '<script src="/waitlist.js" defer>']);
    expect(page.body).toContain('<script src="/menu.js" defer></script>');
    expect(page.csp).toContain("form-action 'none'");
    expect(page.csp).toContain("default-src 'none'");
    expect(page.csp).toContain("script-src 'self';");
  });

  it('serves menu.js from our origin, small, and unable to read storage or send anything', async () => {
    const res = await fetch(`${base}/menu.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/javascript/);
    const code = await res.text();
    expect(code.split('\n').length).toBeLessThan(25);
    expect(code).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|cookie|innerHTML|import\(|\.value\b|location/);
  });

  it('serves waitlist.js from our origin, small, posting only to /api/waitlist and reading no storage', async () => {
    const res = await fetch(`${base}/waitlist.js`);
    expect(res.status).toBe(200);
    const code = await res.text();
    expect(code.split('\n').length).toBeLessThan(140);
    expect(code.match(/fetch\(/g)).toEqual(['fetch(']);
    expect(code).toContain("fetch('/api/waitlist', {");
    expect(code).not.toMatch(/XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|cookie|innerHTML|import\(|location|https?:/);
  });

  it('serves /leave and its result pages as plain HTML with no script, and lets only them post a form', async () => {
    for (const path of ['/leave', ...LEAVE_RESULTS]) {
      const page = await get(path);
      expect(page.status, path).toBe(200);
      expect(page.body, path).not.toMatch(/<script/i);
      expect(page.body, path).toContain('<meta name="robots" content="noindex" />');
      expect(page.csp, path).toContain("form-action 'self'");
      if (path !== '/leave/done') {
        expect(page.body.match(/<form[^>]*>/g), path).toEqual(['<form method="post" action="/api/leave" class="flex flex-col gap-5">']);
        expect([...page.body.matchAll(/<input[^>]*name="([^"]+)"/g)].map((m) => m[1]), path).toEqual(['email']);
      }
    }
    expect((await get('/leave')).body).toContain('You will see the same message whether or not the address was on the list');
    expect((await get('/leave/done')).body).toContain('If that address was on the list, it has been deleted.');
  });

  it('says plainly on /data what the waitlist stores, for how long, and how to leave', async () => {
    const body = (await get('/data')).body.replace(/\s+/g, ' ');
    for (const text of [
      'The checklist and the letters send nothing.',
      'your email address, and the time you ticked the box to agree',
      'no name, no answers, no IP address',
      'for as long as you stay on the list',
      'href="/leave"',
      'We do not check that an address is real',
      'we have not sent any emails yet',
      'Supabase',
      'waitlist.js',
      'This page has not been checked by a professional yet.',
    ])
      expect(body).toContain(text);
  });

  it('promises no professional review on any page, only says what is true now', async () => {
    for (const path of ['/', '/help', '/help/no-nominee', '/data', '/leave']) {
      const body = (await get(path)).body.replace(/\s+/g, ' ');
      expect(body, path).not.toMatch(/professional will|will (be )?(review|check)|before launch/i);
      // Only the honest "not yet" labels may say "checked by"; nothing may claim someone reviewed it.
      const claims = body.replace(/(not yet|has not been|nothing here has been) checked by a professional/gi, '');
      expect(claims, path).not.toMatch(/\b(reviewed|checked|verified|approved) by\b/i);
    }
  });

  it('promises no email on any page, form text or the README, only says what is true now', async () => {
    const promise = /we will email|we'll email|when a professional has checked/i;
    for (const path of [...PAGES, ...LEAVE_RESULTS, '/waitlist.js']) {
      const body = (await get(path)).body.replace(/\s+/g, ' ');
      expect(body, path).not.toMatch(promise);
    }
    const readme = readFileSync(resolve(root, '../README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(readme).not.toMatch(promise);
  });

  it('serves /help and each help page as plain HTML with the CSP, and a friendly 404 for unknown slugs', async () => {
    for (const path of ['/help', ...PAGES.filter((p) => p.startsWith('/help/'))]) {
      const page = await get(path);
      expect(page.status, path).toBe(200);
      expect(page.body, path).not.toMatch(/<script/i);
      expect(page.body, path).toMatch(/<meta property="og:title" content="[^"]+"/);
      expect(page.body, path).toContain('This is general information, not legal advice.');
      expect(page.csp).toContain("default-src 'none'");
    }
    expect(PAGES.filter((p) => p.startsWith('/help/'))).toHaveLength(6);
    expect(title((await get('/help/no-nominee')).body)).toBe('If there is no nominee | EyesClose');
    const missing = await get('/help/not-a-real-page');
    expect(missing.status).toBe(404);
    expect(title(missing.body)).toBe('Page not found | EyesClose');
  });

  it('keeps docs/REVIEW_PACKET.md in step with content/', () => {
    expect(() => execFileSync(process.execPath, ['../scripts/review-packet.mjs', '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
  });

  // No network: compares the committed log with the URLs in content/, so a new or changed source cannot go unlogged.
  it('lists every source URL from content/ in docs/SOURCE_HEALTH.md', () => {
    const script = "import('../scripts/review-packet.mjs').then((m) => console.log(JSON.stringify(m.sourceUses().map((u) => u.url))))";
    const urls: string[] = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: root, encoding: 'utf8' }));
    const log = readFileSync(join(root, '../docs/SOURCE_HEALTH.md'), 'utf8');
    const logged = new Set([...log.split('<!--')[0]!.matchAll(/^\| (https:\S+) \|/gm)].map((m) => m[1]!));
    expect(urls.length).toBeGreaterThan(30);
    expect([...new Set(urls)].filter((u) => !logged.has(u))).toEqual([]);
    expect([...logged].filter((u) => !urls.includes(u))).toEqual([]);
  });

  it('keeps npm run check-sources out of npm run check and CI', () => {
    const scripts: Record<string, string> = JSON.parse(readFileSync(join(root, '../package.json'), 'utf8')).scripts;
    expect(scripts['check-sources']).toContain('scripts/check-sources.mjs');
    const steps = (scripts.check ?? '').split('&&').map((s) => s.trim().replace(/^npm run /, ''));
    for (const step of ['check', ...steps]) expect(scripts[step] ?? '').not.toContain('check-sources');
    expect(readFileSync(join(root, '../.github/workflows/ci.yml'), 'utf8')).not.toContain('check-sources');
  });

  it('has a main nav, a CSS-only phone menu, and a footer with the year and the legal line', async () => {
    const body = (await get('/')).body;
    expect(body).toMatch(/<nav aria-label="Main"[\s\S]*href="\/start"[\s\S]*<details class="nav-menu/);
    expect(body).not.toMatch(/\son[a-z]+=|style=/i);
    const footer = /<footer[\s\S]*<\/footer>/.exec(body)![0];
    expect(footer).toContain('This is general information, not legal advice.');
    expect(footer).toContain(`&copy; ${new Date().getFullYear()} EyesClose`);
    expect(footer).toContain('href="/data"');
    expect(footer).not.toMatch(/@|mailto:|tel:/);
  });

  it('points every in-page link at a section that exists', async () => {
    const body = (await get('/')).body;
    const anchors = new Set([...body.matchAll(/href="#([\w-]+)"/g)].map((m) => m[1]!));
    expect(anchors).toEqual(new Set(['main', 'how', 'today', 'harder', 'faq']));
    expect(body).toContain('href="/help"');
    for (const id of anchors) expect(body, id).toContain(`id="${id}"`);
  });

  it('says plainly that nothing is checked yet, without naming a lawyer or CA or saying anyone is on it', async () => {
    const home = (await get('/')).body.replace(/\s+/g, ' ');
    expect(home).toContain('Nothing here has been checked by a professional yet.');
    expect(home).not.toMatch(/lawyer and a chartered|chartered accountant|working on it/i);
  });

  it('takes the full, partial and missing source counts on the home and data pages from content/checklist', async () => {
    const sourced = checklistItems.filter(hasSource);
    const partial = sourced.filter((i) => i.partialCoverage).length;
    const full = sourced.length - partial;
    const none = checklistItems.length - sourced.length;
    expect(STEP_COUNTS).toEqual({ total: checklistItems.length, full, partial, none });
    expect(partial).toBeGreaterThan(0);
    const home = (await get('/')).body.replace(/\s+/g, ' ');
    expect(home).toContain(`A checklist built from ${checklistItems.length} possible steps.`);
    expect(home).toContain(`${full} of those steps link to the official page`);
    expect(home).toContain(`${partial} more link to a page that covers only part of the step`);
    expect(home).toContain(`For the other ${none} we have not found an official page yet`);
    const data = (await get('/data')).body.replace(/\s+/g, ' ');
    expect(data).toContain(`${full} checklist steps link to an official page`);
    expect(data).toContain(`${partial} more link to a page that covers only part of the step, and ${none} have no source yet.`);
    for (const body of [home, data]) expect(body).not.toMatch(/%STEPS_/);
  });

  it('never says things can wait, and does not tie answers to a phone', async () => {
    for (const path of ['/', '/help', '/help/no-nominee', '/data']) {
      const body = (await get(path)).body;
      expect(body, path).not.toMatch(/can wait|no hurry|go slowly/i);
      expect(body, path).not.toMatch(/(stay|stays|made|saved) (on|in) (your|this) phone|on your phone/i);
    }
    // The description and share tags of every page, including /start, whose app text is not in its HTML.
    for (const path of [...PAGES, '/does-not-exist']) {
      const body = (await get(path)).body;
      const tags = [...body.matchAll(/<meta (?:name="description"|property="og:description"|name="twitter:description") content="([^"]*)"/g)];
      if (path !== '/does-not-exist') expect(tags.length, path).toBe(3);
      for (const [, text] of tags) expect(text, path).not.toMatch(/(stay|stays|made|saved) (on|in) (your|this) phone|on your phone/i);
    }
    const home = (await get('/')).body;
    expect(home).not.toContain('a locked phone');
    expect(home).toContain('such as no death certificate yet, no nominee, a joint account, or a death abroad.');
    expect(home).toContain('Start with the steps for the first 7 days.');
  });

  it('shows six harder-situation cards on the home page, one per help page, each a real page', async () => {
    const body = (await get('/')).body;
    const section = /<section aria-labelledby="harder"[\s\S]*?<\/section>/.exec(body)![0];
    const cards = [...section.matchAll(/<a href="(\/help\/[a-z0-9-]+)" class="card-link/g)].map((m) => m[1]!);
    expect(cards).toEqual(PAGES.filter((p) => p.startsWith('/help/')));
    for (const card of cards) expect((await get(card)).status, card).toBe(200);
  });

  it('shows a sample of the bank letter, built from its content file, labelled and captioned, with nothing to type into', async () => {
    const body = (await get('/')).body;
    const section = /<section aria-labelledby="letter"[\s\S]*?<\/section>/.exec(body)![0];
    const bank = letters.find((l) => l.id === 'bank-covering-letter')!;
    expect(section).toContain(letterPreview(bank));
    expect(section).toContain('<p class="sheet-label">Sample</p>');
    expect(section).toMatch(/<figure[\s\S]*<figcaption[^>]*>Sample: the covering letter for a bank\. Blank lines are left for you to fill in by hand\.<\/figcaption>\s*<\/figure>/);
    expect(section).not.toMatch(/<input|<textarea|<select|<button|contenteditable|tabindex|<a\b/i);
    // It sits after "What you get today" and before "If your situation is harder".
    expect(body.indexOf('id="today"')).toBeLessThan(body.indexOf('id="letter"'));
    expect(body.indexOf('id="letter"')).toBeLessThan(body.indexOf('id="harder"'));
  });

  it('gives each "How it works" step a decorative inline icon with no outside references', async () => {
    const body = (await get('/')).body;
    const section = /<section aria-labelledby="how"[\s\S]*?<\/section>/.exec(body)![0];
    const icons = [...section.matchAll(/<span class="step-icon">(<svg[\s\S]*?<\/svg>)<\/span>/g)].map((m) => m[1]!);
    expect(icons).toHaveLength(3);
    for (const svg of icons) {
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('stroke="currentColor"');
      expect(svg).toContain('stroke-width="1.5"');
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).not.toMatch(/href|url\(|#[0-9a-f]{3,6}\b|<image|<use/i);
    }
  });

  it('has a native FAQ: five <details name="faq"> rows, summary first, no script needed', async () => {
    const body = (await get('/')).body;
    const rows = [...body.matchAll(/<details name="faq" class="faq-item">\s*<summary>/g)];
    expect(rows).toHaveLength(5);
    // The only scripts on the page are the menu and waitlist files, which have nothing to do with the FAQ.
    expect(body.match(/<script[^>]*>/gi)).toEqual(['<script src="/menu.js" defer>', '<script src="/waitlist.js" defer>']);
  });

  it('gives /, /help, a help page and /data the black footer with every help page, and no inline styles or handlers', async () => {
    for (const path of ['/', '/help', '/help/no-nominee', '/data']) {
      const body = (await get(path)).body;
      const footer = /<footer class="site-footer[\s\S]*<\/footer>/.exec(body)?.[0];
      expect(footer, path).toBeDefined();
      for (const href of ['/start', '/#how', '/#today', '/#faq', '/help', '/data', ...PAGES.filter((p) => p.startsWith('/help/'))])
        expect(footer, `${path} ${href}`).toContain(`href="${href}"`);
      expect(footer).toContain('This is general information, not legal advice.');
      expect(footer).not.toMatch(/mailto:|tel:|@/);
      expect(body, path).not.toMatch(/\sstyle=|\son[a-z]+=/i);
      expect(body, path).not.toContain('<!--site-footer-->');
    }
  });

  it('makes every page load only files from our own origin', async () => {
    for (const path of [...PAGES, ...LEAVE_RESULTS, '/does-not-exist']) {
      const urls = await loadedUrls((await get(path)).body);
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) expect(url, `${path} loads ${url}`).toMatch(/^(\/(?!\/)|\.\/|data:)/);
    }
  });

  it('loads the app at /start and anything under it', async () => {
    for (const path of ['/start', '/start/', '/start/some/old/link']) {
      const page = await get(path);
      expect(page.status, path).toBe(200);
      expect(page.body).toContain('<div id="root"></div>');
      expect(page.body).toMatch(/<script type="module" crossorigin src="\/assets\/start-[\w-]+\.js"><\/script>/);
    }
  });

  it('shows the calm 404 page, with the security headers, for unknown paths', async () => {
    const page = await get('/does-not-exist');
    expect(page.status).toBe(404);
    expect(title(page.body)).toBe('Page not found | EyesClose');
    expect(page.body).toContain('href="/"');
    expect(page.csp).toContain("default-src 'none'");
  });

  it('has a data page, robots.txt, a sitemap of the real pages and a share image', async () => {
    expect((await get('/data')).status).toBe(200);
    expect((await get('/robots.txt')).body).toBe('User-agent: *\nAllow: /\n\nSitemap: https://eyesclose.example/sitemap.xml\n');
    // Every page we list is in the sitemap unless it is marked noindex, and every sitemap URL is a real page.
    const locs = [...(await get('/sitemap.xml')).body.matchAll(/<loc>https:\/\/eyesclose\.example([^<]*)<\/loc>/g)].map((m) => m[1]!);
    const indexed: string[] = [];
    for (const path of PAGES) if (!(await get(path)).body.includes('<meta name="robots" content="noindex" />')) indexed.push(path);
    expect(locs).toEqual(indexed);
    expect(locs).not.toContain('/leave');
    for (const path of locs) expect((await get(path)).status, path).toBe(200);
    expect((await fetch(`${base}/og-image.png`)).headers.get('content-type')).toBe('image/png');
  });

  it('keeps every page title at 30 to 60 characters and every description at 70 to 160', async () => {
    const text = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    for (const path of PAGES) {
      const body = (await get(path)).body;
      const t = text(title(body)!);
      const d = text(/<meta name="description" content="([^"]*)"/.exec(body)![1]!);
      expect(t.length, `${path}: ${t}`).toBeGreaterThanOrEqual(30);
      expect(t.length, `${path}: ${t}`).toBeLessThanOrEqual(60);
      expect(d.length, `${path}: ${d}`).toBeGreaterThanOrEqual(70);
      expect(d.length, `${path}: ${d}`).toBeLessThanOrEqual(160);
    }
  });

  it('gives every page the favicon links, and every real page the share image tags with an absolute https URL', async () => {
    for (const path of [...PAGES, '/does-not-exist']) {
      const head = /<head>[\s\S]*<\/head>/.exec((await get(path)).body)![0];
      expect(head, path).toContain('<link rel="icon" href="/favicon.ico" sizes="32x32" />');
      expect(head, path).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />');
      expect(head, path).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />');
      expect(head, path).not.toContain('href="data:,"');
      if (path === '/does-not-exist') continue;
      expect(head, path).toContain('<meta property="og:image" content="https://eyesclose.example/og-image.png" />');
      expect(head, path).toContain('<meta property="og:image:width" content="1200" />');
      expect(head, path).toContain('<meta property="og:image:height" content="630" />');
      expect(head, path).toMatch(/<meta property="og:image:alt" content="EyesClose\. [^"]+" \/>/);
      expect(head, path).toMatch(/<meta property="og:title" content="[^"]+" \/>/);
      expect(head, path).toMatch(/<meta property="og:description" content="[^"]+" \/>/);
      expect(head, path).toContain('<meta name="twitter:card" content="summary_large_image" />');
    }
  });

  it('serves the share image at 1200 by 630 under 150 KB, and the favicons at their sizes', async () => {
    const png = async (path: string) => {
      const res = await fetch(base + path);
      expect(res.headers.get('content-type'), path).toBe(path.endsWith('.ico') ? 'image/x-icon' : 'image/png');
      return Buffer.from(await res.arrayBuffer());
    };
    const size = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
    const og = await png('/og-image.png');
    expect(size(og)).toEqual([1200, 630]);
    expect(og.length).toBeLessThan(150 * 1024);
    expect(size(await png('/apple-touch-icon.png'))).toEqual([180, 180]);
    // favicon.ico holds one 32px PNG after a 22-byte header.
    expect(size((await png('/favicon.ico')).subarray(22))).toEqual([32, 32]);
    const svg = await (await fetch(`${base}/favicon.svg`)).text();
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 32 32">/);
    expect(svg).not.toMatch(/<text|<image|href|font/);
  });

  it('has no broken links between our own pages', async () => {
    for (const path of ['/', '/data', '/help', ...PAGES.filter((p) => p.startsWith('/help/')), '/leave', ...LEAVE_RESULTS, '/does-not-exist']) {
      const links = [...(await get(path)).body.matchAll(/<a\b[^>]*\bhref="(\/[^"#]*)"/g)].map((m) => m[1]!);
      for (const link of new Set(links)) expect((await get(link)).status, `${path} -> ${link}`).toBe(200);
    }
  });
});

describe('the dev server (npm run dev)', () => {
  it('serves /start, /data and the help pages without a trailing slash, like production', async () => {
    // Own cache folder and no dependency scan: sharing node_modules/.vite with a running `npm run dev`
    // would make that server serve stale React files (504 "Outdated Optimize Dep").
    const cacheDir = mkdtempSync(join(tmpdir(), 'eyesclose-vite-cache-'));
    const dev = await createServer({
      root,
      configFile,
      cacheDir,
      logLevel: 'silent',
      server: { port: 0, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    await dev.listen();
    try {
      const url = dev.resolvedUrls!.local[0]!.replace(/\/$/, '');
      for (const [path, name] of [
        ['/start', 'Start the checklist | EyesClose'],
        ['/start/some/old/link', 'Start the checklist | EyesClose'],
        ['/data', 'How we handle your data | EyesClose'],
        ['/help', 'Help for harder situations | EyesClose'],
        ['/help/no-nominee', 'If there is no nominee | EyesClose'],
      ]) {
        const res = await fetch(url + path);
        expect(res.status, path).toBe(200);
        expect(title(await res.text()), path).toBe(name);
      }
    } finally {
      await dev.close();
      rmSync(cacheDir, { recursive: true, force: true });
    }
  }, 60_000);
});
