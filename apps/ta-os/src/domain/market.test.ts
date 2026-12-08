import { describe, expect, it, vi } from 'vitest';
import type { BriefContent, DataPointRow, MarketDataSource } from '../data/types';
import { acknowledgeBrief, AcknowledgeRefusedError, findingGroups, formatValue, numberMismatch, isSampleResearch } from './market';

const point = (over: Partial<DataPointRow>): DataPointRow => ({
  id: 'd',
  name: 'Data engineer / Senior / Toronto / Median pay',
  metric: 'Median pay',
  value: 135000,
  currency: 'CAD',
  sourceName: 'Synthetic salary survey',
  asOf: '2026-09-30',
  ...over,
});

const content: BriefContent = {
  findings: [
    { id: 'f1', text: 'Pay is high', category: 'Pay', confidence: 'High', citation: 'Survey', dataPointId: 'd1' },
    { id: 'f2', text: 'Pool is small', category: 'Availability', confidence: 'Medium', citation: null, dataPointId: 'd2' },
    { id: 'f3', text: 'Lost source', category: 'Pay', confidence: 'Low', citation: null, dataPointId: 'gone' },
  ],
  dataPoints: [point({ id: 'd1' }), point({ id: 'd2', metric: 'Candidate pool', value: 420, currency: null })],
  fetch: null,
};

describe('findingGroups', () => {
  it('orders categories and joins each finding to its source, keeping a missing source visible', () => {
    const groups = findingGroups(content);
    expect(groups.map((g) => [g.category, g.findings.map((f) => f.id)])).toEqual([
      ['Availability', ['f2']],
      ['Pay', ['f1', 'f3']],
    ]);
    expect(groups[1].findings[0].source?.id).toBe('d1');
    expect(groups[1].findings[1].source).toBeNull();
  });
});

describe('formatValue', () => {
  it('shows pay with currency, counts plainly and time to fill in days', () => {
    expect(formatValue(point({}))).toMatch(/135.000 CAD/);
    expect(formatValue(point({ metric: 'Candidate pool', value: 420, currency: null }))).toBe('420');
    expect(formatValue(point({ metric: 'Time to fill', value: 45, currency: null }))).toBe('45 days');
  });

  it('says the period of web pay figures and shows percentages and other units as the source states them', () => {
    expect(formatValue(point({ unit: 'per year' }))).toMatch(/135.000 CAD per year/);
    expect(formatValue(point({ metric: 'Scarcity', value: 65, currency: null, unit: 'percent' }))).toBe('65%');
    expect(formatValue(point({ metric: 'Open roles', value: 420, currency: null, unit: 'roles' }))).toBe('420 roles');
    expect(formatValue(point({ metric: 'Time to fill', value: 46, currency: null, unit: 'days' }))).toBe('46 days');
  });
});

describe('acknowledgeBrief', () => {
  const source = (result = { result: 'ok', message: 'Done.' }) => ({
    listBriefs: async () => [],
    loadBrief: async () => content,
    acknowledgeBrief: vi.fn<MarketDataSource['acknowledgeBrief']>(async () => result),
  });

  it('acknowledges through the flow with the person', async () => {
    const s = source();
    await acknowledgeBrief(s, { briefId: 'b1', rowVersion: '3', comment: ' ', actorId: 'u2' });
    expect(s.acknowledgeBrief).toHaveBeenCalledWith({ marketBriefId: 'b1', comment: null, actorId: 'u2', rowVersion: '3' });
  });

  it('reports a refusal and needs a known person', async () => {
    await expect(acknowledgeBrief(source({ result: 'refused', message: 'no longer Proposed' }), { briefId: 'b1', rowVersion: null, comment: '', actorId: 'u2' })).rejects.toThrow('no longer Proposed');
    await expect(acknowledgeBrief(source(), { briefId: 'b1', rowVersion: null, comment: '', actorId: null })).rejects.toBeInstanceOf(AcknowledgeRefusedError);
  });
});

describe('numberMismatch', () => {
  const point = (value: number, currency: string | null = null): DataPointRow => ({ id: 'd', name: 'n', metric: 'Scarcity', value, currency, sourceName: 's', asOf: null });

  it('flags a sentence whose number disagrees with its cited source', () => {
    expect(numberMismatch({ text: 'Scarcity index is 0.87 for this combination.' }, point(0.9))).toEqual({ stated: '0.87', source: '0.9' });
  });

  it('accepts a matching number, thousands separators, k and percentages', () => {
    expect(numberMismatch({ text: 'Median pay is around 135,000 CAD.' }, point(135000, 'CAD'))).toBeNull();
    expect(numberMismatch({ text: 'Median pay is around 135k.' }, point(135000))).toBeNull();
    expect(numberMismatch({ text: 'About 90% of postings ask for it.' }, point(0.9))).toBeNull();
    expect(numberMismatch({ text: 'Scarce in 2026 at 0.9.' }, point(0.9))).toBeNull();
  });

  it('says nothing without a number or a source', () => {
    expect(numberMismatch({ text: 'Kubernetes with Terraform is scarce.' }, point(0.9))).toBeNull();
    expect(numberMismatch({ text: 'Scarcity 0.87' }, null)).toBeNull();
  });
});

describe('sample research', () => {
  it('is known by its source, however the case or spacing', () => {
    expect(isSampleResearch('Sample data (AI-written, not real market figures)')).toBe(true);
    expect(isSampleResearch('  sample data')).toBe(true);
    expect(isSampleResearch('GTAOS assistant (workflow, web search)')).toBe(false);
    expect(isSampleResearch(null)).toBe(false);
  });
});

