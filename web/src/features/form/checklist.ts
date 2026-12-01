import { z } from 'zod';
import { helpClaimSchema } from '../help/schema';
import { ANSWER_KEYS, type AnswerKey, type Answers } from './answers';

export const GROUPS = [
  { id: 'first-7-days', title: 'First 7 days' },
  { id: 'weeks-2-4', title: 'Weeks 2 to 4' },
  { id: 'later', title: 'Later' },
] as const;

/** Order inside each group: the death certificate, then SIM, UPI and bank, and subscriptions last. */
export const CATEGORY_ORDER = [
  'documents',
  'sim',
  'upi',
  'bank',
  'work',
  'insurance',
  'vehicle',
  'loans',
  'online',
  'money',
  'subscriptions',
] as const;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
// One short line, 12 words at most: what to do, or what to carry, where to go and what to ask.
const lineFrom = z.enum(['official', 'suggestion']);
const shortLine = (max: number) => z.string().min(1).max(max).refine((s) => wordCount(s) <= 12, { error: 'At most 12 words.' });

/**
 * Shape of one file in content/checklist/. A null source means "source needed".
 * confirms: one line of what the full source page itself says, recorded when it was last checked.
 * official: only what the source page says. suggestion: our own advice. Never mix the two.
 */
export const checklistItemSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    version: z.number().int().positive(),
    title: z.string().min(1).max(80),
    // Shown before the details. Each line only restates text already in this step (see docs/READABLE_MAP.md).
    action: shortLine(80),
    // Where the line comes from: "official" only when it restates the official text; otherwise "suggestion".
    actionFrom: lineFrom,
    points: z
      .array(z.object({ text: shortLine(120), from: lineFrom }).strict())
      .min(2)
      .max(3),
    official: z.string().min(1).max(400).nullable(),
    suggestion: z.string().min(1).max(300).nullable(),
    group: z.enum(GROUPS.map((g) => g.id) as [string, ...string[]]),
    category: z.enum(CATEGORY_ORDER),
    contact: z.string().min(1).nullable(),
    source: z.url({ protocol: /^https$/ }).nullable(),
    lastChecked: date.nullable(),
    confirms: z.string().min(1).max(200).nullable(),
    verifiedBy: z.string().min(1).nullable(),
    // For a step that covers several services: one official page per service, each with its own claim.
    links: z.array(helpClaimSchema.extend({ name: z.string().min(1).max(40) })).min(1).optional(),
    // Set when the source covers only part of the step: one plain line on what is and is not covered.
    partialCoverage: z.string().min(1).max(200).optional(),
    // For a step without a source: what we looked for and did not find. Listed in the review packet only.
    sourceNeeded: z.string().min(1).max(300).optional(),
    when: z
      .array(z.object({ question: z.enum(ANSWER_KEYS as [AnswerKey, ...AnswerKey[]]), anyOf: z.array(z.string()).min(1) }))
      .min(1),
  })
  .strict()
  .refine((i) => [i.lastChecked, i.confirms].every((v) => (v === null) === (i.source === null)), {
    error: 'An item with a source needs lastChecked and confirms; an item without a source must have neither.',
  })
  .refine((i) => (i.official === null) === (i.source === null), {
    error: 'Official text needs a source, and a sourced item needs official text. Unsourced advice goes in suggestion.',
  })
  .refine((i) => i.official !== null || i.suggestion !== null, { error: 'An item needs official text or a suggestion.' })
  .refine((i) => i.partialCoverage === undefined || i.source !== null || i.links !== undefined, {
    error: 'Only a step with a source can be partly covered.',
  })
  .refine((i) => i.source !== null || i.links !== undefined || [i.actionFrom, ...i.points.map((p) => p.from)].every((f) => f === 'suggestion'), {
    error: 'A step without a source can only have lines marked as our suggestion.',
  })
  .refine((i) => i.sourceNeeded === undefined || (i.source === null && i.links === undefined), {
    error: 'sourceNeeded is only for a step without a source.',
  });

export type ChecklistItem = z.infer<typeof checklistItemSchema>;

/** A step has an official source if it links to one page, or to one page per service. Otherwise it shows "Source needed". */
export const hasSource = (i: Pick<ChecklistItem, 'source' | 'links'>): boolean => i.source !== null || i.links !== undefined;

/** Counts shown on the home page, the data page and in the review packet: full source, partial source, none. */
export function countSteps(items: readonly ChecklistItem[]) {
  const sourced = items.filter(hasSource);
  const partial = sourced.filter((i) => i.partialCoverage !== undefined).length;
  return { total: items.length, full: sourced.length - partial, partial, none: items.length - sourced.length };
}

export interface ChecklistGroup {
  id: (typeof GROUPS)[number]['id'];
  title: string;
  items: ChecklistItem[];
}

/** An item appears when any one of its conditions matches the answers. */
export function itemApplies(item: ChecklistItem, answers: Answers): boolean {
  return item.when.some(({ question, anyOf }) => {
    const value = answers[question];
    const values = Array.isArray(value) ? value : [value];
    return values.some((v) => anyOf.includes(v));
  });
}

// Catch-all items ("Other bank accounts", "Find their bank accounts") go after the named ones.
const isCatchAll = (id: string) => /-(other|find)$/.test(id);

function compare(a: ChecklistItem, b: ChecklistItem): number {
  return (
    CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
    Number(isCatchAll(a.id)) - Number(isCatchAll(b.id)) ||
    a.id.localeCompare(b.id)
  );
}

/** Builds the checklist: matching items, split into the three groups, in order. Empty groups are left out. */
export function buildChecklist(answers: Answers, items: readonly ChecklistItem[]): ChecklistGroup[] {
  const matching = items.filter((i) => itemApplies(i, answers)).sort(compare);
  return GROUPS.map((g) => ({ id: g.id, title: g.title, items: matching.filter((i) => i.group === g.id) })).filter(
    (g) => g.items.length > 0,
  );
}
