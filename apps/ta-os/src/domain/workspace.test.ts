import { describe, expect, it } from 'vitest';
import type { CalendarEvent, HomeData, InboxMessage, TaskRow } from '../data/types';
import { codesIn, eventsOn, linkEvent, suggestedSubject, weekOf } from './calendar';
import { buildMyDay, requisitionLines } from './myday';
import { inboxItems, scorecardItems, sortWork, submittedScorecardItems, taskItems, taskProblems, whenDue, workLists } from './tasks';

// Noon local time, so "today" is the same calendar day in every time zone the tests run in.
const now = new Date(2026, 10, 21, 12, 0, 0);
const at = (days: number, hour = 12) => new Date(2026, 10, 21 + days, hour, 0, 0).toISOString();

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Interviewing', level: 'Senior', location: 'Toronto',
    hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: at(-10), requestedAction: null, lastRun: null, rowVersion: '1',
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: { id: 'kit1', table: 'ta_interviewkit', version: 1, status: 'Published', decidedAt: at(-2), decidedById: 'hm' },
  applications: [
    { id: 'a1', candidateId: null, code: 'C-0001', queue: 'Interview', since: at(-3) },
    { id: 'a2', candidateId: null, code: 'C-0002', queue: 'Unscreened', since: at(-1) },
    { id: 'a3', candidateId: null, code: 'C-0003', queue: null, since: at(-1) },
  ],
  log: [],
  scorecards: { submitted: 0, pending: 2 },
  cards: [
    { id: 's1', applicationId: 'a1', interviewerId: 'rec', submitted: false, dueAt: at(0, 17), kitVersion: 1 },
    { id: 's2', applicationId: 'a1', interviewerId: 'rec', submitted: false, dueAt: at(-2), kitVersion: 1 },
    { id: 's3', applicationId: 'a1', interviewerId: 'p1', submitted: false, dueAt: at(0), kitVersion: 1 },
  ],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', p1: 'Panel 1' },
  ...over,
});

const message = (over: Partial<InboxMessage>): InboxMessage => ({
  id: 'm1', subject: 'Application: data engineer', sender: 'jobs@example.com', receivedAt: at(-1), status: 'Unmatched',
  detail: null, sourceId: 's', requisitionId: null, applicationId: null, attachmentName: 'cv.pdf', ...over,
});

const task = (over: Partial<TaskRow>): TaskRow => ({
  id: 't1', title: 'Call the agency', dueAt: null, priority: 'Normal', status: 'Open', ownerId: 'rec', requisitionId: null,
  applicationId: null, notes: null, completedAt: null, createdAt: at(-1), ...over,
});

const event = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e1', subject: 'Team sync', start: at(0, 10), end: at(0, 11), isAllDay: false, location: null, joinUrl: null,
  preview: null, organizer: 'Recruiter 1', ...over,
});

describe('whenDue', () => {
  it('is by calendar day: before today overdue, today, later, or no date', () => {
    expect(whenDue(at(-2), now)).toEqual({ when: 'overdue', dueText: 'Overdue · 2 days' });
    expect(whenDue(at(0, 23), now)).toEqual({ when: 'today', dueText: 'Due today' });
    expect(whenDue(at(3), now).when).toBe('upcoming');
    expect(whenDue(null, now)).toEqual({ when: 'someday', dueText: '' });
  });
});

