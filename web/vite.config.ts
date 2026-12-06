/// <reference types="vitest/config" />
import { readdirSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { parseHelpPages } from './src/features/help/schema';
import { checklistItemSchema, countSteps } from './src/features/form/checklist';
import {
  CARDS_MARK,
  FOOTER_MARK,
  helpCards,
  helpIndexBody,
  helpIndexHead,
  helpPageBody,
  helpPageHead,
  siteFooter,
} from './src/features/help/render';
import type { Letter } from './src/features/letters/content';
import { letterPreview, PREVIEW_MARK } from './src/features/letters/preview';

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
  rewrites: { source: string; destination: string }[];
}
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as VercelConfig;

/** The headers vercel.json gives a path. Our header sources are plain regular expressions, such as "/((?!leave).*)". */
export function productionHeadersFor(path: string): Record<string, string> {
  const rules = vercel.headers.filter((rule) => new RegExp(`^${rule.source}$`).test(path));
  return Object.fromEntries(rules.flatMap((rule) => rule.headers.map((h) => [h.key, h.value])));
}

/**
 * The public address used in canonical links, share tags, robots.txt and the sitemap.
 * SITE_URL wins; on Vercel the production domain comes from VERCEL_PROJECT_PRODUCTION_URL.
 */
const SITE_URL = (
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:4173')
).replace(/\/$/, '');

/** The help pages, read and checked at build time. A file with a missing source, date or reviewer fails the build. */
const helpDir = new URL('../content/help/', import.meta.url);
export const helpPages = parseHelpPages(
  readdirSync(helpDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(f, helpDir), 'utf8')) as unknown),
);

/** The checklist steps, checked at build time. The home page shows how many link to an official page. */
const checklistDir = new URL('../content/checklist/', import.meta.url);
const checklistItems = readdirSync(checklistDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => checklistItemSchema.parse(JSON.parse(readFileSync(new URL(f, checklistDir), 'utf8'))));
export const STEP_COUNTS = countSteps(checklistItems);

/** The bank covering letter, for the sample on the home page. Its shape is checked by the letter tests. */
const bankLetter = JSON.parse(
  readFileSync(new URL('../content/letters/bank-covering-letter.json', import.meta.url), 'utf8'),
) as Letter;

/** The real pages. The sitemap lists all but /leave. The 404 page is left out on purpose. */
export const PAGES = ['/', '/start', '/data', '/help', ...helpPages.map((p) => `/help/${p.slug}`), '/leave'];
/** The pages /api/leave sends people to. Not in the sitemap. */
export const LEAVE_RESULTS = ['/leave/done', '/leave/check', '/leave/error'];

/** Fills the /help page shells (web/help/index.html and web/help/<slug>/index.html), the shared footer and the home page cards from content/help. */
function helpFiles(): Plugin {
  return {
    name: 'eyesclose-help-pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const match = /^\/help\/(?:([a-z0-9-]+)\/)?index\.html$/.exec(ctx.path);
        if (match) {
          const page = match[1] ? helpPages.find((p) => p.slug === match[1]) : null;
          if (match[1] && !page) throw new Error(`No content/help file for ${ctx.path}`);
          html = html
            .replace('<!--help-head-->', page ? helpPageHead(page) : helpIndexHead())
            .replace('<!--help-body-->', page ? helpPageBody(page) : helpIndexBody(helpPages));
        }
        // Every plain page shares one footer, and the home page lists the help pages, all from content/help.
        // The home page's sample letter comes from content/letters.
        return html
          .replace(FOOTER_MARK, siteFooter(helpPages))
          .replace(CARDS_MARK, helpCards(helpPages))
          .replace(PREVIEW_MARK, letterPreview(bankLetter));
      },
    },
  };
}

