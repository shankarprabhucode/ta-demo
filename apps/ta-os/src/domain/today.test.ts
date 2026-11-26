import { describe, expect, it } from 'vitest';
import type { HomeData, InboxMessage, InterviewRow, LogRow, MyInterviewRow, ScreeningAnswerRow } from '../data/types';
import { activityDays } from './activity';
import { dateAndTime, ensureInterviewLevel } from './interviews';
import { applicationAnswers, ensureScreenLevel, questionKey } from './screeningForm';
import { buildToday, interviewWeek } from './today';

// Midday, so the local date is the same in every time zone the tests run in.
const now = new Date('2026-11-25T12:00:00Z');
const ago = (days: number, hours = 0) => new Date(now.getTime() - days * 86_400_000 - hours * 3_600_000).toISOString();

const interview = (over: Partial<InterviewRow>): InterviewRow => ({
  id: 'iv1', requisitionId: 'r1', applicationId: 'c1', levelId: 'lv1', interviewerId: 'p1', scheduledAt: ago(3), status: 'Scheduled', kitId: null, rating: null, recommendation: null,
  feedback: null, submittedAt: null, rowVersion: '1', ...over,
});
const outcome: LogRow = { id: 'o1', kind: 'Outcome', action: 'Proceed', from: null, to: null, actorId: 'hm', source: 'App', comment: 'Strong', artifact: null, artifactVersion: null, applicationId: 'c3', occurredAt: ago(1) };

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: { id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Interviewing', level: 'Senior', location: 'Toronto', hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: ago(20), requestedAction: null, lastRun: null, rowVersion: '1' },
  jd: null,
  criteria: null,
  brief: { id: 'b1', table: 'ta_marketbrief', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: ago(5) },
  kit: null,
  applications: [
    { id: 'c1', candidateId: 'p1', code: 'C-1001', queue: 'Interview', since: ago(6) },
    { id: 'c2', candidateId: 'p2', code: 'C-1002', queue: 'Interview', since: ago(9) },
    { id: 'c3', candidateId: 'p3', code: 'C-1003', queue: 'Interview', since: ago(9) },
    { id: 'c4', candidateId: 'p4', code: 'C-1004', queue: 'Unclear', since: ago(4) },
    { id: 'c5', candidateId: 'p5', code: 'C-1005', queue: 'Unscreened', since: ago(1) },
    { id: 'c6', candidateId: 'p6', code: 'C-1006', queue: 'Interview', since: ago(2) },
  ],
  log: [outcome],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  interviews: [
    interview({}),
    interview({ id: 'iv2', applicationId: 'c6', interviewerId: 'hm', status: 'Feedback submitted', recommendation: 'Move ahead', feedback: 'Clear', submittedAt: ago(1) }),
    interview({ id: 'iv3', applicationId: 'c6', status: 'Cancelled' }),
  ],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', p1: 'Panel 1' },
  ...over,
});
const message = (over: Partial<InboxMessage>): InboxMessage => ({ id: 'm1', subject: 'Application', sender: 'someone@demo.test', receivedAt: ago(1), status: 'Unmatched', detail: null, sourceId: null, requisitionId: null, applicationId: null, attachmentName: 'resume.pdf', ...over });

describe('Today', () => {
  it("lists the viewer's own decisions, the candidates to screen, and counts the inbox and the pipeline", () => {
    const mine: MyInterviewRow[] = [{ ...interview({ id: 'iv9', interviewerId: 'rec' }), requisitionCode: 'REQ-1000', roleTitle: 'Senior data engineer', candidateCode: 'C-1001', level: 'Interview' }];
    const today = buildToday({ homes: [home()], viewerId: 'rec', myInterviews: mine, inbox: [message({}), message({ id: 'm2', status: 'No resume', attachmentName: null })], now });
    expect(today.scoped).toBe(true);
    // The recruiter acknowledges the research; what they screen has its own list.
    expect(today.decisions.map((d) => d.type)).toEqual(['AcknowledgeBrief']);
    expect(today.scorecards.map((v) => v.id)).toEqual(['iv9']);
    expect(today.toScreen).toMatchObject([{ reqLabel: 'REQ-1000 Senior data engineer', count: 1 }]);
    expect(today.toAssign).toBe(1);
    expect(today.noResume).toBe(1);
    expect(today.pipeline).toEqual([
      { column: 'New', count: 1 },
      { column: 'Recruiter screen', count: 1 },
      { column: 'Interview', count: 3 },
      { column: 'Outcome', count: 1 },
    ]);
    expect(today.summary).toBe('2 decisions, 1 candidate to screen, 1 application to assign');
  });

  it('covers every open requisition for someone with no role on any, and says when nothing waits', () => {
    const quiet = buildToday({ homes: [home({ brief: null, applications: [], interviews: [], log: [] })], viewerId: 'someone', myInterviews: [], inbox: [], now });
    expect(quiet.scoped).toBe(false);
    expect(quiet.summary).toBe('nothing is waiting on you');
  });
});

