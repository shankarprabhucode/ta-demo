import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { dashboard } from './dashboard';

const home = (code: string, status: HomeData['requisition']['status'], over: Partial<HomeData> = {}, openedAt: string | null = null): HomeData => ({
  requisition: {
    id: code,
    code,
    name: code,
    status,
    level: null,
    location: null,
    hiringManagerId: 'hm',
    recruiterId: null,
    ownerId: 'hm',
    openedAt,
    requestedAction: null,
    lastRun: null,
    rowVersion: null,
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: null,
  candidates: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  users: { hm: 'HR Manager 1' },
  ...over,
});

const NOW = new Date('2026-11-06T12:00:00Z');

describe('dashboard', () => {
  it('counts open requisitions, candidates and scorecards, leaving closed requisitions out of the pipeline', () => {
    const d = dashboard(
      [
        home('REQ-1', 'Screening', {
          candidates: [
            { id: 'c1', code: 'C-1', queue: 'Mixed' },
            { id: 'c2', code: 'C-2', queue: 'Interview' },
            { id: 'c3', code: 'C-3', queue: null },
          ],
          scorecards: { submitted: 1, pending: 2 },
        }),
        home('REQ-2', 'Closed', { candidates: [{ id: 'c4', code: 'C-4', queue: 'Interview' }], scorecards: { submitted: 0, pending: 5 } }),
      ],
      NOW,
    );
    expect(d.tiles).toEqual({ openRequisitions: 1, inScreening: 2, inInterview: 1, decisionsWaiting: 2, scorecardsPending: 2 });
    expect(d.pipeline.find((p) => p.queue === 'Unscreened')?.count).toBe(1);
    expect(d.pipeline.find((p) => p.queue === 'Interview')?.count).toBe(1);
    expect(d.pipeline.map((p) => p.queue)).toEqual(['Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review', 'Interview', 'Hold']);
  });

  it('counts requisitions per stage in track order, with not opened first', () => {
    const d = dashboard([home('REQ-1', 'Screening'), home('REQ-2', 'Screening'), home('REQ-3', null), home('REQ-4', 'Closed')], NOW);
    expect(d.byStage[0]).toEqual({ stage: 'Not opened', count: 1 });
    expect(d.byStage.find((s) => s.stage === 'Screening')?.count).toBe(2);
    expect(d.byStage.at(-1)).toEqual({ stage: 'Closed', count: 1 });
  });

  it('groups what waits on people by kind and keeps which requisitions', () => {
    const d = dashboard(
      [
        home('REQ-1', 'Criteria review', { criteria: { id: 'a', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null } }),
        home('REQ-2', 'Criteria review', { criteria: { id: 'b', table: 'ta_criteriaversion', version: 3, status: 'Proposed', decidedAt: null, decidedById: null } }),
        home('REQ-3', 'Screening', { candidates: [{ id: 'c', code: 'C-1', queue: 'Mixed' }] }),
        home('REQ-4', 'Closed', { candidates: [{ id: 'd', code: 'C-2', queue: 'Mixed' }] }),
      ],
      NOW,
    );
    expect(d.waiting).toEqual([
      { kind: 'Lock criteria', requisitions: [{ id: 'REQ-1', label: 'REQ-1 REQ-1' }, { id: 'REQ-2', label: 'REQ-2 REQ-2' }] },
      { kind: 'Move screened candidates', requisitions: [{ id: 'REQ-3', label: 'REQ-3 REQ-3' }] },
    ]);
  });

  it('counts requisitions opened in each of the last 8 weeks and says how many have no date', () => {
    const d = dashboard(
      [
        home('REQ-1', 'Draft', {}, '2026-11-05T09:00:00Z'),
        home('REQ-2', 'Draft', {}, '2026-11-04T09:00:00Z'),
        home('REQ-3', 'Draft', {}, '2026-10-20T09:00:00Z'),
        home('REQ-4', 'Draft', {}, '2026-01-01T09:00:00Z'),
        home('REQ-5', 'Draft'),
      ],
      NOW,
    );
    expect(d.openedPerWeek).toHaveLength(8);
    expect(d.openedPerWeek.at(-1)?.count).toBe(2);
    expect(d.openedPerWeek.reduce((n, w) => n + w.count, 0)).toBe(3);
    expect(d.openedWithoutDate).toBe(1);
  });
});
