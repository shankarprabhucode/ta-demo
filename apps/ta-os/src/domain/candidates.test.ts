import { describe, expect, it } from 'vitest';
import type { HomeData, LogRow } from '../data/types';
import {
  ALL_CANDIDATES,
  addableCandidates,
  applicationLines,
  arriving,
  filterApplications,
  listedApplications,
  otherApplications,
  people,
  removeBlocker,
  scorecardStatus,
  sortApplications,
  timeInQueue,
} from './candidates';

const now = new Date('2026-11-08T12:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const log = (over: Partial<LogRow>): LogRow => ({
  id: 'l', kind: 'Transition', action: null, from: null, to: null, actorId: null, source: null, comment: null,
  artifact: null, artifactVersion: null, applicationId: null, occurredAt: null, ...over,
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
  applications: [
    { id: 'a2', candidateId: 'p2', code: 'C-1002', queue: 'Interview' },
    { id: 'a1', candidateId: 'p1', code: 'C-1001', queue: 'Unclear' },
    { id: 'a3', candidateId: 'p3', code: 'C-1003', queue: null },
  ],
  log: [
    log({ id: 'l1', applicationId: 'a2', action: 'MoveToInterview', to: 'Interview', actorId: 'rec', occurredAt: ago(3) }),
    log({ id: 'l2', applicationId: 'a1', to: 'Unclear', occurredAt: ago(5) }),
    log({ id: 'l3', kind: 'Outcome', applicationId: 'a2', action: 'Hire', actorId: 'hm', comment: ' Strong on every criterion ', occurredAt: ago(1) }),
  ],
  scorecards: { submitted: 1, pending: 1 },
  cards: [
    { id: 's1', applicationId: 'a2', interviewerId: 'p1', submitted: true, dueAt: null, kitVersion: 1 },
    { id: 's2', applicationId: 'a2', interviewerId: 'hm', submitted: false, dueAt: null, kitVersion: 1 },
  ],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', p1: 'Panel 1' },
  ...over,
});

// C-1001 has also applied to REQ-2000 (closed); C-2001 only there.
const closed = home({
  requisition: { ...home().requisition, id: 'r2', code: 'REQ-2000', status: 'Closed' },
  applications: [
    { id: 'b1', candidateId: 'p1', code: 'C-1001', queue: 'Hold' },
    { id: 'b2', candidateId: 'p9', code: 'C-2001', queue: 'Interview' },
  ],
  log: [],
  cards: [],
});
const all = listedApplications([home(), closed]);

describe('applicationLines', () => {
  it('joins queue time, scorecards, outcome and the latest activity per application', () => {
    const [a2, a1, a3] = applicationLines(home());
    expect(a2).toMatchObject({ code: 'C-1002', candidateId: 'p2', since: ago(3), outcome: { action: 'Hire', by: 'Hiring Manager 1', reason: 'Strong on every criterion' } });
    expect(a2!.cards.map((c) => c.id)).toEqual(['s1', 's2']);
    expect(a2!.latest?.sentence).toBe('Hiring Manager 1 recorded Hire for C-1002');
    expect(a1).toMatchObject({ since: ago(5), outcome: null, cards: [] });
    expect(a3).toMatchObject({ since: null, latest: null });
  });

  it('prefers the time the loader worked out', () => {
    const h = home({ applications: [{ id: 'a1', candidateId: 'p1', code: 'C-1001', queue: 'Unclear', since: ago(7) }] });
    expect(applicationLines(h)[0]!.since).toBe(ago(7));
  });
});

describe('sortApplications', () => {
  it('sorts by code, or by time in queue with no time last', () => {
    const lines = applicationLines(home());
    expect(sortApplications(lines, 'Candidate ID').map((c) => c.code)).toEqual(['C-1001', 'C-1002', 'C-1003']);
    expect(sortApplications(lines, 'Longest in queue').map((c) => c.code)).toEqual(['C-1001', 'C-1002', 'C-1003']);
  });
});

describe('filterApplications', () => {
  it('shows open requisitions by default', () => {
    expect(filterApplications(all, ALL_CANDIDATES).map((c) => c.id)).toEqual(['a2', 'a1', 'a3']);
    expect(filterApplications(all, { ...ALL_CANDIDATES, show: 'Closed' }).map((c) => c.id)).toEqual(['b1', 'b2']);
  });

  it('filters by queue (no queue counts as Unscreened), requisition and search', () => {
    expect(filterApplications(all, { ...ALL_CANDIDATES, queue: 'Unscreened' }).map((c) => c.code)).toEqual(['C-1003']);
    expect(filterApplications(all, { ...ALL_CANDIDATES, show: 'All', requisitionId: 'r2' }).map((c) => c.id)).toEqual(['b1', 'b2']);
    expect(filterApplications(all, { ...ALL_CANDIDATES, search: '1001' }).map((c) => c.id)).toEqual(['a1']);
    expect(filterApplications(all, { ...ALL_CANDIDATES, show: 'All', search: 'req-2000' }).map((c) => c.id)).toEqual(['b1', 'b2']);
  });
});

describe('people', () => {
  it('groups applications by candidate, one entry per person', () => {
    const list = people(all, 'Candidate ID');
    expect(list.map((p) => p.code)).toEqual(['C-1001', 'C-1002', 'C-1003', 'C-2001']);
    expect(list[0]!.applications.map((a) => a.requisition.code)).toEqual(['REQ-1000', 'REQ-2000']);
  });

  it('sorts by the longest wait among their applications', () => {
    expect(people(listedApplications([home()]), 'Longest in queue').map((p) => p.code)).toEqual(['C-1001', 'C-1002', 'C-1003']);
  });

  it('finds the other applications and who can be added here', () => {
    expect(otherApplications(all, 'p1', 'r1').map((a) => a.id)).toEqual(['b1']);
    expect(otherApplications(all, null, 'r1')).toEqual([]);
    expect(addableCandidates(all, 'r1').map((p) => p.code)).toEqual(['C-2001']);
    expect(addableCandidates(all, 'r2').map((p) => p.code)).toEqual(['C-1002', 'C-1003']);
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

describe('removeBlocker', () => {
  it('removes only an application nobody has acted on', () => {
    const [a2, a1, a3] = applicationLines(home());
    expect(removeBlocker(a3!)).toBeNull();
    expect(removeBlocker(a1!)).toMatch(/screened \(Unclear\)/);
    expect(removeBlocker(a2!)).toMatch(/outcome is recorded/);
    expect(removeBlocker({ ...a3!, cards: home().cards })).toMatch(/Interviewers are assigned/);
  });
});

describe('a candidate who has just arrived (ADR 0022)', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const line = (minutesAgo: number, queue: string | null = null, outcome: unknown = null) => ({ queue, outcome, since: new Date(now - minutesAgo * 60_000).toISOString() });
  it('is one not matched yet, added in the last ten minutes', () => {
    expect(arriving(line(1), now)).toBe(true);
    expect(arriving(line(9, 'Unscreened'), now)).toBe(true);
    expect(arriving(line(11), now)).toBe(false);
    expect(arriving(line(1, 'Mixed'), now)).toBe(false);
    expect(arriving(line(1, null, 'Hold'), now)).toBe(false);
    expect(arriving({ queue: null, since: null }, now)).toBe(false);
  });
});

