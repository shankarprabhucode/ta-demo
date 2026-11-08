import { describe, expect, it } from 'vitest';
import type { HomeData, LogRow } from '../data/types';
import { ALL_CANDIDATES, candidateLines, filterCandidates, listedCandidates, scorecardStatus, sortCandidates, timeInQueue } from './candidates';

const now = new Date('2026-11-08T12:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const log = (over: Partial<LogRow>): LogRow => ({
  id: 'l', kind: 'Transition', action: null, from: null, to: null, actorId: null, source: null, comment: null,
  artifact: null, artifactVersion: null, candidateId: null, occurredAt: null, ...over,
});

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Interviewing', level: 'Senior', location: 'Toronto',
    hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: ago(9), requestedAction: null, lastRun: null, rowVersion: '1',
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: null,
  candidates: [
    { id: 'c2', code: 'C-1002', queue: 'Interview' },
    { id: 'c1', code: 'C-1001', queue: 'Unclear' },
    { id: 'c3', code: 'C-1003', queue: null },
  ],
  log: [
    log({ id: 'l1', candidateId: 'c2', action: 'MoveToInterview', to: 'Interview', actorId: 'rec', occurredAt: ago(3) }),
    log({ id: 'l2', candidateId: 'c1', to: 'Unclear', occurredAt: ago(5) }),
    log({ id: 'l3', kind: 'Outcome', candidateId: 'c2', action: 'Hire', actorId: 'hm', comment: ' Strong on every criterion ', occurredAt: ago(1) }),
  ],
  scorecards: { submitted: 1, pending: 1 },
  cards: [
    { id: 's1', candidateId: 'c2', interviewerId: 'p1', submitted: true, dueAt: null, kitVersion: 1 },
    { id: 's2', candidateId: 'c2', interviewerId: 'hm', submitted: false, dueAt: null, kitVersion: 1 },
  ],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', p1: 'Panel 1' },
  ...over,
});

describe('candidateLines', () => {
  it('joins queue time, scorecards, outcome and the latest activity per candidate', () => {
    const [c2, c1, c3] = candidateLines(home());
    expect(c2).toMatchObject({ code: 'C-1002', since: ago(3), outcome: { action: 'Hire', by: 'Hiring Manager 1', reason: 'Strong on every criterion' } });
    expect(c2!.cards.map((c) => c.id)).toEqual(['s1', 's2']);
    expect(c2!.latest?.sentence).toBe('Hiring Manager 1 recorded Hire for C-1002');
    expect(c1).toMatchObject({ since: ago(5), outcome: null, cards: [] });
    expect(c3).toMatchObject({ since: null, latest: null });
  });

  it('prefers the time the loader worked out', () => {
    const h = home({ candidates: [{ id: 'c1', code: 'C-1001', queue: 'Unclear', since: ago(7) }] });
    expect(candidateLines(h)[0]!.since).toBe(ago(7));
  });
});

describe('sortCandidates', () => {
  it('sorts by code, or by time in queue with no time last', () => {
    const lines = candidateLines(home());
    expect(sortCandidates(lines, 'Candidate ID').map((c) => c.code)).toEqual(['C-1001', 'C-1002', 'C-1003']);
    expect(sortCandidates(lines, 'Longest in queue').map((c) => c.code)).toEqual(['C-1001', 'C-1002', 'C-1003']);
  });
});

describe('filterCandidates', () => {
  const closed = home({ requisition: { ...home().requisition, id: 'r2', code: 'REQ-2000', status: 'Closed' }, candidates: [{ id: 'x', code: 'C-2001', queue: 'Hold' }], log: [], cards: [] });
  const all = listedCandidates([home(), closed]);

  it('shows open requisitions by default', () => {
    expect(filterCandidates(all, ALL_CANDIDATES).map((c) => c.code)).toEqual(['C-1002', 'C-1001', 'C-1003']);
    expect(filterCandidates(all, { ...ALL_CANDIDATES, show: 'Closed' }).map((c) => c.code)).toEqual(['C-2001']);
  });

  it('filters by queue (no queue counts as Unscreened), requisition and search', () => {
    expect(filterCandidates(all, { ...ALL_CANDIDATES, queue: 'Unscreened' }).map((c) => c.code)).toEqual(['C-1003']);
    expect(filterCandidates(all, { ...ALL_CANDIDATES, show: 'All', requisitionId: 'r2' }).map((c) => c.code)).toEqual(['C-2001']);
    expect(filterCandidates(all, { ...ALL_CANDIDATES, search: '1001' }).map((c) => c.code)).toEqual(['C-1001']);
    expect(filterCandidates(all, { ...ALL_CANDIDATES, show: 'All', search: 'req-2000' }).map((c) => c.code)).toEqual(['C-2001']);
  });
});

describe('scorecardStatus and timeInQueue', () => {
  it('says status in words, never ratings', () => {
    const cards = home().cards;
    expect(scorecardStatus([])).toBe('None assigned');
    expect(scorecardStatus(cards)).toBe('1 of 2 in');
    expect(scorecardStatus(cards.map((c) => ({ ...c, submitted: true })))).toBe('All 2 in');
  });

  it('says how long in the queue', () => {
    expect(timeInQueue(null, now)).toBeNull();
    expect(timeInQueue(ago(0), now)).toBe('Today');
    expect(timeInQueue(ago(1), now)).toBe('1 day');
    expect(timeInQueue(ago(4), now)).toBe('4 days');
  });
});
