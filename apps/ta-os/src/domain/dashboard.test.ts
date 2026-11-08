import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { NO_FILTER, applyFilter, dashboard, filterOptions } from './dashboard';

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
  applications: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: { hm: 'HR Manager 1' },
  ...over,
});

const NOW = new Date('2026-11-06T12:00:00Z');

describe('dashboard', () => {
  it('counts open requisitions, candidates and scorecards, leaving closed requisitions out of the pipeline', () => {
    const d = dashboard(
      [
        home('REQ-1', 'Screening', {
          applications: [
            { id: 'c1', candidateId: null, code: 'C-1', queue: 'Mixed' },
            { id: 'c2', candidateId: null, code: 'C-2', queue: 'Interview' },
            { id: 'c3', candidateId: null, code: 'C-3', queue: null },
          ],
          scorecards: { submitted: 1, pending: 2 },
        }),
        home('REQ-2', 'Closed', { applications: [{ id: 'c4', candidateId: null, code: 'C-4', queue: 'Interview' }], scorecards: { submitted: 0, pending: 5 } }),
      ],
      NOW,
    );
    expect(d.tiles).toMatchObject({ openRequisitions: 1, inScreening: 2, inInterview: 1, decisionsWaiting: 2, scorecardsPending: 2 });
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

  it('gives each watched requisition its stage, candidates waiting, next decision and recruiter', () => {
    const base = home('REQ-1', 'Screening', {
      criteria: { id: 'a', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: '2026-11-03T12:00:00Z' },
      applications: [
        { id: 'c', candidateId: null, code: 'C-1', queue: 'Mixed', since: '2026-11-05T12:00:00Z' },
        { id: 'd', candidateId: null, code: 'C-2', queue: 'Interview' },
      ],
      users: { hm: 'HR Manager 1', rc: 'Recruiter 1' },
    });
    const d = dashboard([{ ...base, requisition: { ...base.requisition, recruiterId: 'rc', stageSince: '2026-11-01T12:00:00Z' } }], NOW);
    expect(d.busiest).toEqual([
      {
        id: 'REQ-1',
        code: 'REQ-1',
        name: 'REQ-1',
        status: 'Screening',
        daysInStage: 5,
        waiting: 1,
        next: { kind: 'Lock criteria', target: { kind: 'criteria' }, days: 3 },
        recruiter: 'Recruiter 1',
        openedAt: null,
      },
    ]);
  });

  it('counts requisitions opened per week from the first week with one, within 8 weeks, and says how many have no date', () => {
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
    expect(d.openedPerWeek).toHaveLength(3);
    expect(d.openedPerWeek.at(-1)?.count).toBe(2);
    expect(d.openedPerWeek.reduce((n, w) => n + w.count, 0)).toBe(3);
    expect(d.openedWithoutDate).toBe(1);
  });
});

const proposed = (table: string, createdAt: string) => ({ id: table, table, version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt });

describe('dashboard ages', () => {
  it('lists the longest-waiting decisions first with who they wait on and for how many days', () => {
    const d = dashboard(
      [
        home('REQ-1', 'Criteria review', { criteria: proposed('ta_criteriaversion', '2026-11-04T12:00:00Z') }),
        home('REQ-2', 'Screening', {
          applications: [
            { id: 'a', candidateId: null, code: 'C-1', queue: 'Mixed', since: '2026-10-27T12:00:00Z' },
            { id: 'b', candidateId: null, code: 'C-2', queue: 'Unclear', since: '2026-11-05T12:00:00Z' },
          ],
          requisition: { ...home('REQ-2', 'Screening').requisition, recruiterId: 'rc' },
          users: { hm: 'HR Manager 1', rc: 'Recruiter 1' },
        }),
      ],
      NOW,
    );
    expect(d.attention.map((a) => [a.label, a.kind, a.person, a.days])).toEqual([
      ['REQ-2 REQ-2', 'Move screened candidates', 'Recruiter 1', 10],
      ['REQ-1 REQ-1', 'Lock criteria', 'HR Manager 1', 2],
    ]);
    expect(d.tiles.oldestDecisionDays).toBe(10);
    expect(d.tiles.oldestScreeningDays).toBe(10);
  });

  it('flags open requisitions 14 or more days in one stage, oldest first, and averages days per stage', () => {
    const at = (code: string, status: HomeData['requisition']['status'], stageSince: string | null) => {
      const h = home(code, status);
      return { ...h, requisition: { ...h.requisition, stageSince } };
    };
    const d = dashboard(
      [
        at('REQ-1', 'Screening', '2026-10-01T12:00:00Z'),
        at('REQ-2', 'Screening', '2026-10-27T12:00:00Z'),
        at('REQ-3', 'Interviewing', '2026-11-05T12:00:00Z'),
        at('REQ-4', 'Closed', '2026-01-01T12:00:00Z'),
      ],
      NOW,
    );
    expect(d.stalled.map((s) => [s.code, s.status, s.daysInStage])).toEqual([['REQ-1', 'Screening', 36]]);
    expect(d.stageDays.find((s) => s.stage === 'Screening')).toEqual({ stage: 'Screening', avgDays: 23, requisitions: 2 });
    expect(d.stageDays.find((s) => s.stage === 'Closed')).toBeUndefined();
  });

  it('shows the 5 most recently opened requisitions and the busiest by candidates waiting for review', () => {
    const homes = Array.from({ length: 7 }, (_, i) =>
      home(`REQ-${i + 1}`, 'Screening', { applications: Array.from({ length: i }, (_, j) => ({ id: `c${i}${j}`, candidateId: null, code: `C-${i}${j}`, queue: 'Mixed' as const })) }, `2026-10-0${i + 1}T09:00:00Z`),
    );
    const d = dashboard(homes, NOW);
    expect(d.recent.map((r) => r.id)).toEqual(['REQ-7', 'REQ-6', 'REQ-5', 'REQ-4', 'REQ-3']);
    expect(d.busiest.map((b) => [b.id, b.waiting])).toEqual([
      ['REQ-7', 6],
      ['REQ-6', 5],
      ['REQ-5', 4],
      ['REQ-4', 3],
      ['REQ-3', 2],
    ]);
  });

  it('counts workload per recruiter and per hiring manager on open requisitions, and outcomes by kind', () => {
    const base = home('REQ-1', 'Interviewing');
    const d = dashboard(
      [
        {
          ...base,
          requisition: { ...base.requisition, recruiterId: 'rc' },
          users: { hm: 'HR Manager 1', rc: 'Recruiter 1' },
          applications: [
            { id: 'a', candidateId: null, code: 'C-1', queue: 'Mixed' },
            { id: 'b', candidateId: null, code: 'C-2', queue: 'Interview' },
          ],
          log: [{ id: 'l', kind: 'Outcome', action: 'Proceed', from: null, to: null, actorId: null, source: null, comment: null, artifact: null, artifactVersion: null, applicationId: 'b', occurredAt: null }],
        },
      ],
      NOW,
    );
    expect(d.workload.recruiters).toEqual([{ id: 'rc', name: 'Recruiter 1', openRequisitions: 1, candidatesWaiting: 1 }]);
    expect(d.workload.hiringManagers).toEqual([{ id: 'hm', name: 'HR Manager 1', decisionsWaiting: 0 }]);
    expect(d.outcomes).toEqual({ Proceed: 1, Hold: 0, Close: 0 });
  });
});

describe('filters', () => {
  const people = (code: string, recruiterId: string, location: string, openedAt: string) => {
    const h = home(code, 'Screening', {}, openedAt);
    return { ...h, requisition: { ...h.requisition, recruiterId, location, level: 'Senior' }, users: { hm: 'HR Manager 1', [recruiterId]: recruiterId.toUpperCase() } };
  };
  const homes = [people('REQ-1', 'r1', 'Toronto', '2026-11-01T00:00:00Z'), people('REQ-2', 'r2', 'Montreal', '2026-06-01T00:00:00Z')];

  it('offers the people, locations and levels on the requisitions', () => {
    const o = filterOptions(homes);
    expect(o.recruiters).toEqual([{ id: 'r1', name: 'R1' }, { id: 'r2', name: 'R2' }]);
    expect(o.hiringManagers).toEqual([{ id: 'hm', name: 'HR Manager 1' }]);
    expect(o.locations).toEqual(['Montreal', 'Toronto']);
    expect(o.levels).toEqual(['Senior']);
  });

  it('narrows by person, location, opened period and my requisitions', () => {
    const codes = (f: Partial<typeof NO_FILTER>, actor: string | null = null) => applyFilter(homes, { ...NO_FILTER, ...f }, actor, NOW).map((h) => h.requisition.code);
    expect(codes({})).toEqual(['REQ-1', 'REQ-2']);
    expect(codes({ recruiterId: 'r2' })).toEqual(['REQ-2']);
    expect(codes({ location: 'Toronto' })).toEqual(['REQ-1']);
    expect(codes({ opened: '30' })).toEqual(['REQ-1']);
    expect(codes({ opened: 'year' })).toEqual(['REQ-1', 'REQ-2']);
    expect(codes({ mine: true }, 'r1')).toEqual(['REQ-1']);
    expect(codes({ mine: true }, 'hm')).toEqual(['REQ-1', 'REQ-2']);
  });
});
