import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import type { Answers } from '../answers';
import { buildChecklist, checklistItemSchema, hasSource, wordCount, type ChecklistItem } from '../checklist';
import { checklistItems } from '../content';
import { paragraphs } from '../paragraphs';
import { ResultScreen } from './ResultScreen';

const repo = (p: string) => resolve(process.cwd(), '..', p);

// Every value any step listens for, so every step but the "not sure" catch-alls appears at once.
const everything = { name: '' } as Record<string, unknown>;
for (const item of checklistItems)
  for (const { question, anyOf } of item.when) everything[question] = [...new Set([...((everything[question] as string[]) ?? []), ...anyOf])];
const answers = everything as unknown as Answers;
const shown = buildChecklist(answers, checklistItems).flatMap((g) => g.items);

const renderResult = (checked: string[] = []) =>
  render(<ResultScreen answers={answers} items={checklistItems} checked={checked} dispatch={vi.fn()} />);
const stepOf = (item: ChecklistItem) => document.getElementById(`item-${item.id}`)!.closest('li')!;

describe('action line and points', () => {
  it('every step has one action line and 2 to 3 short points', () => {
    for (const i of checklistItems) {
      expect(wordCount(i.action), i.id).toBeLessThanOrEqual(12);
      expect(i.action.length, i.id).toBeLessThanOrEqual(80);
      expect(i.points.length, i.id).toBeGreaterThanOrEqual(2);
      expect(i.points.length, i.id).toBeLessThanOrEqual(3);
      for (const { text: p } of i.points) expect(wordCount(p), `${i.id}: ${p}`).toBeLessThanOrEqual(12);
    }
  });

  it('rejects an action over 12 words or 80 characters, and too few, too many or too long points', () => {
    const good = checklistItems.find((i) => i.id === 'bank-sbi')!;
    expect(checklistItemSchema.safeParse(good).success).toBe(true);
    const thirteen = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    for (const bad of [
      { action: thirteen },
      { action: 'x'.repeat(81) },
      { points: [{ text: 'Only one.', from: 'official' }] },
      { points: ['One.', 'Two.', 'Three.', 'Four.'].map((text) => ({ text, from: 'official' })) },
      { points: ['One.', thirteen].map((text) => ({ text, from: 'official' })) },
    ])
      expect(checklistItemSchema.safeParse({ ...good, ...bad }).success, JSON.stringify(bad)).toBe(false);
  });

  it('READABLE_MAP quotes each line next to a sentence still word for word in that step', () => {
    const map = readFileSync(repo('docs/READABLE_MAP.md'), 'utf8');
    for (const i of checklistItems) {
      const section = map.split(`## ${i.id}\n`)[1]?.split('\n## ')[0];
      expect(section, i.id).toBeDefined();
      const rows = section!.split('\n').filter((l) => /^\| (Action|Point): /.test(l));
      expect(rows.map((r) => r.split(' | ')[0]!.replace(/^\| (Action|Point): /, ''))).toEqual([i.action, ...i.points.map((p) => p.text)]);
      for (const row of rows) {
        const [, field, , quote] = row.slice(0, -2).split(' | ');
        const text = field === 'links' ? i.links!.map((l) => l.name).join(', ') : (i[field as keyof ChecklistItem] as string);
        expect(text, `${i.id} ${field}`).toContain(quote);
      }
    }
  });
});

describe('long text', () => {
  it('splits into paragraphs of 40 words or less, at sentence ends, without changing a word', () => {
    const texts = checklistItems.flatMap((i) => [i.official, i.suggestion, ...(i.links ?? []).map((l) => l.text)]).filter((t) => t !== null);
    for (const t of texts) {
      const parts = paragraphs(t);
      expect(parts.join('')).toBe(t);
      for (const p of parts) expect(wordCount(p), p).toBeLessThanOrEqual(40);
    }
    // "Rs. 15 lakh" and "U.S., Israel" stay inside their sentence.
    expect(paragraphs('A b c. The papers differ above Rs. 15 lakh. D e.', 6)).toEqual(['A b c. ', 'The papers differ above Rs. 15 lakh. ', 'D e.']);
  });

  it('has no paragraph over 45 words on the result screen', () => {
    renderResult();
    for (const el of document.querySelectorAll('p, li:not(:has(p, li, input))')) expect(wordCount(el.textContent ?? ''), el.textContent!).toBeLessThanOrEqual(45);
  });
});

describe('step layout', () => {
  it('shows the action, points, labels and badges outside a closed native details', () => {
    renderResult();
    for (const i of shown) {
      const step = stepOf(i);
      const outside = (text: string) => {
        const el = within(step).getByText(text);
        expect(el.closest('details'), `${i.id}: ${text}`).toBeNull();
      };
      outside(i.action);
      const points = step.querySelector(`#item-${i.id}-points`)!;
      expect(points.closest('details')).toBeNull();
      expect([...points.querySelectorAll('li')].map((li) => li.textContent)).toEqual(
        [...i.points.filter((p) => p.from === 'official'), ...i.points.filter((p) => p.from === 'suggestion')].map((p) => p.text),
      );
      outside('Not yet checked by a professional');
      if (!hasSource(i)) outside('Source needed');
      if (i.partialCoverage) outside('Partly covered');

      const details = step.querySelector('details')!;
      expect(details).toBeInstanceOf(HTMLDetailsElement);
      expect(details.open).toBe(false);
      expect(details.querySelector(':scope > summary')).toHaveTextContent('Details and source');
      // The source link, and the split between official text and our suggestion, are inside.
      const hrefs = within(details).queryAllByRole('link').map((a) => a.getAttribute('href'));
      for (const url of [i.source, ...(i.links ?? []).map((l) => l.source)]) if (url) expect(hrefs).toContain(url);
      if (i.official) expect(within(details).getByText('From the official page')).toBeInTheDocument();
      if (i.suggestion) expect(within(details).getByText('Our suggestion')).toBeInTheDocument();
    }
  });
});

