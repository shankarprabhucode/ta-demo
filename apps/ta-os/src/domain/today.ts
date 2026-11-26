import type { HomeData, InboxMessage, InterviewRow, MyInterviewRow } from '../data/types';
import { weekOf } from './calendar';
import { daysSince, plural } from './format';
import { toAssign } from './inbox';
import { allFeedbackIn } from './interviews';
import { PIPELINE_COLUMNS, columnOf, type PipelineColumn } from './pipeline';
import { myScope } from './tasks';
import { SCREENED, decisions, splitWork, type Decision, type Sla, type WaitingGroup, sla } from './work';

/**
 * Today (design A) and the Interviews week (design T): what waits on the signed-in person, what waits on others, and
 * the week's interviews. Lists and counts of work, oldest first; nothing about a candidate is scored or ranked.
 */

/** Days a scheduled interview may wait for its scorecard before it reads as overdue. */
export const SCORECARD_SLA_DAYS = 2;

export interface ScreenRow {
  reqId: string;
  reqLabel: string;
  count: number;
  sla: Sla;
}

export interface TodayView {
  /** False when the person recruits for and hires on nothing: the page then covers every open requisition. */
  scoped: boolean;
  requisitions: number;
  /** The viewer's decisions on the brief and outcomes, oldest first. Screening has its own list. */
  decisions: Decision[];
  /** Scorecards the viewer owes for interviews whose time has come. */
  scorecards: MyInterviewRow[];
  /** Requisitions with candidates the watchlist check and AI match have run for, waiting for the recruiter. */
  toScreen: ScreenRow[];
  waiting: WaitingGroup[];
  toAssign: number;
  noResume: number;
  interviewsToday: MyInterviewRow[];
  interviewsThisWeek: MyInterviewRow[];
  pipeline: { column: PipelineColumn; count: number }[];
  candidates: number;
  /** "6 decisions, 6 candidates to screen, 2 applications to assign", or "Nothing is waiting on you". */
  summary: string;
}

const sameDay = (iso: string, day: Date) => new Date(iso).toDateString() === day.toDateString();

