import type { CalendarEvent, HomeData, InboxMessage, MyInterviewRow, TaskRow } from '../data/types';
import { eventsOn, linkEvent, type LinkedEvent } from './calendar';
import { interviewsOn } from './interviews';
import { stageOf, type Stage } from './stages';
import { NEEDS_PERSON, scorecardItems, workLists, type WorkItem } from './tasks';
import { decisions, splitWork, type Decision } from './work';

/** What My day shows (ADR 0010). Counts are of work, never of candidates' quality (rule 4). */
export interface MyDay {
  inbox: {
    /** Emails waiting for a person, newest first. */
    messages: InboxMessage[];
    /** Applications in, not yet screened, by requisition. */
    unscreened: { reqId: string; reqLabel: string; count: number }[];
  };
  /** Today's calendar events that name a requisition or candidate TA OS knows. */
  interviews: LinkedEvent[];
  /** The viewer's scorecards due today. */
  scorecardsToday: WorkItem[];
  /** The viewer's interviews planned in TA OS for today (ADR 0011), whether or not Outlook has them. */
  planned: MyInterviewRow[];
  overdue: WorkItem[];
  /** Due today, not overdue: decisions on their last day, tasks, scorecards, Inbox items. */
  today: WorkItem[];
  /** Everything else still open on the viewer's list: due later, or with no date. */
  later: WorkItem[];
  actNow: Decision[];
  requisitions: RequisitionLine[];
}

export interface RequisitionLine {
  reqId: string;
  label: string;
  stage: Stage;
  candidates: number;
  inInterview: number;
  /** What it waits on first, and on whom; null when nothing does. */
  waitingOn: string | null;
  /** Newest activity: stage change, a version, a candidate's queue move. */
  activeAt: string | null;
}

const newest = (values: (string | null | undefined)[]) => values.filter((v): v is string => !!v).sort().at(-1) ?? null;

/** The open requisitions, most recently active first. */
export function requisitionLines(homes: HomeData[], now: Date, limit = 6): RequisitionLine[] {
  return homes
    .filter((h) => h.requisition.status !== 'Closed')
    .map((h) => {
      const first = decisions(h, now).sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1))[0];
      return {
        reqId: h.requisition.id,
        label: `${h.requisition.code} ${h.requisition.name}`,
        stage: stageOf(h.requisition.status),
        candidates: h.applications.length,
        inInterview: h.applications.filter((a) => a.queue === 'Interview').length,
        waitingOn: first ? `${first.title} · ${first.assignee}` : null,
        activeAt: newest([
          h.requisition.stageSince,
          h.requisition.openedAt,
          h.jd?.createdAt,
          h.criteria?.createdAt,
          h.kit?.createdAt,
          ...h.applications.map((a) => a.since),
        ]),
      };
    })
    .sort((a, b) => (b.activeAt ?? '').localeCompare(a.activeAt ?? ''))
    .slice(0, limit);
}

export function buildMyDay(input: {
  homes: HomeData[];
  messages: InboxMessage[];
  tasks: TaskRow[];
  events: CalendarEvent[];
  viewerId: string | null;
  now: Date;
  interviews?: MyInterviewRow[];
}): MyDay {
  const { homes, messages, tasks, events, viewerId, now } = input;
  const lists = workLists({ homes, messages, tasks, viewerId, now, interviews: input.interviews });
  const label = (h: HomeData) => `${h.requisition.code} ${h.requisition.name}`;
  return {
    inbox: {
      messages: messages
        .filter((m) => (NEEDS_PERSON as readonly string[]).includes(m.status ?? ''))
        .sort((a, b) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '')),
      unscreened: homes
        .filter((h) => h.requisition.status !== 'Closed')
        .map((h) => ({ reqId: h.requisition.id, reqLabel: label(h), count: h.applications.filter((a) => !a.queue || a.queue === 'Unscreened').length }))
        .filter((x) => x.count > 0),
    },
    interviews: eventsOn(
      events.map((e) => linkEvent(e, homes)),
      now,
    ).filter((e) => e.interview),
    scorecardsToday: scorecardItems(homes, viewerId, now).filter((i) => i.when === 'today'),
    planned: interviewsOn(input.interviews ?? [], now),
    overdue: lists.overdue,
    today: lists.today,
    later: [...lists.upcoming, ...lists.someday],
    actNow: splitWork(
      homes.flatMap((h) => decisions(h, now)),
      viewerId,
    ).actNow,
    requisitions: requisitionLines(homes, now),
  };
}
