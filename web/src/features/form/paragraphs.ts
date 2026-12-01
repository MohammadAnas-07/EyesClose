import { wordCount } from './checklist';

// Native sentence splitting, so "Rs. 15 lakh" or "U.S., Israel" is not cut in the middle.
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

/**
 * Splits a long text into paragraphs of at most `max` words, only at the end of a sentence.
 * Nothing is changed or dropped: joined back together, the paragraphs give the same text.
 */
export function paragraphs(text: string, max = 40): string[] {
  const out: string[] = [];
  let current = '';
  for (const { segment } of sentences.segment(text)) {
    if (current && wordCount(current + segment) > max) {
      out.push(current);
      current = '';
    }
    current += segment;
  }
  if (current) out.push(current);
  return out;
}