describe('work items', () => {
  it("lists only the viewer's own pending scorecards, with their due dates", () => {
    const items = scorecardItems([home()], 'rec', now);
    expect(items.map((i) => [i.title, i.when])).toEqual([
      ['Submit your scorecard for C-0001', 'today'],
      ['Submit your scorecard for C-0001', 'overdue'],
    ]);
    expect(items[0]!.open).toEqual({ kind: 'scorecard', reqId: 'r1', scorecardId: 's1' });
  });

  it('takes Inbox messages that need a person, due two days after they arrived', () => {
    const items = inboxItems(
      [message({ id: 'm1', receivedAt: at(-3) }), message({ id: 'm2', status: 'Imported' }), message({ id: 'm3', status: 'No resume', receivedAt: at(0) })],
      now,
    );
    expect(items.map((i) => [i.id, i.when])).toEqual([
      ['inbox:m1', 'overdue'],
      ['inbox:m3', 'upcoming'],
    ]);
    expect(items[1]).toMatchObject({ title: 'Application: data engineer', detail: expect.stringMatching(/^No resume attached · jobs@example.com · received /) });
  });

  it("names a personal task's requisition and candidate, and shows done ones as done", () => {
    const items = taskItems(
      [task({ id: 't1', requisitionId: 'r1', applicationId: 'a1', notes: 'Ask about notice period' }), task({ id: 't2', status: 'Done', completedAt: at(-1) })],
      [home()],
      now,
    );
    expect(items[0]).toMatchObject({ reqLabel: 'REQ-1000 Senior data engineer', detail: 'C-0001 · Ask about notice period', done: false });
    expect(items[1]).toMatchObject({ done: true, doneAt: at(-1) });
    expect(items[1]!.dueText).toMatch(/^Done/);
  });

  it('sorts overdue, then today, then by date and priority, undated last', () => {
    const items = taskItems(
      [
        task({ id: 'late', dueAt: at(5) }),
        task({ id: 'none' }),
        task({ id: 'over', dueAt: at(-1) }),
        task({ id: 'todayLow', dueAt: at(0), priority: 'Low' }),
        task({ id: 'todayHigh', dueAt: at(0), priority: 'High' }),
      ],
      [],
      now,
    );
    expect(sortWork(items).map((i) => i.id)).toEqual(['task:over', 'task:todayHigh', 'task:todayLow', 'task:late', 'task:none']);
  });

  it('splits everything on the list for the Tasks page', () => {
    const lists = workLists({
      homes: [home()],
      messages: [message({ receivedAt: at(-5) })],
      tasks: [task({ dueAt: at(1) }), task({ id: 't2', status: 'Done', completedAt: at(0) })],
      viewerId: 'rec',
      now,
    });
    expect(lists.overdue.map((i) => i.kind)).toEqual(expect.arrayContaining(['scorecard', 'inbox']));
    expect(lists.today.map((i) => i.kind)).toContain('scorecard');
    expect(lists.upcoming.map((i) => i.id)).toContain('task:t1');
    expect(lists.done.map((i) => i.id)).toEqual(['task:t2']);
  });

  it('puts submitted scorecards under Done, and leaves the ones to do to the requisitions', () => {
    const card = {
      id: 'sc1', requisitionId: 'r1', requisitionCode: 'REQ-1000', requisitionName: 'Senior data engineer', applicationId: 'a1', candidateCode: 'C-0001',
      kitId: 'kit1', kitVersion: 1, criteriaVersionId: 'cv1', interviewerId: 'rec', submitted: true, dueAt: at(-2), submittedAt: at(-1), overallNotes: null, rowVersion: '1',
    };
    expect(submittedScorecardItems([card, { ...card, id: 'sc2', submitted: false }]).map((i) => [i.id, i.done, i.dueText])).toEqual([['scorecard:sc1', true, expect.stringMatching(/^Submitted/)]]);
    const lists = workLists({ homes: [], messages: [], tasks: [], viewerId: 'rec', now, scorecards: [card] });
    expect(lists.done.map((i) => i.open)).toEqual([{ kind: 'scorecard', reqId: 'r1', scorecardId: 'sc1' }]);
  });

  it('checks a new task', () => {
    expect(taskProblems('  ', null, null)).toEqual(['Say what the task is.']);
    expect(taskProblems('Chase references', null, 'a1')).toEqual(['Choose the requisition of the candidate.']);
    expect(taskProblems('Chase references', 'r1', 'a1')).toEqual([]);
  });
});

