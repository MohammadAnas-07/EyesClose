import { previewLetter } from './compose';
import { letters } from './content';
import { letterPreview, previewLines } from './preview';

const bank = letters.find((l) => l.id === 'bank-covering-letter')!;

describe('the home page letter sample', () => {
  it('is the top of the real bank letter, with every detail blank, cut before the first tick box', () => {
    const all = previewLetter(bank, {}, null).letter;
    const lines = previewLines(bank);
    expect(lines).toEqual(all.slice(0, all.findIndex((l) => l.kind === 'ticks')));
    expect(lines.some((l) => l.kind === 'text' && l.bold && l.text.startsWith('Subject:'))).toBe(true);
  });

  it('shows every word of those lines as text, blanks as rules, and nothing to type into', () => {
    const html = letterPreview(bank);
    for (const line of previewLines(bank)) {
      const words = line.kind === 'text' ? line.text : line.kind === 'field' ? line.label : '';
      for (const part of words.split(/_{3,}/).map((p) => p.trim()).filter(Boolean)) expect(html).toContain(part.replaceAll("'", '&#39;'));
    }
    expect(html).toContain('<span class="sheet-blank"><span class="sr-only">blank</span></span>');
    expect(html).not.toMatch(/_{3,}|<input|<textarea|<select|<button|contenteditable|tabindex|<a\b/i);
  });
});
