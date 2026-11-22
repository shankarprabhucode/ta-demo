import { describe, expect, it } from 'vitest';
import type { LogRow } from '../data/types';
import { activity, activityLine } from './activity';

const row = (over: Partial<LogRow>): LogRow => ({
  id: crypto.randomUUID(), kind: 'Transition', action: null, from: null, to: null, actorId: null, source: null, comment: null,
  artifact: null, artifactVersion: null, applicationId: null, occurredAt: null, ...over,
});
const users = { hm: 'Hiring Manager 1', rec: 'Recruiter 1' };
const codes = { c1: 'C-1001' };

describe('activity sentences', () => {
  it('writes events as sentences, never raw event names', () => {
    const line = (r: Partial<LogRow>) => activityLine(row(r), users, codes).sentence;
    expect(line({ kind: 'Decision', action: 'LockCriteria', actorId: 'hm', artifact: 'Criteria version', artifactVersion: 11 })).toBe('Hiring Manager 1 locked criteria v11');
    expect(line({ kind: 'Decision', action: 'Approve', actorId: 'hm', artifact: 'JD version', artifactVersion: 2 })).toBe('Hiring Manager 1 approved JD v2');
    expect(line({ kind: 'Transition', action: 'MoveToInterview', actorId: 'rec', applicationId: 'c1' })).toBe('Recruiter 1 moved C-1001 to Interview');
    expect(line({ kind: 'Transition', action: 'StartScreening', from: 'Criteria locked', to: 'Screening' })).toBe('Stage moved from Criteria to Screening');
    expect(line({ kind: 'Outcome', action: 'Proceed', actorId: 'hm', applicationId: 'c1', comment: 'Strong panel' })).toBe('Hiring Manager 1 recorded Proceed for C-1001');
    expect(line({ kind: 'Access', action: 'ViewOriginalResume', actorId: 'rec', applicationId: 'c1' })).toBe("Recruiter 1 opened C-1001's original resume");
  });

  it('words video interview steps, crediting the candidate for their own steps', () => {
    const line = (action: string, actorId: string | null = 'rec') =>
      activityLine(row({ action, actorId, applicationId: 'c1', artifact: 'Video interview', from: 'Invited', to: 'In progress' }), users, codes).sentence;
    expect(line('Invite')).toBe('Recruiter 1 invited C-1001 to a video interview');
    expect(line('Start', null)).toBe('C-1001 started the video interview');
    expect(line('Submit', null)).toBe('C-1001 submitted the video interview');
    expect(line('MarkReviewed', 'hm')).toBe("Hiring Manager 1 marked C-1001's video interview reviewed");
    expect(line('Expire', null)).toBe("C-1001's video interview link expired");
    expect(line('Withdraw')).toBe("Recruiter 1 withdrew C-1001's video interview");
  });

  it('flags an outcome without a reason', () => {
    expect(activityLine(row({ kind: 'Outcome', action: 'Proceed', actorId: 'hm', applicationId: 'c1' }), users, codes).missingReason).toBe(true);
  });

  it('filters by decisions, stage changes and reminders, newest first', () => {
    const log = [
      row({ id: 'a', kind: 'Decision', action: 'Publish', occurredAt: '2026-11-01' }),
      row({ id: 'b', kind: 'Transition', from: 'Draft', to: 'Criteria review', occurredAt: '2026-11-02' }),
      row({ id: 'c', kind: 'Transition', applicationId: 'c1', action: 'PutOnHold', occurredAt: '2026-11-03' }),
      row({ id: 'd', kind: 'Reminder', occurredAt: '2026-11-04' }),
    ];
    expect(activity(log, 'All', users, codes).map((l) => l.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(activity(log, 'Decisions', users, codes).map((l) => l.id)).toEqual(['c', 'a']);
    expect(activity(log, 'Stage changes', users, codes).map((l) => l.id)).toEqual(['b']);
    expect(activity(log, 'Reminders', users, codes).map((l) => l.id)).toEqual(['d']);
  });
});