describe('official and suggestion lines', () => {
  const noSource = ['crypto-online', 'sub-other', 'upi-other', 'upi-phonepe'];
  const groups = (i: ChecklistItem) => [...stepOf(i).querySelectorAll<HTMLElement>('[data-from]')];

  it('every action and point says where it comes from, and steps without a source are all our suggestion', () => {
    for (const i of checklistItems) {
      expect(['official', 'suggestion'], i.id).toContain(i.actionFrom);
      for (const p of i.points) expect(['official', 'suggestion'], `${i.id}: ${p.text}`).toContain(p.from);
    }
    expect(checklistItems.filter((i) => !hasSource(i)).map((i) => i.id).sort()).toEqual(noSource);
    const good = checklistItems.find((i) => i.id === 'crypto-online')!;
    expect(checklistItemSchema.safeParse({ ...good, actionFrom: 'official' }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ ...good, actionFrom: undefined }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ ...good, points: good.points.map((p) => ({ text: p.text })) }).success).toBe(false);
  });

  it('shows the official group first, then our suggestion, each label once, outside the details', () => {
    renderResult();
    for (const i of shown) {
      const kinds = [...new Set(i.points.map((p) => p.from))].sort();
      const shownGroups = groups(i);
      expect(shownGroups.map((g) => g.dataset.from), i.id).toEqual(kinds);
      for (const g of shownGroups) {
        expect(g.closest('details')).toBeNull();
        expect(g.querySelector('p')).toHaveTextContent(g.dataset.from === 'official' ? 'From the official page' : 'Our suggestion');
        expect([...g.querySelectorAll('li')].map((li) => li.textContent)).toEqual(i.points.filter((p) => p.from === g.dataset.from).map((p) => p.text));
      }
      const tag = within(stepOf(i).querySelector('h3')!).queryByText('Our suggestion');
      expect(tag !== null, i.id).toBe(i.actionFrom === 'suggestion' && i.points.some((p) => p.from === 'official'));
    }
  });

  it('steps without a source show only "Our suggestion"', () => {
    renderResult();
    for (const id of noSource) {
      const i = checklistItems.find((x) => x.id === id)!;
      if (!shown.includes(i)) continue;
      expect(groups(i).map((g) => g.dataset.from), id).toEqual(['suggestion']);
    }
    expect(noSource.filter((id) => shown.some((i) => i.id === id)).length).toBeGreaterThanOrEqual(3);
  });

  it('Airtel: the action and both points are our suggestion, and the closed step says so once', () => {
    renderResult();
    const airtel = checklistItems.find((i) => i.id === 'sim-airtel')!;
    expect(airtel.actionFrom).toBe('suggestion');
    expect(airtel.points.every((p) => p.from === 'suggestion')).toBe(true);
    const step = stepOf(airtel);
    const outsideDetails = within(step).getAllByText('Our suggestion').filter((el) => el.closest('details') === null);
    expect(outsideDetails).toHaveLength(1);
    expect(groups(airtel).map((g) => g.dataset.from)).toEqual(['suggestion']);
    expect(within(step.querySelector('h3')!).queryByText('Our suggestion')).toBeNull();
  });

  it('Axis: a suggestion action next to an official point keeps its own tag', () => {
    renderResult();
    const axis = checklistItems.find((i) => i.id === 'bank-axis')!;
    expect(axis.actionFrom).toBe('suggestion');
    expect(axis.points.some((p) => p.from === 'official')).toBe(true);
    expect(within(stepOf(axis).querySelector('h3')!).getByText('Our suggestion')).toBeInTheDocument();
  });
});

describe('top of the checklist', () => {
  it('the suggested start holds at most 3 steps, from the first time group', () => {
    renderResult();
    const first = within(screen.getByRole('region', { name: 'A suggested start, not a fixed order' })).getAllByRole('checkbox');
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(3);
    const group = buildChecklist(answers, checklistItems)[0]!;
    expect(first.map((b) => b.id)).toEqual(group.items.slice(0, 3).map((i) => `item-${i.id}`));
  });

  it('progress counts ticked boxes among the steps shown, and the total is the steps shown', () => {
    // A step ticked before the answers changed (here HDFC, after the banks answer became SBI only) does not count.
    const onlySbi = { ...answers, banks: ['sbi'] } as Answers;
    const visible = buildChecklist(onlySbi, checklistItems).flatMap((g) => g.items);
    const ticked = visible.slice(0, 4).map((i) => i.id);
    render(<ResultScreen answers={onlySbi} items={checklistItems} checked={[...ticked, 'bank-hdfc']} dispatch={vi.fn()} />);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(visible.length);
    const done = boxes.filter((b) => (b as HTMLInputElement).checked).length;
    expect(done).toBe(4);
    expect(screen.getByText(`${done} of ${visible.length} done`)).toBeInTheDocument();
    expect(screen.getByText('Your ticks are lost if you refresh this page.')).toBeInTheDocument();
  });
});
