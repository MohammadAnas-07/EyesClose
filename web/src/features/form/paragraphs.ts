import { wordCount } from './checklist';

// Native sentence splitting, so "Rs. 15 lakh" or "U.S., Israel" is not cut in the middle.
// Older browsers without Intl.Segmenter show the text as one paragraph, as before.
const sentences = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('en', { granularity: 'sentence' }) : null;

/**
 * Splits a long text into paragraphs of at most `max` words, only at the end of a sentence.
 * Nothing is changed or dropped: joined back together, the paragraphs give the same text.
 */
export function paragraphs(text: string, max = 40): string[] {
  if (!sentences) return [text];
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