describe('Interviews week', () => {
  it('sorts candidates into to schedule, outstanding and ready, and never counts a cancelled interview', () => {
    const week = interviewWeek([home(), home({ requisition: { ...home().requisition, id: 'r9', status: 'Closed' } })], now, now);
    expect(week.days).toHaveLength(7);
    // C-1002 is in Interview with nothing scheduled; C-1003 has its outcome already.
    expect(week.toSchedule.map((c) => c.code)).toEqual(['C-1002']);
    expect(week.outstanding.map((x) => [x.code, x.interviewer, x.sla.kind])).toEqual([['C-1001', 'Panel 1', 'overdue']]);
    expect(week.ready.map((c) => [c.code, c.scorecards])).toEqual([['C-1006', 1]]);
    expect(week.scheduled.every((x) => x.interview.status === 'Scheduled')).toBe(true);
  });
});

describe('Activity by day', () => {
  const row = (over: Partial<LogRow>): LogRow => ({ id: 'l1', kind: 'Reminder', action: 'Lock criteria', from: null, to: null, actorId: null, source: 'Flow', comment: null, artifact: null, artifactVersion: null, applicationId: null, occurredAt: ago(0, 1), ...over });
  const log = [row({}), row({ id: 'l2', occurredAt: ago(0, 2) }), row({ id: 'l3', kind: 'Decision', action: 'LockCriteria', actorId: 'hm', artifact: 'Criteria version', artifactVersion: 2, occurredAt: ago(1) }), { ...outcome, action: 'Close', applicationId: 'c1' }];
  const users = { hm: 'Hiring Manager 1' };

  it('groups by day, newest first, and folds a line repeated in a row into one with its count', () => {
    const days = activityDays(log, 'All', true, users, { c1: 'C-1001' }, now);
    expect(days.map((d) => d.label)).toEqual(['Today', 'Yesterday']);
    expect(days[0]!.entries.map((e) => [e.line.sentence, e.count])).toEqual([['Reminder sent: Lock criteria', 2]]);
    expect(activityDays(log, 'All', false, users, {}, now)[0]!.entries).toHaveLength(2);
  });

  it('filters decisions and automated steps, and words Close as Do not proceed', () => {
    const decisions = activityDays(log, 'Decisions', true, users, { c1: 'C-1001' }, now).flatMap((d) => d.entries.map((e) => e.line.sentence));
    expect(decisions).toEqual(expect.arrayContaining(['Hiring Manager 1 locked criteria v2', 'Hiring Manager 1 recorded Do not proceed for C-1001']));
    expect(activityDays(log, 'Automated', true, users, {}, now).flatMap((d) => d.entries)).toHaveLength(1);
    expect(activityDays(log, 'Moves', true, users, {}, now)).toEqual([]);
  });
});

describe('Rounds made on first use', () => {
  const levels = () => {
    const rows: { id: string; name: string; ordinal: number; lengthMinutes: number | null; focus: string | null; roundType: 'Interview' | 'Recruiter screen' }[] = [];
    return {
      rows,
      listLevels: async () => rows.map((r) => ({ ...r })),
      addLevel: async (_req: string, input: { name: string; lengthMinutes: number | null; focus: string | null; roundType?: 'Interview' | 'Recruiter screen' }) => {
        rows.push({ id: `lv${rows.length + 1}`, ordinal: rows.length + 1, ...input, roundType: input.roundType ?? 'Interview' });
      },
      reorderLevels: async (ids: string[]) => ids.forEach((id, i) => (rows.find((r) => r.id === id)!.ordinal = i + 1)),
    };
  };

  it('adds the one Interview round and the Recruiter screen round only when missing, the screen first', async () => {
    const data = levels();
    const interviewId = await ensureInterviewLevel(data, 'r1');
    expect(await ensureInterviewLevel(data, 'r1')).toBe(interviewId);
    const screenId = await ensureScreenLevel(data, 'r1');
    expect(await ensureScreenLevel(data, 'r1')).toBe(screenId);
    expect(data.rows.sort((a, b) => a.ordinal - b.ordinal).map((r) => r.name)).toEqual(['Recruiter screen', 'Interview']);
    // Interviews are never scheduled on the screening round.
    expect(await ensureInterviewLevel(data, 'r1')).toBe(interviewId);
  });

  it('reads the answers recorded on an application, apart from those of an old screen interview', () => {
    const answer = (over: Partial<ScreeningAnswerRow>): ScreeningAnswerRow => ({ id: 'a1', interviewId: null, applicationId: 'c1', questionId: 'q1', question: 'Notice period, in days', answerType: 'Number', answer: '60', answeredBy: null, answeredAt: null, ...over });
    expect(applicationAnswers([answer({}), answer({ id: 'a2', interviewId: 'iv1', questionId: 'q2' }), answer({ id: 'a3', applicationId: 'c2', questionId: 'q3' })], 'c1')).toEqual({ q1: '60' });
    expect(questionKey({ text: '  Notice Period, in days ' })).toBe('notice period, in days');
    expect(dateAndTime(null)).toEqual({ date: '', time: '10:00' });
    expect(dateAndTime('not a date').date).toBe('');
  });
});