describe('calendar', () => {
  it('finds requisition and candidate codes in any letter case, once each', () => {
    expect(codesIn('req-1000 · C-0001 interview with C-0001; see REQ-1000')).toEqual({ reqCodes: ['REQ-1000'], candidateCodes: ['C-0001'] });
    expect(codesIn('Lunch')).toEqual({ reqCodes: [], candidateCodes: [] });
  });

  it('links an event to the requisition and candidate it names', () => {
    const linked = linkEvent(event({ subject: suggestedSubject('REQ-1000', 'C-0001') }), [home()]);
    expect(linked.interview).toEqual({ reqId: 'r1', reqLabel: 'REQ-1000 Senior data engineer', applicationId: 'a1', candidateCode: 'C-0001' });
  });

  it('links a candidate code alone, and leaves an event with no known code alone', () => {
    expect(linkEvent(event({ subject: 'Panel: C-0001' }), [home()]).interview?.applicationId).toBe('a1');
    expect(linkEvent(event({ subject: 'Panel: C-9999' }), [home()]).interview).toBeNull();
    expect(linkEvent(event({ subject: 'Planning' }), [home()]).interview).toBeNull();
  });

  it('reads codes in the body preview too', () => {
    expect(linkEvent(event({ subject: 'Interview', preview: 'For REQ-1000' }), [home()]).interview?.reqId).toBe('r1');
  });

  it('has weeks from Monday and puts an event on each day it touches', () => {
    expect(weekOf(now).map((d) => d.getDay())).toEqual([1, 2, 3, 4, 5, 6, 0]);
    const long = event({ id: 'conf', start: at(-1, 9), end: at(1, 9) });
    const allDay = event({ id: 'day', isAllDay: true, start: at(0, 0), end: at(1, 0) });
    const later = event({ id: 'later', start: at(0, 15), end: at(0, 16) });
    expect(eventsOn([later, long, allDay], now).map((e) => e.id)).toEqual(['day', 'conf', 'later']);
  });
});

describe('My day', () => {
  const day = buildMyDay({
    homes: [home(), home({ requisition: { ...home().requisition, id: 'r2', code: 'REQ-1001', status: 'Closed' }, applications: [] })],
    messages: [message({}), message({ id: 'm2', status: 'Imported' })],
    tasks: [task({ dueAt: at(-1) })],
    events: [event({ id: 'i1', subject: 'REQ-1000 · C-0001 interview', start: at(0, 14), end: at(0, 15) }), event({ id: 'x' }), event({ id: 'tomorrow', subject: 'C-0001', start: at(1), end: at(1, 13) })],
    viewerId: 'rec',
    now,
  });

  it('shows Inbox emails needing a person and new applicants per open requisition', () => {
    expect(day.inbox.messages.map((m) => m.id)).toEqual(['m1']);
    expect(day.inbox.unscreened).toEqual([{ reqId: 'r1', reqLabel: 'REQ-1000 Senior data engineer', count: 2 }]);
  });

  it("shows only today's events that are interviews", () => {
    expect(day.interviews.map((e) => [e.id, e.interview?.candidateCode])).toEqual([['i1', 'C-0001']]);
  });

  it("collects what is overdue and the viewer's scorecards due today", () => {
    expect(day.overdue.map((i) => i.kind)).toEqual(expect.arrayContaining(['mine', 'scorecard']));
    expect(day.scorecardsToday).toHaveLength(1);
  });

  it('lists open requisitions only, with stage, counts and what they wait on', () => {
    expect(day.requisitions).toHaveLength(1);
    expect(day.requisitions[0]).toMatchObject({ label: 'REQ-1000 Senior data engineer', stage: 'Interviewing', candidates: 3, inInterview: 1 });
  });

  it('orders requisitions by their newest activity', () => {
    const old = home({ requisition: { ...home().requisition, id: 'old', openedAt: at(-30) }, applications: [] });
    expect(requisitionLines([old, home()], now).map((r) => r.reqId)).toEqual(['r1', 'old']);
  });
});
