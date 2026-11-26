import { describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../data/fake';
import type { InterviewLevel, InterviewRow, MyInterviewRow } from '../data/types';
import { InterviewRefusedError, allFeedbackIn, candidatePlan, feedbackDue, interviewsOn, moveLevel, scheduleBlocker, scheduleInterview, submitFeedback } from './interviews';

const row = (over: Partial<InterviewRow>): InterviewRow => ({
  id: 'v', requisitionId: 'r1', applicationId: 'a1', levelId: 'l1', interviewerId: 'p1', scheduledAt: '2026-11-20T10:00:00Z', status: 'Scheduled',
  kitId: 'k1', rating: null, feedback: null, submittedAt: null, rowVersion: '1', ...over,
});
const mine = (over: Partial<InterviewRow>): MyInterviewRow => ({ ...row(over), requisitionCode: 'REQ-1', roleTitle: 'Role', candidateCode: 'C-1', level: 'L1' });
const levels: InterviewLevel[] = [
  { id: 'l2', name: 'L2', ordinal: 2, lengthMinutes: null, focus: null, roundType: 'Interview' },
  { id: 'l1', name: 'L1', ordinal: 1, lengthMinutes: 60, focus: null, roundType: 'Interview' },
];

describe('interview plan', () => {
  it('lists one candidate per level in order, cancelled interviews last', () => {
    const plan = candidatePlan(levels, [row({ id: 'x', status: 'Cancelled' }), row({ id: 'y' }), row({ id: 'z', applicationId: 'a2' })], 'a1');
    expect(plan.map((p) => p.level.name)).toEqual(['L1', 'L2']);
    expect(plan[0]!.interviews.map((v) => v.id)).toEqual(['y', 'x']);
    expect(plan[1]!.interviews).toEqual([]);
  });

  it('says why an interview cannot be scheduled yet', () => {
    expect(scheduleBlocker({ queue: 'Hold', kitId: 'k', levels: 2 })).toMatch(/Move the candidate to Interview first; they are in Hold/);
    expect(scheduleBlocker({ queue: 'Interview', kitId: null, levels: 2 })).toMatch(/Publish the interview kit/);
    expect(scheduleBlocker({ queue: 'Interview', kitId: 'k', levels: 0 })).toMatch(/Plan the interview levels/);
    expect(scheduleBlocker({ queue: 'Interview', kitId: 'k', levels: 1 })).toBeNull();
  });

  it('moves a level up or down, and leaves the ends alone', () => {
    expect(moveLevel(levels, 'l2', -1)).toEqual(['l2', 'l1']);
    expect(moveLevel(levels, 'l1', -1)).toEqual(['l1', 'l2']);
  });
});

describe('scheduling and feedback', () => {
  it('schedules with an interviewer and a date, and refuses without either', async () => {
    const data = createFakeData();
    const spy = vi.spyOn(data, 'scheduleInterview');
    const base = { requisitionId: 'r1', applicationId: 'c6', levelId: 'lv1', kitId: 'kit2', actorId: 'u2' };
    await expect(scheduleInterview(data, { ...base, interviewerId: null, date: '2026-12-01', time: '10:00' })).rejects.toBeInstanceOf(InterviewRefusedError);
    await expect(scheduleInterview(data, { ...base, interviewerId: 'p1', date: '', time: '' })).rejects.toThrow('Choose the date');
    await scheduleInterview(data, { ...base, interviewerId: 'p1', date: '2026-12-01', time: '10:30' });
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ interviewerId: 'p1', scheduledAt: new Date('2026-12-01T10:30:00').toISOString() }));
    expect((await data.listInterviews('r1')).some((v) => v.applicationId === 'c6' && v.status === 'Scheduled')).toBe(true);
  });

  it('takes feedback only from the interviewer, with a rating and words', async () => {
    const data = createFakeData();
    const v = (await data.listInterviews('r1')).find((x) => x.id === 'iv2')!;
    await expect(submitFeedback(data, v, '3 Meets', 'Good', 'u2')).rejects.toThrow('Only the interviewer');
    await expect(submitFeedback(data, v, null, 'Good', 'p2')).rejects.toThrow('overall rating');
    await expect(submitFeedback(data, v, '3 Meets', '  ', 'p2')).rejects.toThrow('Write the feedback');
    await submitFeedback(data, v, '4 Exceeds', 'Clear ownership of the platform roadmap.', 'p2');
    expect((await data.listInterviews('r1')).find((x) => x.id === 'iv2')).toMatchObject({ status: 'Feedback submitted', rating: '4 Exceeds' });
  });

  it('knows when all feedback is in, ignoring cancelled interviews', () => {
    expect(allFeedbackIn([row({ status: 'Feedback submitted' }), row({ status: 'Cancelled' })])).toBe(true);
    expect(allFeedbackIn([row({ status: 'Feedback submitted' }), row({})])).toBe(false);
    expect(allFeedbackIn([row({ status: 'Cancelled' })])).toBe(false);
  });

  it("lists the feedback an interviewer owes and the day's interviews", () => {
    const now = new Date('2026-11-21T12:00:00Z');
    const list = [mine({ id: 'past' }), mine({ id: 'later', scheduledAt: '2026-11-25T10:00:00Z' }), mine({ id: 'done', status: 'Feedback submitted' })];
    expect(feedbackDue(list, now).map((v) => v.id)).toEqual(['past']);
    expect(interviewsOn(list, new Date('2026-11-25T15:00:00Z')).map((v) => v.id)).toEqual(['later']);
  });
});
