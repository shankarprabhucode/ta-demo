import { describe, expect, it, vi } from 'vitest';
import type { BriefContent, DataPointRow, MarketDataSource } from '../data/types';
import { acknowledgeBrief, AcknowledgeRefusedError, findingGroups, formatValue } from './market';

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
