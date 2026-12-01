import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Answers } from '../form/answers';
import { helpPages, helpRowsFor } from './content';
import { helpIndexBody, helpPageBody, longDate } from './render';
import { lastCheckedOf, parseHelpPages } from './schema';

// Tests run from web/, so the repo root is one level up.
const repo = (p: string) => resolve(process.cwd(), '..', p);
const raw = readdirSync(repo('content/help')).map((f) => JSON.parse(readFileSync(repo(`content/help/${f}`), 'utf8')) as Record<string, unknown>);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const base: Answers = {
  name: '',
  relationship: 'son',
  deathCertificate: 'yes',
  banks: ['sbi'],
  jointAccount: 'no',
  nominee: 'yes',
  will: 'yes',
  mobile: ['vi'],
  upi: ['none'],
  work: ['neither'],
  lifeInsurance: 'no',
  healthInsurance: 'no',
  vehicleInsurance: 'no',
  loans: 'no',
  emailSocial: 'no',
  subscriptions: 'no',
  crypto: 'no',
};
const order = (over: Partial<Answers>) => helpRowsFor({ ...base, ...over }).map((r) => `${r.relevant ? '*' : ''}${r.page.slug}`);

describe('help content', () => {
  it('has the six pages, in order', () => {
    expect(helpPages.map((p) => p.slug)).toEqual([
      'no-death-certificate',
      'no-nominee',
      'legal-heir-and-succession',
      'joint-account',
      'death-abroad',
      'police-case',
    ]);
  });

  it('gives every claim a source, a date checked and verifiedBy, and fails when one is missing', () => {
    for (const page of helpPages) {
      for (const claim of page.official) {
        expect(claim.source, page.slug).toMatch(/^https:\/\//);
        expect(claim.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(claim).toHaveProperty('verifiedBy');
      }
    }
    const one = structuredClone(raw[0]!) as { official: Record<string, unknown>[] };
    for (const key of ['source', 'lastChecked', 'verifiedBy']) {
      const broken = structuredClone(one);
      delete broken.official[0]![key];
      expect(() => parseHelpPages([broken]), key).toThrow();
    }
    expect(() => parseHelpPages([{ ...one, official: [{ ...one.official[0], source: 'http://example.com' }] }])).toThrow();
  });

  it('has no Hindi or Devanagari, and only plain Latin text on screen', () => {
    for (const file of readdirSync(repo('content/help'))) expect(readFileSync(repo(`content/help/${file}`), 'utf8')).not.toMatch(/[ऀ-ॿ]/);
    // Printable ASCII only, once whitespace is removed.
    for (const page of helpPages) expect(helpPageBody(page).replace(/\s/g, '')).toMatch(/^[!-~]*$/);
  });

  it('shows "Not yet checked by a professional" and the date checked on every page', () => {
    for (const page of helpPages) {
      const body = helpPageBody(page);
      expect(body).toContain('Not yet checked by a professional');
      expect(body).toContain(`Sources checked on ${longDate(lastCheckedOf(page))}`);
      expect(body).toContain('This is general information, not legal advice.');
      expect(body).toContain('When to talk to a lawyer');
      expect(body).toContain('Our suggestion, not from an official page');
      expect(body).toContain('href="/start"');
      expect(body).toContain('>Start a new checklist</a>');
      expect(body).toContain('If you came from your checklist, close this tab to go back to it.');
      expect(body).not.toMatch(/Back to your checklist|still open in the other tab/);
    }
    const index = helpIndexBody(helpPages);
    expect(index).toContain('>Start a new checklist</a>');
    expect(index).not.toContain('Back to your checklist');
  });

  it('states late registration as section 13 now reads, and never "at any time"', () => {
    const page = helpPages.find((p) => p.slug === 'no-death-certificate')!;
    const all = page.official.map((c) => c.text).join(' ');
    expect(all).not.toMatch(/at any time/i);
    expect(all).toContain('within 30 days, it is registered on payment of a late fee');
    expect(all).toContain('written permission from the District Registrar');
    expect(all).toContain('Since 1 October 2026');
    expect(all).toContain('Judicial Magistrate of the first class');
    for (const c of page.official.filter((c) => /late fee|District Registrar|Judicial Magistrate/.test(c.text)))
      expect(c.source).toMatch(/egazette\.gov\.in|crsorgi\.gov\.in|censusindia\.gov\.in/);
  });

  it('no content file says it was reviewed, checked, verified or approved by anyone', () => {
    for (const dir of ['help', 'checklist', 'letters'])
      for (const f of readdirSync(repo(`content/${dir}`)))
        expect(readFileSync(repo(`content/${dir}/${f}`), 'utf8'), f).not.toMatch(/\b(reviewed|checked|verified|approved) by\b/i);
  });

  // Exceptions and conditions the source has, which a family could act wrongly without (RBI para 14, BNSS s.194).
  const pageText = (slug: string) => helpPages.find((p) => p.slug === slug)!.official.map((c) => c.text).join(' ');
  it('keeps the survivor exception for closing a joint fixed deposit', () => {
    expect(pageText('joint-account')).toContain('the survivors can close it without the heirs\' consent');
  });
  it('gives the police the condition the law sets, not any unclear death', () => {
    expect(pageText('police-case')).toContain('reasonable suspicion of a crime by someone else');
  });
  it('lists the post-mortem cases, including the seven-year cases, under State rules', () => {
    expect(pageText('police-case')).toMatch(/Under State rules, the police send the body[\s\S]*seven years of her marriage by suicide/);
  });

  it('says the legal heir order is one example, and where the police-case law text comes from', () => {
    const heir = helpPageBody(helpPages.find((p) => p.slug === 'legal-heir-and-succession')!);
    expect(heir).toContain('As one example only: in Puducherry');
    expect(heir).toContain('The Puducherry order is one example from one place.');
    const police = helpPageBody(helpPages.find((p) => p.slug === 'police-case')!);
    expect(police).toContain('as printed in a Delhi Police Academy handbook');
    expect(police).toContain('We could not fetch the official text of the law itself.');
  });

  it('keeps the visible text of each page under about 400 words', () => {
    for (const page of helpPages) {
      const main = /<main[\s\S]*<\/main>/.exec(helpPageBody(page))![0];
      // Closed sections show only their title; an open section counts in full.
      const visible = main.replace(/<details class[\s\S]*?<\/details>/g, (d) => /<summary[\s\S]*?<\/summary>/.exec(d)![0]);
      expect(text(visible).split(' ').length, page.slug).toBeLessThan(450);
    }
  });

  it('escapes content and opens sources without a referrer', () => {
    const page = { ...helpPages[0]!, title: '<script>x</script>' };
    expect(helpPageBody(page)).not.toContain('<script>');
    for (const p of helpPages) {
      for (const a of helpPageBody(p).match(/<a href="https:[^>]+>/g) ?? []) expect(a).toContain('rel="noopener noreferrer"');
    }
  });

  it('lists all six pages on /help', () => {
    const body = helpIndexBody(helpPages);
    for (const p of helpPages) expect(body).toContain(`href="/help/${p.slug}"`);
  });

  it('has a page shell and a Vercel rewrite for every page, and none extra', () => {
    const shells = readdirSync(repo('web/help'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(shells.sort()).toEqual(helpPages.map((p) => p.slug).sort());
    for (const p of helpPages) expect(existsSync(repo(`web/help/${p.slug}/index.html`))).toBe(true);
    const vercel = JSON.parse(readFileSync(repo('vercel.json'), 'utf8')) as { rewrites: { source: string; destination: string }[] };
    const help = vercel.rewrites.filter((r) => r.source.startsWith('/help'));
    expect(help).toEqual([
      { source: '/help', destination: '/help/index.html' },
      ...helpPages.map((p) => ({ source: `/help/${p.slug}`, destination: `/help/${p.slug}/index.html` })),
    ]);
  });
});

describe('"If your situation is harder" order', () => {
  it('no death certificate: that page first', () => {
    expect(order({ deathCertificate: 'not-yet' })[0]).toBe('*no-death-certificate');
    expect(order({ deathCertificate: 'waiting' })[0]).toBe('*no-death-certificate');
  });

  it('joint account: that page first, the rest in order', () => {
    expect(order({ jointAccount: 'yes' })).toEqual([
      '*joint-account',
      'no-death-certificate',
      'no-nominee',
      'legal-heir-and-succession',
      'death-abroad',
      'police-case',
    ]);
  });

  it('several matches keep the content order among themselves', () => {
    expect(order({ jointAccount: 'yes', nominee: 'no', will: 'no', deathCertificate: 'not-yet' }).slice(0, 4)).toEqual([
      '*no-death-certificate',
      '*no-nominee',
      '*legal-heir-and-succession',
      '*joint-account',
    ]);
  });

  it('nothing relevant: all six in content order, none marked', () => {
    expect(order({})).toEqual(helpPages.map((p) => p.slug));
    // "Not sure" is not a clear match.
    expect(order({ jointAccount: 'not-sure', nominee: 'not-sure', will: 'not-sure', deathCertificate: 'not-sure' })).toEqual(
      helpPages.map((p) => p.slug),
    );
  });

  it('death abroad and police case are never pushed up: the form has no question for them', () => {
    expect(Object.keys(base)).not.toEqual(expect.arrayContaining(['abroad']));
    expect(order({ jointAccount: 'yes' }).slice(-2)).toEqual(['death-abroad', 'police-case']);
  });
});

describe('readable help pages', () => {
  const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const words = (t: string) => t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const sentences = (t: string) => [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(t.trim())].length;
  const outside = (el: Element | null) => el !== null && el.closest('details') === null;

  it('keeps "Not yet checked", every source link and "In short" visible with the sections closed', () => {
    for (const page of helpPages) {
      const doc = dom(helpPageBody(page));
      const label = [...doc.querySelectorAll('span')].find((s) => s.textContent === 'Not yet checked by a professional') ?? null;
      expect(outside(label), page.slug).toBe(true);
      for (const c of page.official) {
        const links = [...doc.querySelectorAll(`a[href="${c.source}"]`)];
        expect(links.some(outside), `${page.slug} ${c.source}`).toBe(true);
      }
      const box = doc.getElementById('in-short');
      expect(outside(box)).toBe(true);
      const items = box!.querySelectorAll('li');
      expect(items.length).toBeGreaterThanOrEqual(2);
      expect(items.length).toBeLessThanOrEqual(3);
    }
  });

  it('shows "In short" official points first, then our suggestion, each with its label', () => {
    for (const page of helpPages) {
      const groups = [...dom(helpPageBody(page)).querySelectorAll<HTMLElement>('#in-short [data-from]')];
      const kinds = groups.map((g) => g.dataset.from);
      expect(kinds, page.slug).toEqual(['official', 'suggestion'].filter((k) => page.inShort.some((i) => i.from === k)));
      for (const g of groups) {
        expect(g.querySelector('p')!.textContent).toBe(g.dataset.from === 'official' ? 'From the official page' : 'Our suggestion');
        expect([...g.querySelectorAll('li')].map((li) => li.textContent)).toEqual(page.inShort.filter((i) => i.from === g.dataset.from).map((i) => i.text));
        if (g.dataset.from === 'suggestion') expect(g.className).toContain('border-l-2');
      }
    }
  });

  it('READABLE_MAP_PAGES quotes each "In short" point next to a sentence still word for word on that page', () => {
    const map = readFileSync(repo('docs/READABLE_MAP_PAGES.md'), 'utf8');
    for (const page of helpPages) {
      const section = map.split(`## ${page.slug}\n`)[1]?.split('\n## ')[0];
      expect(section, page.slug).toBeDefined();
      const rows = section!.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| In short') && !l.startsWith('| ---'));
      expect(rows.map((r) => r.slice(2).split(' | ')[0])).toEqual(page.inShort.map((i) => i.text));
      for (const [n, row] of rows.entries()) {
        const [, field, shownAs, quote] = row.slice(2, -2).split(' | ');
        expect(shownAs, row).toBe(page.inShort[n]!.from);
        const pool = field === 'official' ? page.official.map((c) => c.text) : field === 'opening' ? [page.opening] : page.suggestions;
        expect(pool.some((t) => t.includes(quote!)), row).toBe(true);
        if (shownAs === 'official') expect(field, row).toBe('official');
      }
    }
  });

  it('makes the long sections native details, closed, titled by their heading; the lawyer note stays open', () => {
    for (const page of helpPages) {
      const doc = dom(helpPageBody(page));
      const sections = [...doc.querySelectorAll('main details')];
      expect(sections.map((d) => d.querySelector(':scope > summary h2')?.textContent)).toEqual(['What the official sources say', 'What families often do next']);
      for (const d of sections) expect(d.hasAttribute('open')).toBe(false);
      expect(outside(doc.getElementById('lawyer'))).toBe(true);
    }
  });

  it('has no paragraph over 45 words on the help pages, /help and the home page, except a single long sentence', () => {
    const pages = [...helpPages.map(helpPageBody), helpIndexBody(helpPages), readFileSync(repo('web/index.html'), 'utf8')];
    const long: string[] = [];
    for (const html of pages)
      for (const el of dom(html).querySelectorAll('main p, main li:not(:has(p, li))')) {
        const t = (el.textContent ?? '').replace(/\s+/g, ' ');
        if (words(t) > 45 && sentences(t) > 1) long.push(t);
      }
    expect(long).toEqual([]);
  });
});

describe('things that must stay in view', () => {
  const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const inView = (el: Element | null | undefined) => el != null && el.closest('details:not([open])') === null;

  it('points to the late registration rules from "In short" on the death certificate page, right below the box and intro', () => {
    const page = helpPages.find((p) => p.slug === 'no-death-certificate')!;
    const doc = dom(helpPageBody(page));
    const pointer = [...doc.querySelectorAll('#in-short li')].find((li) => li.textContent === 'After 21 days, late registration rules apply. See below.');
    expect(inView(pointer)).toBe(true);
    // "See below": the box, then the short intro, then the closed section that holds the late rules, its title in view.
    const intro = doc.getElementById('in-short')!.nextElementSibling!;
    expect(intro.textContent).toBe(page.opening);
    const next = intro.nextElementSibling!;
    const summary = next.querySelector('details > summary h2');
    expect(summary?.textContent).toBe('What the official sources say');
    // A summary shows even when its own details is closed; nothing around it is closed.
    expect(inView(summary!.closest("details")!.parentElement)).toBe(true);
    const late = [...doc.querySelectorAll('main p')].find((p) => p.textContent?.includes('after 21 days but within 30 days'));
    expect(late?.closest('details')).toBe(next.querySelector('details'));
  });

  it('keeps the waitlist consent line, what we keep and the leave link in view with the details closed', () => {
    const doc = dom(readFileSync(repo('web/index.html'), 'utf8'));
    expect(doc.querySelectorAll('#updates ~ * details, section[aria-labelledby="updates"] details').length).toBeGreaterThan(0);
    expect(inView(doc.querySelector('label[for="waitlist-consent"]'))).toBe(true);
    expect(inView(doc.getElementById('waitlist-consent'))).toBe(true);
    const keep = [...doc.querySelectorAll('p')].find((p) => p.textContent?.includes('We keep only your email address and the time you agreed'));
    expect(inView(keep)).toBe(true);
    expect(inView(doc.querySelector('a[href="/leave"]'))).toBe(true);
  });
});

describe('help page order', () => {
  const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const before = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it('puts "Not yet checked", then "In short", then the intro and the sections; the sources sit open at the end', () => {
    for (const page of helpPages) {
      const doc = dom(helpPageBody(page));
      const label = [...doc.querySelectorAll('main span')].find((s) => s.textContent === 'Not yet checked by a professional')!;
      const box = doc.getElementById('in-short')!;
      const intro = [...doc.querySelectorAll('main p')].find((p) => p.textContent === page.opening)!;
      const firstSection = doc.querySelector('main details')!;
      expect(before(label, box), page.slug).toBe(true);
      expect(before(box, intro), page.slug).toBe(true);
      expect(before(box, firstSection), page.slug).toBe(true);
      const sources = doc.querySelector('section[aria-labelledby="sources"]')!;
      expect(sources.closest('details'), page.slug).toBeNull();
      const hrefs = [...sources.querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(hrefs, page.slug).toEqual([...new Set(page.official.map((c) => c.source))]);
      for (const a of sources.querySelectorAll('a')) expect(a.className).toContain('min-h-11');
    }
  });
});
