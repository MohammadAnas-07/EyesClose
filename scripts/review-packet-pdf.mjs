// Turns docs/REVIEW_PACKET.md into docs/REVIEW_PACKET.pdf for a reviewer: A4, one block per claim, page numbers.
// Usage: npm run review-packet:pdf   (run `npm run review-packet` first so the packet is current)
// Renders in headless Chrome, like scripts/make-images.mjs. Set CHROME=/path/to/chrome to pick one.
// The PDF is generated, so it is in .gitignore. It holds only what the packet holds.
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const root = fileURLToPath(new URL('..', import.meta.url));
const mdPath = join(root, 'docs', 'REVIEW_PACKET.md');
const pdfPath = join(root, 'docs', 'REVIEW_PACKET.pdf');

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const dir = join(homedir(), '.agent-browser', 'browsers');
  for (const version of existsSync(dir) ? readdirSync(dir).sort().reverse() : []) {
    for (const exe of ['chrome.exe', 'chrome', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) {
      if (existsSync(join(dir, version, exe))) return join(dir, version, exe);
    }
  }
  throw new Error('No Chrome found. Set CHROME=/path/to/chrome.');
}

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
/** Inline markdown we use: **bold**, `code`, and bare https links (printed in full so they work on paper). */
const inline = (s) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/https:\/\/[^\s<)|]+[^\s<)|.,;]/g, (u) => `<a href="${u}">${u}</a>`);
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replaceAll('\\|', '|'));

const md = readFileSync(mdPath, 'utf8').replaceAll('\r\n', '\n');
const lines = md.split('\n');
// Step titles listed under "## Partly covered", so their claim blocks get the label too.
const partlyStart = lines.indexOf('## Partly covered');
const partly = lines
  .slice(partlyStart + 1, lines.findIndex((l, i) => i > partlyStart && l.startsWith('## ')))
  .map((l) => /^- Checklist: (.+?)\. /.exec(l)?.[1])
  .filter(Boolean);
const counts = /The checklist has[\s\S]*?"Source needed"\./.exec(md)?.[0].replace(/\s+/g, ' ') ?? '';

const out = [];
let section = '';
let para = [];
const flush = () => para.length && (out.push(`<p>${inline(para.join(' '))}</p>`), (para = []));
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (/^#{1,3} /.test(line)) {
    flush();
    const level = line.indexOf(' ');
    if (level === 1) continue; // the title is on the cover block
    section = line.slice(level + 1);
    out.push(`<h${level}>${inline(section)}</h${level}>`);
  } else if (line.startsWith('| Where')) {
    flush();
    i++; // skip the | --- | row
    while (lines[i + 1]?.startsWith('|')) {
      const [where, claim, source, checked, says] = cells(lines[++i]);
      const label = partly.some((t) => where === `Checklist: ${t}`) ? '<p class="label">PARTLY COVERED</p>' : '';
      out.push(`<div class="card"><h4>${inline(where)}</h4>${label}
        <p><b>${where.startsWith('Letter:') ? 'About the letter' : 'From the official page'}:</b> ${inline(claim)}</p>
        <p><b>Source:</b> ${inline(source)}</p>
        <p><b>Checked:</b> ${esc(checked)}</p>
        <p><b>What the source says:</b> ${inline(says)}</p></div>`);
    }
  } else if (/^(- |\d+\. )/.test(line)) {
    flush();
    const text = line.replace(/^(- |\d+\. )/, '');
    const label = section === 'Partly covered' ? 'PARTLY COVERED: ' : section === 'Source needed' ? 'SOURCE NEEDED: ' : '';
    out.push(`<div class="item">${label && `<b class="label">${label}</b>`}${inline(text)}</div>`);
  } else if (line.trim() === '') flush();
  else if (i > 0 && !line.startsWith('This file is made by')) para.push(line);
}
flush();

const generated = new Date().toISOString().slice(0, 10);
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>EyesClose: review packet</title>
<style>
  @page { size: A4; margin: 15mm 15mm 18mm; }
  body { font: 11pt/1.45 Arial, Helvetica, sans-serif; color: #000; background: #fff; margin: 0; }
  h1 { font-size: 20pt; margin: 0 0 4pt; } h2 { font-size: 15pt; margin: 18pt 0 6pt; break-after: avoid; }
  h3 { font-size: 13pt; margin: 14pt 0 6pt; break-after: avoid; } h4 { font-size: 11pt; margin: 0 0 4pt; }
  p { margin: 0 0 6pt; } a { color: #000; overflow-wrap: anywhere; } code { font-family: monospace; }
  .card, .item, .box { break-inside: avoid; border: 1pt solid #000; padding: 6pt 8pt; margin: 0 0 6pt; }
  .item { border-width: 0 0 0 2pt; } .label { font-weight: bold; letter-spacing: 0.5pt; }
  .box p:last-child { margin: 0; }
</style>
<h1>EyesClose: review packet</h1>
<p>Generated ${generated}. ${inline(counts)}</p>
<div class="box"><p><b>For the reviewer:</b> Please compare each claim with its source link. Write the step name next to each comment. Say 'not sure' if you are not sure.</p></div>
<div class="box"><h4>How to read this</h4>
<p><b>From the official page:</b> what the linked official page says, in our own plain words.</p>
<p><b>Our suggestion:</b> our own advice. It is not from an official page.</p>
<p><b>PARTLY COVERED:</b> the source covers only part of the step. <b>SOURCE NEEDED:</b> we did not find an official page.</p>
<p>Nothing here has been checked by a professional yet.</p></div>
${out.join('\n')}
</html>`;

const tmp = mkdtempSync(join(tmpdir(), 'eyesclose-packet-'));
try {
  const htmlFile = join(tmp, 'packet.html');
  const rawPdf = join(tmp, 'packet.pdf');
  writeFileSync(htmlFile, html);
  await promisify(execFile)(findChrome(), [
    '--headless=new',
    '--disable-gpu',
    `--user-data-dir=${join(tmp, 'profile')}`,
    '--no-pdf-header-footer',
    `--print-to-pdf=${rawPdf}`,
    pathToFileURL(htmlFile).href,
  ]);
  // Chrome's command line cannot add "Page X of Y", so stamp it with pdf-lib.
  const doc = await PDFDocument.load(readFileSync(rawPdf));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const text = `Page ${i + 1} of ${pages.length}`;
    page.drawText(text, { x: (page.getWidth() - font.widthOfTextAtSize(text, 9)) / 2, y: 22, size: 9, font, color: rgb(0, 0, 0) });
  });
  const bytes = await doc.save();
  if (pages.length === 0 || bytes.length < 1000) throw new Error('The PDF came out empty.');
  writeFileSync(pdfPath, bytes);
  console.log(`Wrote docs/REVIEW_PACKET.pdf: ${pages.length} pages, ${Math.round(bytes.length / 1024)} KB`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
