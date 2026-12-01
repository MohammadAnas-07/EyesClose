import type { Answers } from './answers';
import { CATEGORY_ORDER, buildChecklist, checklistItemSchema, hasSource, type ChecklistGroup } from './checklist';
import { checklistItems } from './content';
import { notesFor } from './notes';

/** A family with the death certificate, no banks, Jio only and nothing else. */
const base: Answers = {
  name: 'TEST-NAME',
  relationship: 'wife',
  deathCertificate: 'yes',
  banks: ['none'],
  jointAccount: 'no',
  nominee: 'no',
  will: 'no',
  mobile: ['jio'],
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

const build = (over: Partial<Answers>) => buildChecklist({ ...base, ...over }, checklistItems);
const ids = (groups: ChecklistGroup[]) => groups.flatMap((g) => g.items.map((i) => i.id));
const group = (groups: ChecklistGroup[], id: string) => groups.find((g) => g.id === id)?.items.map((i) => i.id) ?? [];
const noteIds = (over: Partial<Answers>) => notesFor({ ...base, ...over }).map((n) => n.id);
const byIdRaw = (id: string) => checklistItems.find((i) => i.id === id)!;

describe('content', () => {
  it('has unique ids and every item is unverified until a professional checks it', () => {
    const all = checklistItems.map((i) => i.id);
    expect(new Set(all).size).toBe(all.length);
    expect(checklistItems.every((i) => i.verifiedBy === null)).toBe(true);
  });
});

describe('buildChecklist', () => {
  it('only Jio: one SIM step in the first 7 days and nothing else', () => {
    const groups = build({});
    expect(groups.map((g) => g.id)).toEqual(['first-7-days']);
    expect(ids(groups)).toEqual(['sim-jio']);
    expect(noteIds({})).toEqual([]);
  });

  it('no death certificate yet: puts the certificate step first and adds a calm note', () => {
    for (const deathCertificate of ['not-yet', 'waiting', 'not-sure'] as const) {
      expect(group(build({ deathCertificate, banks: ['sbi'] }), 'first-7-days')).toEqual(['death-certificate-register', 'sim-jio', 'bank-sbi']);
      expect(noteIds({ deathCertificate })).toContain('no-certificate');
    }
    expect(ids(build({}))).not.toContain('death-certificate-register');
  });

  it('no bank: no bank steps and no Aadhaar or PAN note', () => {
    expect(ids(build({ banks: ['none'] })).some((id) => id.startsWith('bank-'))).toBe(false);
    expect(noteIds({ banks: ['none'] })).not.toContain('missing-id');
  });

  it('joint account plus will: bank steps and the lawyer note', () => {
    const groups = build({ banks: ['sbi', 'hdfc'], jointAccount: 'yes', will: 'yes' });
    expect(group(groups, 'first-7-days')).toEqual(['sim-jio', 'bank-hdfc', 'bank-sbi']);
    expect(noteIds({ jointAccount: 'yes', will: 'yes' })).toContain('joint-nominee-will');
    expect(noteIds({ nominee: 'not-sure' })).toContain('joint-nominee-will');
  });

  it('family disagreement note: only when the will or nominee answer is yes or not sure', () => {
    for (const relationship of ['son', 'daughter', 'sibling'] as const) expect(noteIds({ relationship })).not.toContain('family-agreement');
    expect(noteIds({ will: 'yes' })).toContain('family-agreement');
    expect(noteIds({ nominee: 'not-sure' })).toContain('family-agreement');
    expect(noteIds({ jointAccount: 'yes' })).not.toContain('family-agreement');
  });

  it('every item with a source records what the page confirms', () => {
    for (const i of checklistItems) expect(i.source === null).toBe(i.confirms === null);
  });

  it('keeps official text and our suggestion apart', () => {
    for (const i of checklistItems) {
      expect(i.official === null).toBe(i.source === null);
      expect(i.official ?? i.suggestion).not.toBeNull();
    }
    const byId = (id: string) => checklistItems.find((i) => i.id === id)!;
    expect(byId('loans-cards').official).not.toMatch(/lender|ask/i);
    expect(byId('loans-cards').suggestion).toMatch(/lender/);
    expect(byId('health-insurance').official).not.toMatch(/tell the insurer/i);
    expect(byId('health-insurance').suggestion).toMatch(/Tell the insurer/);
  });

  it('rejects official text without a source, and an item with neither text', () => {
    const good = byIdRaw('crypto-online');
    expect(checklistItemSchema.safeParse(good).success).toBe(true);
    expect(checklistItemSchema.safeParse({ ...good, official: 'Made up rule.' }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ ...good, suggestion: null }).success).toBe(false);
  });

  it('checks every per-service link like a claim: source, date and reviewer', () => {
    const good = byIdRaw('online-other');
    expect(checklistItemSchema.safeParse(good).success).toBe(true);
    const link = good.links![0]!;
    for (const key of ['source', 'lastChecked', 'verifiedBy', 'confirms'] as const) {
      const rest: Record<string, unknown> = { ...link };
      delete rest[key];
      expect(checklistItemSchema.safeParse({ ...good, links: [rest] }).success, key).toBe(false);
    }
    expect(checklistItemSchema.safeParse({ ...good, links: [] }).success).toBe(false);
    expect(hasSource(good)).toBe(true);
    expect(hasSource(byIdRaw('crypto-online'))).toBe(false);
  });

  it('marks only sourced steps as partly covered, and only unsourced steps with what we did not find', () => {
    expect(checklistItems.filter((i) => i.partialCoverage).map((i) => i.id).sort()).toEqual(['bank-find', 'upi-paytm']);
    expect(checklistItemSchema.safeParse({ ...byIdRaw('crypto-online'), partialCoverage: 'Some.' }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ ...byIdRaw('bank-find'), sourceNeeded: 'Some.' }).success).toBe(false);
    for (const i of checklistItems) expect(`${i.sourceNeeded ?? ''} ${i.partialCoverage ?? ''}`, i.id).not.toMatch(/there is no|says nothing|no regulator|no single/i);
  });

  it('has no Hindi or Devanagari in any checklist step', () => {
    for (const i of checklistItems) expect(JSON.stringify(i), i.id).not.toMatch(/[ऀ-ॿ]/);
  });

  it('Airtel: states both the DoT rule and Airtel\'s own charter, so they do not read as a contradiction', () => {
    const airtel = checklistItems.find((i) => i.id === 'sim-airtel')!;
    expect(airtel.official).toContain('2012 DoT rule');
    expect(airtel.suggestion).toContain('The DoT rule allows');
    expect(airtel.suggestion).toContain('Airtel\'s own charter');
    expect(airtel.links?.[0]?.source).toMatch(/^https:\/\/assets\.airtel\.in\/.+Charter/);
    expect(airtel.links?.[0]?.text).toContain('"under any circumstances"');
  });

  it('crypto yes: a later step and the crypto note', () => {
    expect(group(build({ crypto: 'yes' }), 'later')).toEqual(['crypto-online']);
    expect(noteIds({ crypto: 'yes' })).toContain('crypto');
  });

  it('everything "not sure": shows the catch-all steps in every group, in order', () => {
    const groups = build({
      relationship: 'not-sure',
      deathCertificate: 'not-sure',
      banks: ['not-sure'],
      jointAccount: 'not-sure',
      nominee: 'not-sure',
      will: 'not-sure',
      mobile: ['not-sure'],
      upi: ['not-sure'],
      work: ['not-sure'],
      lifeInsurance: 'not-sure',
      healthInsurance: 'not-sure',
      vehicleInsurance: 'not-sure',
      loans: 'not-sure',
      emailSocial: 'not-sure',
      subscriptions: 'not-sure',
      crypto: 'not-sure',
    });
    expect(groups.map((g) => g.id)).toEqual(['first-7-days', 'weeks-2-4', 'later']);
    expect(group(groups, 'first-7-days')).toEqual(['death-certificate-register', 'sim-other', 'upi-other', 'bank-find']);
    expect(group(groups, 'weeks-2-4')).toEqual([
      'epfo-claim',
      'family-pension',
      'health-insurance',
      'life-insurance',
      'vehicle',
      'loans-cards',
    ]);
    const later = group(groups, 'later');
    expect(later.slice(-3)).toEqual(['sub-amazon', 'sub-netflix', 'sub-other']);
    expect(later).toContain('crypto-online');
  });

  it('sorts SIM, UPI and bank first and subscriptions last inside a group', () => {
    const groups = build({ banks: ['sbi', 'other'], mobile: ['airtel', 'jio'], upi: ['gpay'], subscriptions: 'yes', emailSocial: 'yes' });
    expect(group(groups, 'first-7-days')).toEqual(['sim-airtel', 'sim-jio', 'upi-gpay', 'bank-sbi', 'bank-other']);
    for (const g of groups) {
      const ranks = g.items.map((i) => CATEGORY_ORDER.indexOf(i.category));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
    expect(group(groups, 'later').at(-1)).toBe('sub-other');
  });
});
