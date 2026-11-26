import { describe, expect, it } from 'vitest';
import type { DataPointRow, HomeData } from '../data/types';
import { briefChip, briefStatus, candidateSummary, editCounts, figureLabel, filterBriefRows, marketHighlights, type BriefListRow } from './brief';

const v = (status: string | null) => ({ id: 'x', table: 't', version: 1, status, decidedAt: null, decidedById: null });

describe('brief status', () => {
  it('names what waits on a person, in the order the steps are worked', () => {
    expect(briefStatus({ jd: null, criteria: null, brief: null })).toBe('Not started');
    expect(briefStatus({ jd: v(null), criteria: null, brief: null })).toBe('In progress');
    expect(briefStatus({ jd: v('Proposed'), criteria: v('Proposed'), brief: v('Proposed') })).toBe('Criteria to lock');
    expect(briefStatus({ jd: v('Proposed'), criteria: v('Locked'), brief: v('Proposed') })).toBe('JD to approve');
    expect(briefStatus({ jd: v('Approved'), criteria: v('Locked'), brief: v('Proposed') })).toBe('Research to acknowledge');
    expect(briefStatus({ jd: v('Approved'), criteria: v('Locked'), brief: null })).toBe('In progress');
    expect(briefStatus({ jd: v('Approved'), criteria: v('Locked'), brief: v('Acknowledged') })).toBe('Complete');
  });

  it('is green only when complete, amber only when a person has to act', () => {
    expect(briefChip('Complete')).toBe('met');
    expect(briefChip('JD to approve')).toBe('partly');
    expect(briefChip('In progress')).toBe('neutral');
  });
});

describe('candidates on the list', () => {
  const app = (id: string, queue: HomeData['applications'][number]['queue']) => ({ id, candidateId: null, code: id, queue });
  it('counts them as the pipeline columns, an outcome taking a candidate out of its queue', () => {
    const home = {
      applications: [app('a', 'Unscreened'), app('b', null), app('c', 'Mixed'), app('d', 'Needs review'), app('e', 'Interview'), app('f', 'Interview'), app('g', 'Hold')],
      log: [{ kind: 'Outcome', applicationId: 'f' }],
    } as unknown as HomeData;
    expect(candidateSummary(home)).toBe('2 new · 2 to screen · 1 in interview · 1 on hold · 1 with an outcome');
    expect(candidateSummary({ applications: [], log: [] })).toBeNull();
  });
});

describe('requisition list filters', () => {
  const row = (over: Partial<BriefListRow>): BriefListRow => ({ id: 'r', code: 'REQ-1', name: 'Data engineer', meta: '', closed: false, brief: 'Complete', candidates: null, next: null, mine: false, openedAt: null, ...over });
  const rows = [
    row({ id: 'a', next: { title: 'Lock', owner: 'You', mine: true } }),
    row({ id: 'b', code: 'REQ-2', name: 'Analyst', mine: true }),
    row({ id: 'c', closed: true, next: { title: 'x', owner: 'You', mine: true } }),
  ];
  it('shows open ones, the ones waiting on the viewer, or closed ones; and searches code or role', () => {
    expect(filterBriefRows(rows, 'Open', '', false).map((r) => r.id)).toEqual(['a', 'b']);
    expect(filterBriefRows(rows, 'Waiting on me', '', false).map((r) => r.id)).toEqual(['a']);
    expect(filterBriefRows(rows, 'Closed', '', false).map((r) => r.id)).toEqual(['c']);
    expect(filterBriefRows(rows, 'Open', 'analyst', false).map((r) => r.id)).toEqual(['b']);
    expect(filterBriefRows(rows, 'Open', '', true).map((r) => r.id)).toEqual(['b']);
  });
});

describe('brief cards', () => {
  it('counts the edits by kind, in words', () => {
    expect(
      editCounts([
        { kind: 'note', tag: 'Compliance', text: 'a' },
        { kind: 'note', tag: 'Clarity', text: 'b' },
        { kind: 'removed', before: 'x', after: '', reason: '' },
        { kind: 'removed', before: 'y', after: '', reason: '' },
      ]).map((c) => c.text),
    ).toEqual(['1 compliance', '1 clarity', '2 removed']);
  });

  it('calls Scarcity what it is, and shows figures only: pay, open roles, and the must-haves in postings', () => {
    expect(figureLabel('Scarcity')).toBe('In postings');
    expect(figureLabel('Open roles')).toBe('Open roles');
    const p = (over: Partial<DataPointRow>): DataPointRow => ({ id: 'p', name: 'n', metric: null, value: null, currency: null, sourceName: 'Example', asOf: '2026-11-02', ...over });
    const h = marketHighlights(
      [
        p({ metric: 'Median pay', value: 135000, currency: 'CAD' }),
        p({ metric: 'Open roles', value: 60, location: 'Toronto' }),
        p({ metric: 'Scarcity', value: 18.1, skill: 'Terraform' }),
        p({ metric: 'Scarcity', value: 79, skill: 'Python' }),
        p({ metric: 'Scarcity', value: 22.6, skill: 'Docker' }),
      ],
      ['Infrastructure as code with Terraform', 'Proficiency in Python with tests'],
      (x) => String(x.value),
      () => 'Nov 2',
    );
    expect(h.tiles).toEqual([
      { label: 'Median pay', value: '135000', source: 'Example · Nov 2' },
      { label: 'Open roles, Toronto', value: '60', source: 'Example · Nov 2' },
    ]);
    expect(h.skills.map((s) => s.name)).toEqual(['Python', 'Terraform']);
    expect(h.mustHaveSkills).toBe(true);
  });
});
