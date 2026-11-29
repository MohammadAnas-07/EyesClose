// Makes the share image and the favicon fallbacks in web/public/ from their sources:
//   scripts/share-image.html -> web/public/og-image.png (1200 by 630)
//   web/public/favicon.svg   -> web/public/apple-touch-icon.png (180) and web/public/favicon.ico (32, PNG inside)
// It renders them in headless Chrome. Not part of the build; run it again after changing a source:
//   CHROME=/path/to/chrome node scripts/make-images.mjs
// Without CHROME it uses the Chrome that agent-browser installed (~/.agent-browser/browsers).
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'web', 'public');

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = join(homedir(), '.agent-browser', 'browsers');
  for (const v of existsSync(dir) ? readdirSync(dir).sort().reverse() : []) {
    for (const name of ['chrome.exe', 'chrome', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) {
      if (existsSync(join(dir, v, name))) return join(dir, v, name);
    }
  }
  throw new Error('No Chrome found. Set CHROME to a Chrome or Chromium binary.');
}

// Served over http, not file://, so Chrome loads the font file.
const types = { '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const icon = /^\/icon\/(\d+)$/.exec(url.pathname);
  if (icon) {
    res.setHeader('Content-Type', 'text/html');
    return res.end(`<!doctype html><body style="margin:0"><img src="/web/public/favicon.svg" width="${icon[1]}" height="${icon[1]}" style="display:block">`);
  }
  const file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root) || !existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const chrome = findChrome();
const profile = mkdtempSync(join(tmpdir(), 'eyesclose-images-'));

/** A PNG's width and height, from its IHDR chunk. */
const sizeOf = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

// Async, so this process's server can answer Chrome while it renders.
async function shoot(path, width, height) {
  const file = join(profile, `shot-${width}x${height}.png`);
  await promisify(execFile)(chrome, [
    '--headless',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=00000000',
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    '--virtual-time-budget=3000',
    `--screenshot=${file}`,
    base + path,
  ], { timeout: 60_000 });
  const png = readFileSync(file);
  const [w, h] = sizeOf(png);
  if (w !== width || h !== height) throw new Error(`${path}: got ${w} by ${h}, expected ${width} by ${height}`);
  return png;
}

/** An .ico file holding one PNG image (supported by every current browser). */
function ico(png) {
  const [w, h] = sizeOf(png);
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); // type: icon
  head.writeUInt16LE(1, 4); // one image
  head.writeUInt8(w % 256, 6);
  head.writeUInt8(h % 256, 7);
  head.writeUInt16LE(1, 10); // colour planes
  head.writeUInt16LE(32, 12); // bits per pixel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18); // image data starts after this header
  return Buffer.concat([head, png]);
}

try {
  writeFileSync(join(out, 'og-image.png'), await shoot('/scripts/share-image.html', 1200, 630));
  writeFileSync(join(out, 'apple-touch-icon.png'), await shoot('/icon/180', 180, 180));
  writeFileSync(join(out, 'favicon.ico'), ico(await shoot('/icon/32', 32, 32)));
  for (const f of ['og-image.png', 'apple-touch-icon.png', 'favicon.ico', 'favicon.svg'])
    console.log(`${f}: ${readFileSync(join(out, f)).length} bytes`);
} finally {
  server.close();
  rmSync(profile, { recursive: true, force: true });
}