function siteFiles(): Plugin {
  return {
    name: 'eyesclose-site-files',
    // Every page gets the favicons (web/public, made by scripts/make-images.mjs) and preloads the one font file,
    // so text does not swap late.
    transformIndexHtml: (html) =>
      html
        .replaceAll('%SITE_URL%', SITE_URL)
        .replaceAll('%YEAR%', String(new Date().getFullYear()))
        .replaceAll('%STEPS_TOTAL%', String(STEP_COUNTS.total))
        .replaceAll('%STEPS_FULL%', String(STEP_COUNTS.full))
        .replaceAll('%STEPS_PARTIAL%', String(STEP_COUNTS.partial))
        .replaceAll('%STEPS_NONE%', String(STEP_COUNTS.none))
        .replace(
          '</head>',
          `  <link rel="icon" href="/favicon.ico" sizes="32x32" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preload" href="/fonts/host-grotesk.woff2" as="font" type="font/woff2" crossorigin />
  </head>`,
        ),
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      });
      // /leave is marked noindex, so it stays out of the sitemap.
      const urls = PAGES.filter((p) => p !== '/leave').map((p) => `  <url><loc>${SITE_URL}${p === '/' ? '/' : p}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
    },
  };
}

/** Matches the two rewrite shapes vercel.json uses: an exact path, or a prefix ending in "/:path*". */
function rewriteFor(url: string): string | null {
  const path = url.split('?')[0]!;
  for (const r of vercel.rewrites) {
    const prefix = r.source.endsWith('/:path*') ? r.source.slice(0, -'/:path*'.length) : null;
    if (path === r.source || (prefix !== null && (path === prefix || path.startsWith(`${prefix}/`)))) return r.destination;
  }
  return null;
}

/**
 * Runs the server functions (api/*.ts on Vercel) on the same origin, so the waitlist works in `npm run dev` and
 * `vite preview`. Loaded only when a request comes in, so the database driver never enters the web build.
 */
async function apiFunction(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const path = req.url?.split('?')[0];
  const name = path === '/api/waitlist' ? 'join' : path === '/api/leave' ? 'leave' : null;
  if (!name) return false;
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end();
    return true;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
  const { handlers } = await import('../server/src/app');
  const response = await handlers[name](
    new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers, body: Buffer.concat(chunks) }),
  );
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
  return true;
}

/**
 * `vite preview` routes like Vercel: the same rewrites, and 404.html for anything else.
 * The dev server gets the same rewrites (not the CSP, which would block Vite's dev scripts), so /start, /data
 * and /help work in `npm run dev` too.
 */
function vercelRouting(): Plugin {
  return {
    name: 'eyesclose-vercel-routing',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        apiFunction(req, res).then((handled) => handled || next(), next);
      });
      server.middlewares.use((req, _res, next) => {
        const target = rewriteFor(req.url ?? '/');
        if (target) req.url = target;
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        apiFunction(req, res).then((handled) => handled || next(), next);
      });
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '/';
        for (const [key, value] of Object.entries(productionHeadersFor(path))) res.setHeader(key, value);
        const target = rewriteFor(path);
        // Like Vercel: rewrites first, then a folder's index.html.
        if (target) req.url = target;
        else if (path.endsWith('/')) req.url = `${path}index.html`;
        next();
      });
      return () => {
        server.middlewares.use((_req, res) => {
          const notFound = readFileSync(resolve(server.config.root, server.config.build.outDir, '404.html'));
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(notFound);
        });
      };
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), helpFiles(), siteFiles(), vercelRouting()],
  appType: 'mpa',
  build: {
    target: 'es2020',
    sourcemap: false,
    rollupOptions: {
      // The landing, data, help and 404 pages are plain HTML and CSS. Only /start loads the app's JavaScript.
      input: {
        landing: resolve(import.meta.dirname, 'index.html'),
        start: resolve(import.meta.dirname, 'start/index.html'),
        data: resolve(import.meta.dirname, 'data/index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
        help: resolve(import.meta.dirname, 'help/index.html'),
        ...Object.fromEntries(helpPages.map((p) => [`help-${p.slug}`, resolve(import.meta.dirname, 'help', p.slug, 'index.html')])),
        ...Object.fromEntries(['/leave', ...LEAVE_RESULTS].map((p) => [p.slice(1).replace('/', '-'), resolve(import.meta.dirname, `${p.slice(1)}/index.html`)])),
      },
    },
  },
  // Checklist and letter content lives in ../content and is bundled at build time.
  server: { fs: { allow: ['..'] } },
  // `vite preview` sends the same security headers as production (vercel.json, per path, in vercelRouting above),
  // so the CSP is tested locally.
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
  },
});
