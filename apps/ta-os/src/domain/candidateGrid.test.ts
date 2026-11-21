import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { candidateRows, interviewSummary, requisitionRecruiters } from './candidateGrid';
import type { ApplicationLine } from './candidates';

const now = new Date(2026, 10, 21, 12, 0, 0);
const at = (days: number) => new Date(2026, 10, 21 + days, 17, 0, 0).toISOString();

const home = {
  requisition: { recruiterId: 'rec', hiringManagerId: 'hm' },
  team: [
    { id: 't1', userId: 'rec2', role: 'Recruiter' },
    { id: 't2', userId: 'hm2', role: 'Hiring manager' },
    { id: 't3', userId: 'rec', role: 'Recruiter' },
  ],
  users: { rec: 'Recruiter 1', rec2: 'Recruiter 2', hm: 'Hiring Manager 1', p1: 'Panel 1', p2: 'Panel 2' },
} as unknown as HomeData;

const line = (over: Partial<ApplicationLine>): ApplicationLine => ({
  id: 'a1', candidateId: null, code: 'C-0001', queue: 'Unscreened', since: null, cards: [], outcome: null, latest: null, recruiterId: null, ...over,
});
const card = (id: string, interviewerId: string, submitted: boolean, dueAt: string | null) => ({
  id, applicationId: 'a1', interviewerId, submitted, dueAt, kitVersion: 1,
});
const row = (over: Partial<ApplicationLine>, kitPublished = true) => candidateRows(home, [line(over)], kitPublished, now)[0]!;

describe('requisitionRecruiters', () => {
  it('offers the primary recruiter, then recruiters on the hiring team, once each', () => {
    expect(requisitionRecruiters(home)).toEqual([
      { id: 'rec', name: 'Recruiter 1' },
      { id: 'rec2', name: 'Recruiter 2' },
    ]);
  });
});

describe('candidateRows', () => {
  it('starts with matching, then moving out of the AI queue, then a recruiter', () => {
    expect(row({ queue: 'Unscreened' })).toMatchObject({ screening: { matched: false }, next: 'run matching', moves: [] });
    expect(row({ queue: 'Strong evidence' })).toMatchObject({ screening: { matched: true, queue: 'Strong evidence' }, next: 'move', moves: ['MoveToInterview', 'PutOnHold'] });
    expect(row({ queue: 'Interview' }).next).toBe('assign recruiter');
  });

  it('offers interviewers only in Interview with a published kit, and says why not', () => {
    expect(row({ queue: 'Interview', recruiterId: 'rec' })).toMatchObject({ addInterviewer: null, next: 'add interviewer' });
    expect(row({ queue: 'Interview', recruiterId: 'rec' }, false)).toMatchObject({ addInterviewer: 'Publish the interview kit first.', next: null });
    expect(row({ queue: 'Hold', recruiterId: 'rec' }).addInterviewer).toBe('Move to Interview first.');
  });

  it("shows each interviewer's kit as sent, overdue or submitted, and asks for the outcome once all are in", () => {
    const waiting = row({ queue: 'Interview', recruiterId: 'rec', cards: [card('s1', 'p1', true, at(-3)), card('s2', 'p2', false, at(-2))] });
    expect(waiting.interviewers.map((i) => [i.name, i.text])).toEqual([
      ['Panel 1', 'Submitted'],
      ['Panel 2', 'Overdue · 2 days'],
    ]);
    expect(waiting).toMatchObject({ outcome: 'waiting', next: null });
    expect(interviewSummary(waiting)).toBe('1 of 2 submitted');
    const sent = row({ queue: 'Interview', recruiterId: 'rec', cards: [card('s3', 'p1', false, at(6))] });
    expect(sent.interviewers[0]!.text).toMatch(/^Kit sent · due /);
    const ready = row({ queue: 'Interview', recruiterId: 'rec', cards: [card('s1', 'p1', true, null)] });
    expect(ready).toMatchObject({ outcome: 'ready', next: 'record outcome' });
  });

  it('offers nothing more once the outcome is recorded', () => {
    const done = row({ queue: 'Interview', recruiterId: 'rec', outcome: { action: 'Proceed', by: 'Hiring Manager 1', at: at(0), reason: 'Strong on operations' } });
    expect(done).toMatchObject({ outcome: 'recorded', next: null, moves: [], addInterviewer: 'The outcome is recorded.' });
  });
});