export function buildToday(input: { homes: HomeData[]; viewerId: string | null; myInterviews: MyInterviewRow[]; inbox: InboxMessage[]; now: Date }): TodayView {
  const { homes, viewerId, now } = input;
  const { scope, scoped } = myScope(homes, viewerId);
  const work = splitWork(
    scope.flatMap((h) => decisions(h, now)),
    viewerId,
  );
  const mine = work.actNow.filter((d) => d.type !== 'MoveScreened');
  // Without a role on any requisition there is no "yours": the brief and outcome decisions of every open one show.
  const shown = scoped ? mine : scope.flatMap((h) => decisions(h, now)).filter((d) => !d.blocker && d.type !== 'MoveScreened');
  const toScreen = scope
    .map((h) => {
      const rows = h.applications.filter((a) => a.queue && SCREENED.includes(a.queue));
      const ages = rows.map((a) => daysSince(a.since, now)).filter((n): n is number => n !== null);
      return { reqId: h.requisition.id, reqLabel: `${h.requisition.code} ${h.requisition.name}`, count: rows.length, sla: sla(ages.length ? Math.max(...ages) : null, 2) };
    })
    .filter((r) => r.count > 0);
  const live = input.myInterviews.filter((v) => v.status === 'Scheduled' && v.scheduledAt);
  const week = weekOf(now);
  const weekEnd = new Date(week[6]!.getFullYear(), week[6]!.getMonth(), week[6]!.getDate() + 1);
  const scorecards = live.filter((v) => new Date(v.scheduledAt!) <= now).sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
  const assignable = toAssign(input.inbox).length;
  const applications = scope.flatMap((h) => {
    const decided = new Set(h.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
    return h.applications.map((a) => columnOf(a.queue, decided.has(a.id)));
  });
  const screening = toScreen.reduce((n, r) => n + r.count, 0);
  const parts = [
    shown.length + scorecards.length > 0 ? plural(shown.length + scorecards.length, 'decision') : null,
    screening > 0 ? `${plural(screening, 'candidate')} to screen` : null,
    assignable > 0 ? `${plural(assignable, 'application')} to assign` : null,
  ].filter(Boolean);
  return {
    scoped,
    requisitions: scope.length,
    decisions: shown,
    scorecards,
    toScreen,
    // What the viewer screens is in its own list; the rest waits on other people or on something else.
    waiting: work.waiting.map((g) => ({ ...g, decisions: g.decisions.filter((d) => !(d.type === 'MoveScreened' && !scoped)) })).filter((g) => g.decisions.length > 0),
    toAssign: assignable,
    noResume: input.inbox.filter((m) => m.status === 'No resume' || ((m.status === 'Unmatched' || m.status === 'Failed') && !m.attachmentName)).length,
    interviewsToday: live.filter((v) => sameDay(v.scheduledAt!, now)),
    interviewsThisWeek: live.filter((v) => new Date(v.scheduledAt!) >= week[0]! && new Date(v.scheduledAt!) < weekEnd),
    pipeline: PIPELINE_COLUMNS.map((column) => ({ column, count: applications.filter((c) => c === column).length })),
    candidates: applications.length,
    summary: parts.length ? parts.join(', ') : 'nothing is waiting on you',
  };
}

export interface WeekInterview {
  interview: InterviewRow;
  reqId: string;
  role: string;
  code: string;
  interviewer: string;
}

export interface WeekCandidate {
  reqId: string;
  applicationId: string;
  role: string;
  code: string;
  /** Whole days in the Interview stage, when known. */
  days: number | null;
}

export interface InterviewWeek {
  days: { day: Date; interviews: WeekInterview[] }[];
  /** Scheduled in the week shown, not yet with a scorecard, by time. */
  scheduled: WeekInterview[];
  /** In Interview with no date and no interviewer. */
  toSchedule: WeekCandidate[];
  /** Interviews whose time has come without a scorecard, oldest first; whatever the week shown. */
  outstanding: (WeekInterview & { sla: Sla })[];
  /** Every scorecard in and no outcome yet. */
  ready: (WeekCandidate & { scorecards: number })[];
}

/** The interviews of the open requisitions for the week holding `day`, and what is waiting around them. */
export function interviewWeek(homes: HomeData[], day: Date, now: Date): InterviewWeek {
  const open = homes.filter((h) => h.requisition.status !== 'Closed');
  const all: WeekInterview[] = [];
  const toSchedule: WeekCandidate[] = [];
  const ready: InterviewWeek['ready'] = [];
  for (const h of open) {
    const decided = new Set(h.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
    const live = (h.interviews ?? []).filter((v) => v.status !== 'Cancelled');
    const codes = new Map(h.applications.map((a) => [a.id, a.code]));
    for (const v of live) {
      all.push({ interview: v, reqId: h.requisition.id, role: h.requisition.name, code: codes.get(v.applicationId) ?? 'Candidate', interviewer: (v.interviewerId && h.users[v.interviewerId]) || 'Interviewer not set' });
    }
    for (const a of h.applications) {
      if (a.queue !== 'Interview' || decided.has(a.id)) continue;
      const own = live.filter((v) => v.applicationId === a.id);
      const row = { reqId: h.requisition.id, applicationId: a.id, role: h.requisition.name, code: a.code, days: daysSince(a.since, now) };
      if (own.length === 0) toSchedule.push(row);
      else if (allFeedbackIn(own)) ready.push({ ...row, scorecards: own.length });
    }
  }
  const week = weekOf(day);
  const on = (d: Date) => all.filter((x) => x.interview.scheduledAt && sameDay(x.interview.scheduledAt, d)).sort((a, b) => a.interview.scheduledAt!.localeCompare(b.interview.scheduledAt!));
  const days = week.map((d) => ({ day: d, interviews: on(d) }));
  return {
    days,
    scheduled: days.flatMap((d) => d.interviews).filter((x) => x.interview.status === 'Scheduled'),
    toSchedule: toSchedule.sort((a, b) => (b.days ?? -1) - (a.days ?? -1)),
    outstanding: all
      .filter((x) => x.interview.status === 'Scheduled' && x.interview.scheduledAt && new Date(x.interview.scheduledAt) <= now)
      .sort((a, b) => a.interview.scheduledAt!.localeCompare(b.interview.scheduledAt!))
      .map((x) => ({ ...x, sla: sla(daysSince(x.interview.scheduledAt, now), SCORECARD_SLA_DAYS) })),
    ready: ready.sort((a, b) => (b.days ?? -1) - (a.days ?? -1)),
  };
}
