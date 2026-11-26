import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { decisions, roleLabel, rolesOn, sla, splitWork } from './work';

const now = new Date('2026-11-07T12:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Interviewing', level: 'Senior', location: 'Toronto',
    hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: ago(4), requestedAction: null, lastRun: null, rowVersion: '1',
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: { id: 'kit5', table: 'ta_interviewkit', version: 5, status: 'Published', decidedAt: ago(1), decidedById: 'hm' },
  applications: [
    { id: 'c1', candidateId: null, code: 'C-1001', queue: 'Interview', since: ago(3) },
    { id: 'c2', candidateId: null, code: 'C-1002', queue: 'Interview', since: ago(3) },
    { id: 'c4', candidateId: null, code: 'C-1004', queue: 'Unclear', since: ago(4) },
    { id: 'c5', candidateId: null, code: 'C-1005', queue: 'Unclear', since: ago(4) },
  ],
  log: [],
  scorecards: { submitted: 1, pending: 2 },
  cards: [
    { id: 's1', applicationId: 'c1', interviewerId: 'p1', submitted: true, dueAt: null, kitVersion: 5 },
    { id: 's2', applicationId: 'c2', interviewerId: 'hm', submitted: false, dueAt: '2026-11-10T17:00:00Z', kitVersion: 4 },
    { id: 's3', applicationId: 'c4', interviewerId: 'p1', submitted: false, dueAt: null, kitVersion: 5 },
  ],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', p1: 'Panel 1' },
  ...over,
});

describe('sla', () => {
  it('stays neutral until the last day, then due, then overdue by days', () => {
    expect(sla(1, 2)).toEqual({ kind: 'onTime', text: '1 day' });
    expect(sla(2, 2)).toEqual({ kind: 'dueSoon', text: 'Due today' });
    expect(sla(4, 2)).toEqual({ kind: 'overdue', text: 'Overdue · 2 days' });
  });
});

describe('decisions', () => {
  it('names the action, its scope and its owner', () => {
    const all = decisions(home(), now);
    const move = all.find((d) => d.type === 'MoveScreened')!;
    expect(move).toMatchObject({ title: 'Screen 2 candidates: move to Interview or Hold', assigneeId: 'rec', verb: 'Open pipeline' });
    expect(move.scope).toContain('C-1004, C-1005');
    expect(move.sla.kind).toBe('overdue');
  });

  it('splits outcomes into ready and blocked, and says what blocks them', () => {
    const outcomes = decisions(home(), now).filter((d) => d.type === 'RecordOutcome');
    expect(outcomes.map((d) => [d.title, d.blocker === null])).toEqual([
      ['Record outcome for C-1001', true],
      ['Record outcome for C-1002', false],
    ]);
    expect(outcomes[1]!.blocker).toBe('1 scorecard still pending from Hiring Manager 1 · earliest due Tue, Nov 10 · 1 interviewer still on kit v4');
  });

  it('gives the viewer only what they can act on now; the rest waits, by requisition', () => {
    const work = splitWork(decisions(home(), now), 'rec');
    expect(work.actNow.map((d) => d.type)).toEqual(['MoveScreened']);
    expect(work.waiting).toHaveLength(1);
    expect(work.waiting[0]!.decisions.map((d) => d.type)).toEqual(['RecordOutcome', 'RecordOutcome']);
  });

  it('labels roles without granting anything', () => {
    expect(rolesOn(home(), 'hm')).toEqual({ hiringManager: true, recruiter: false, interviewer: true });
    expect(roleLabel([home()], 'rec')).toBe('Recruiter');
  });
});
