import { esc } from '../help/render';
import { previewLetter, type Line } from './compose';
import type { Letter } from './content';

// The home page's sample of a letter, built at build time from the same content file as the real letter.

export const PREVIEW_MARK = '<!--letter-preview-->';

/** The top of the letter, with every detail left blank, up to the first box the writer has to tick. */
export function previewLines(letter: Letter): Line[] {
  const lines = previewLetter(letter, {}, null).letter;
  const end = lines.findIndex((l) => l.kind === 'ticks');
  return lines.slice(0, end === -1 ? lines.length : end);
}

// A blank in the real letter (a run of underscores) is drawn as a thin rule, and read out as "blank".
const blank = '<span class="sheet-blank"><span class="sr-only">blank</span></span>';
const withBlanks = (text: string) => text.split(/_{3,}/).map(esc).join(blank);

function lineHtml(line: Line): string {
  switch (line.kind) {
    case 'text':
      return `<p${line.bold ? ' class="font-medium"' : ''}>${withBlanks(line.text)}</p>`;
    case 'field':
      return `<p>${line.label ? `${esc(line.label)}: ` : ''}${blank}</p>`;
    case 'gap':
      return '<div class="h-3"></div>';
    default:
      return '';
  }
}

/** The sheet's inner HTML: plain text, no inputs, nothing that can take focus. */
export function letterPreview(letter: Letter): string {
  return previewLines(letter).map(lineHtml).join('\n                ');
}
