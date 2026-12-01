// Checks that every source link in content/ still opens, and writes docs/SOURCE_HEALTH.md.
// Usage: npm run check-sources
// Runs on a developer machine only. Not part of `npm run check`, not run in CI, never runs in the browser.
// It changes no content and no dates. One request at a time, with a pause, and a User-Agent that says what it is.
// A blocked, refused or timed-out link is logged as "could not open", never as dead. It does not try to get past
// a block, captcha or login.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { sourceUses } from './review-packet.mjs';

const out = new URL('../docs/SOURCE_HEALTH.md', import.meta.url);
const MARKER = '<!-- Everything below this line is written by hand. check-sources keeps it. -->';
const USER_AGENT = 'EyesClose-source-check/1.0 (checks that official source links in an open-source guide still open)';
const PAUSE_MS = 2000;
const TIMEOUT_MS = 30000;
// Status codes that mean the site refused an automated request, not that the page is gone.
const BLOCKED = new Set([401, 403, 405, 406, 429, 451, 503]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cell = (s) => String(s ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ');
const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

async function check(url) {
  try {
    const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en-IN,en;q=0.9' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const type = res.headers.get('content-type') ?? '';
    const body = type.includes('html') ? await res.text() : '';
    await res.body?.cancel().catch(() => {});
    const raw = type.includes('pdf') ? '(PDF file)' : decode(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    // Docs are English only (rules.md), so a title in another script is not copied in.
    const title = /^[\x20-\x7E–—‘’]*$/.test(raw) ? raw : '(title not in English)';
    const a = new URL(url);
    const b = new URL(res.url);
    const moved = a.host !== b.host ? 'different host' : a.pathname.replace(/\/$/, '') !== b.pathname.replace(/\/$/, '') ? 'different path' : 'no';
    const result = res.ok ? 'opened' : BLOCKED.has(res.status) ? 'could not open' : 'failed';
    return { status: res.status, final: res.url, moved, title, result };
  } catch (e) {
    return { status: e.name === 'TimeoutError' ? 'timed out' : `no answer (${e.cause?.code ?? e.message})`, final: '', moved: '', title: '', result: 'could not open' };
  }
}

// Titles from the last run, so a changed title is flagged.
const previous = existsSync(out) ? readFileSync(out, 'utf8').replaceAll('\r\n', '\n') : '';
// Cells are split on pipes that are not escaped, because many titles contain an escaped pipe.
const parseRows = (text) =>
  text
    .split(MARKER)[0]
    .split('\n')
    .filter((l) => l.startsWith('| https:'))
    .map((l) => l.slice(2, -2).split(/ (?<!\\)\| /));
const oldTitle = new Map(parseRows(previous).map((c) => [c[0], c[5].replaceAll('\\|', '|')]));

const uses = sourceUses();
const urls = [...new Set(uses.map((u) => u.url))].sort();
const today = new Date().toISOString().slice(0, 10);
const rows = [];
for (const [n, url] of urls.entries()) {
  if (n > 0) await sleep(PAUSE_MS);
  const r = await check(url);
  const was = oldTitle.get(url);
  const titleChanged = was !== undefined && r.title !== '' && was !== '' && was !== r.title ? `yes (was: ${was})` : 'no';
  const where = uses.filter((u) => u.url === url).map((u) => u.where).join('; ');
  rows.push(`| ${url} | ${cell(where)} | ${cell(r.status)} | ${cell(r.final)} | ${cell(r.moved)} | ${cell(r.title)} | ${cell(titleChanged)} | ${r.result} |`);
  console.log(`${n + 1}/${urls.length} ${r.result} ${r.status} ${url}`);
}

const kept = previous.includes(MARKER) ? previous.split(MARKER)[1] : '\n';
writeFileSync(
  out,
  `# Source health

Made by \`npm run check-sources\` on ${today}. The table is rewritten on every run. It records what each source link
returned to an automated request. It changes no content and no "checked on" dates.

"could not open" means the site refused, blocked or did not answer an automated request. It does not mean the page
is gone. A person must open those pages in a browser. "moved" says if the link ended on a different host or path.

| URL | Used by | HTTP status | Final URL | Moved | Page title | Title changed | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

${MARKER}${kept}`,
);
console.log('Wrote docs/SOURCE_HEALTH.md');
