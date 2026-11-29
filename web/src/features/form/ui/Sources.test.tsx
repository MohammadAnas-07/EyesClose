import { render, screen } from '@testing-library/react';
import type { Answers } from '../answers';
import { hasSource } from '../checklist';
import { checklistItems } from '../content';
import { ResultScreen } from './ResultScreen';

// Every value any step listens for, so every step in content/checklist appears at once.
const everything = { name: '' } as Record<string, unknown>;
for (const item of checklistItems)
  for (const { question, anyOf } of item.when) everything[question] = [...new Set([...((everything[question] as string[]) ?? []), ...anyOf])];

describe('Sources on the checklist', () => {
  it('shows "Source needed" and "Partly covered" on exactly the steps the content marks', () => {
    render(<ResultScreen answers={everything as unknown as Answers} items={checklistItems} checked={[]} dispatch={vi.fn()} />);
    expect(screen.getAllByRole('heading', { level: 3 }).length).toBeGreaterThanOrEqual(checklistItems.length);
    expect(screen.queryAllByText('Source needed')).toHaveLength(checklistItems.filter((i) => !hasSource(i)).length);
    expect(screen.queryAllByText('Partly covered')).toHaveLength(checklistItems.filter((i) => i.partialCoverage).length);
    for (const i of checklistItems) if (i.partialCoverage) expect(screen.getByText(i.partialCoverage)).toBeInTheDocument();
    const official = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const i of checklistItems) for (const url of [i.source, ...(i.links ?? []).map((l) => l.source)]) if (url) expect(official).toContain(url);
  });

  it('gives each service in a multi-service step its own claim and official page', () => {
    const online = checklistItems.find((i) => i.id === 'online-other')!;
    expect(online.links?.map((l) => l.name)).toEqual(['Microsoft (Outlook, OneDrive)', 'Apple', 'Instagram', 'X', 'LinkedIn']);
    for (const l of online.links!) expect(l.lastChecked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
