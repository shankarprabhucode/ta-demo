import type { HomeData, InboxMessage, MyInterview, MyInterviewRow, TaskPriority, TaskRow } from '../data/types';
import { formatDay } from './format';
import type { PendingTarget } from './home';
import { decisions, SLA_DAYS, splitWork, type Decision, type WaitingGroup } from './work';

/**
 * Everything on a person's list (ADR 0010): their own tasks, and what TA OS works out from the case files, which is
 * never stored and closes by itself when the work is done.
 */
export type WorkKind = 'mine' | 'decision' | 'scorecard' | 'inbox';

/** The Type filter on Tasks, in the order it lists them. */
export const WORK_KINDS: readonly { kind: WorkKind; label: string }[] = [
  { kind: 'mine', label: 'Personal tasks' },
  { kind: 'decision', label: 'Decisions' },
  { kind: 'scorecard', label: 'Interviews and scorecards' },
  { kind: 'inbox', label: 'Inbox emails' },
];

/** Where an item opens. */
export type WorkTarget =
  | { kind: 'requisition'; reqId: string; target: PendingTarget }
  | { kind: 'candidate'; reqId: string; applicationId: string }
  | { kind: 'scorecard'; reqId: string; scorecardId: string }
  | { kind: 'inbox' }
  | { kind: 'task'; taskId: string };

export type When = 'overdue' | 'today' | 'upcoming' | 'someday';

export interface WorkItem {
  id: string;
  kind: WorkKind;
  title: string;
  detail: string;
  reqId: string | null;
  /** "REQ-1000 Senior data engineer", or null for a personal task with no requisition. */
  reqLabel: string | null;
  dueAt: string | null;
  when: When;
  /** "Overdue · 2 days", "Due today", "Due Mon 24 Nov", or "" when there is no date. */
  dueText: string;
  priority: TaskPriority;
  done: boolean;
  /** When a done task was completed. */
  doneAt?: string | null;
  /** The button's verb, when the item has its own ("Review criteria"). */
  verb?: string;
  open: WorkTarget;
}

/** Inbox messages a person has to deal with: no requisition found, no resume, or the import failed. */
export const NEEDS_PERSON = ['Unmatched', 'No resume', 'Failed'] as const;
const INBOX_NEED: Record<string, string> = {
  'No resume': 'No resume attached',
  Unmatched: 'No requisition matched',
  Failed: 'Import failed',
};
/** Days an Inbox message may wait for a person before it is overdue. */
export const INBOX_SLA_DAYS = 2;

const DAY = 86_400_000;

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Overdue before today, today, later, or no date: by calendar day in the viewer's time zone. */
export function whenDue(dueAt: string | null, now: Date): { when: When; dueText: string } {
  if (!dueAt) return { when: 'someday', dueText: '' };
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return { when: 'someday', dueText: '' };
  const days = Math.round((startOfDay(due).getTime() - startOfDay(now).getTime()) / DAY);
  if (days < 0)
    return {
      when: 'overdue',
      dueText: `Overdue · ${-days} ${-days === 1 ? 'day' : 'days'}`,
    };
  if (days === 0) return { when: 'today', dueText: 'Due today' };
  return { when: 'upcoming', dueText: `Due ${formatDay(dueAt)}` };
}

function fromDecision(d: Decision, now: Date): WorkItem {
  // A decision has no due date of its own: it is due its time limit after it began waiting.
  const due = d.ageDays === null ? null : new Date(startOfDay(now).getTime() + (SLA_DAYS[d.type] - d.ageDays) * DAY).toISOString();
  return {
    id: `decision:${d.reqId}:${d.type}:${d.title}`,
    kind: 'decision',
    title: d.title,
    detail: d.scope,
    reqId: d.reqId,
    reqLabel: d.reqLabel,
    dueAt: due,
    when: d.sla.kind === 'overdue' ? 'overdue' : d.sla.kind === 'dueSoon' ? 'today' : 'upcoming',
    dueText: d.sla.kind === 'onTime' ? '' : d.sla.text,
    priority: d.sla.kind === 'overdue' ? 'High' : 'Normal',
    done: false,
    verb: d.verb,
    open: { kind: 'requisition', reqId: d.reqId, target: d.target },
  };
}

/**
 * The requisitions a person's pages cover: the open ones they recruit for or hire on, or every open one when they are
 * on none (and `scoped` is false, so the page says so).
 */
export function myScope(homes: HomeData[], viewerId: string | null): { open: HomeData[]; scope: HomeData[]; scoped: boolean } {
  const open = homes.filter((h) => h.requisition.status !== 'Closed');
  const mine = open.filter((h) => viewerId && (h.requisition.recruiterId === viewerId || h.requisition.hiringManagerId === viewerId));
  return { open, scope: mine.length > 0 ? mine : open, scoped: mine.length > 0 };
}

/** Decisions on the person's requisitions that wait on someone else in the hiring team, grouped by requisition. */
export function pendingWithTeam(homes: HomeData[], viewerId: string | null, now: Date): WaitingGroup[] {
  return splitWork(
    myScope(homes, viewerId).scope.flatMap((h) => decisions(h, now)),
    viewerId,
  ).waiting;
}

/** The decisions only the viewer can make now (the same list as Act now), as work items. */
export function decisionItems(homes: HomeData[], viewerId: string | null, now: Date): WorkItem[] {
  return splitWork(
    homes.flatMap((h) => decisions(h, now)),
    viewerId,
  ).actNow.map((d) => fromDecision(d, now));
}

/** The viewer's scorecards still to submit, by due date. A closed requisition takes no more work, so none of its. */
export function scorecardItems(homes: HomeData[], viewerId: string | null, now: Date): WorkItem[] {
  if (!viewerId) return [];
  return homes
    .filter((h) => h.requisition.status !== 'Closed')
    .flatMap((h) =>
      h.cards
        .filter((c) => c.interviewerId === viewerId && !c.submitted)
        .map((c) => {
          const code = h.applications.find((a) => a.id === c.applicationId)?.code ?? 'a candidate';
          return {
            id: `scorecard:${c.id}`,
            kind: 'scorecard' as const,
            title: `Submit your scorecard for ${code}`,
            detail: c.kitVersion ? `Interview kit v${c.kitVersion}` : 'Interview kit',
            reqId: h.requisition.id,
            reqLabel: `${h.requisition.code} ${h.requisition.name}`,
            dueAt: c.dueAt,
            ...whenDue(c.dueAt, now),
            priority: 'Normal' as const,
            done: false,
            open: {
              kind: 'scorecard' as const,
              reqId: h.requisition.id,
              scorecardId: c.id,
            },
          };
        }),
    );
}

/** The viewer's submitted scorecards, for Done: what used to be the Submitted list on My interviews. */
export function submittedScorecardItems(cards: MyInterview[]): WorkItem[] {
  return cards
    .filter((c) => c.submitted)
    .map((c) => ({
      id: `scorecard:${c.id}`,
      kind: 'scorecard' as const,
      title: `Scorecard for ${c.candidateCode}`,
      detail: `Interview kit v${c.kitVersion}`,
      reqId: c.requisitionId,
      reqLabel: `${c.requisitionCode} ${c.requisitionName}`,
      dueAt: c.dueAt,
      when: 'someday' as const,
      dueText: c.submittedAt ? `Submitted ${formatDay(c.submittedAt)}` : 'Submitted',
      priority: 'Normal' as const,
      done: true,
      doneAt: c.submittedAt,
      open: { kind: 'scorecard' as const, reqId: c.requisitionId, scorecardId: c.id },
    }));
}

/**
 * The viewer's interviews (ADR 0011): a scheduled one is due at its time and, once that has passed, asks for the
 * feedback; one with feedback goes to Done. Cancelled ones are left out.
 */
export function interviewItems(mine: MyInterviewRow[], now: Date): WorkItem[] {
  return mine
    .filter((v) => v.status !== 'Cancelled')
    .map((v) => {
      const done = v.status === 'Feedback submitted';
      const passed = !!v.scheduledAt && new Date(v.scheduledAt) <= now;
      const due = whenDue(v.scheduledAt, now);
      return {
        id: `interview:${v.id}`,
        kind: 'scorecard' as const,
        title: done ? `Feedback for ${v.candidateCode}, ${v.level}` : passed ? `Give your feedback for ${v.candidateCode}, ${v.level}` : `Interview ${v.candidateCode}, ${v.level}`,
        detail: v.scheduledAt ? `Interview ${formatDay(v.scheduledAt)}` : 'No date',
        reqId: v.requisitionId,
        reqLabel: `${v.requisitionCode} ${v.roleTitle}`,
        dueAt: v.scheduledAt,
        ...(done ? { when: 'someday' as const, dueText: v.submittedAt ? `Submitted ${formatDay(v.submittedAt)}` : 'Submitted' } : due),
        priority: 'Normal' as const,
        done,
        doneAt: v.submittedAt,
        verb: done ? undefined : passed ? 'Give feedback' : 'Open',
        open: { kind: 'candidate' as const, reqId: v.requisitionId, applicationId: v.applicationId },
      };
    });
}

/** Inbox messages waiting for a person; due two days after they arrived. */
export function inboxItems(messages: InboxMessage[], now: Date): WorkItem[] {
  return messages
    .filter((m) => (NEEDS_PERSON as readonly string[]).includes(m.status ?? ''))
    .map((m) => {
      const due = m.receivedAt ? new Date(new Date(m.receivedAt).getTime() + INBOX_SLA_DAYS * DAY).toISOString() : null;
      return {
        id: `inbox:${m.id}`,
        kind: 'inbox' as const,
        title: m.subject || '(no subject)',
        // What it needs, then who sent it and when; a failed import keeps its reason.
        detail: [INBOX_NEED[m.status ?? ''] ?? m.status, m.status === 'Failed' ? m.detail : null, m.sender, m.receivedAt ? `received ${formatDay(m.receivedAt)}` : null]
          .filter(Boolean)
          .join(' · '),
        reqId: m.requisitionId,
        reqLabel: null,
        dueAt: due,
        ...whenDue(due, now),
        priority: 'Normal' as const,
        done: false,
        open: { kind: 'inbox' as const },
      };
    });
}

/** The person's own tasks. */
export function taskItems(tasks: TaskRow[], homes: HomeData[], now: Date): WorkItem[] {
  const label = new Map(homes.map((h) => [h.requisition.id, `${h.requisition.code} ${h.requisition.name}`]));
  const code = new Map(homes.flatMap((h) => h.applications.map((a) => [a.id, a.code] as const)));
  return tasks.map((t) => {
    const due = whenDue(t.dueAt, now);
    return {
      id: `task:${t.id}`,
      kind: 'mine' as const,
      title: t.title,
      detail: [t.applicationId ? code.get(t.applicationId) : null, t.notes].filter(Boolean).join(' · '),
      reqId: t.requisitionId,
      reqLabel: t.requisitionId ? (label.get(t.requisitionId) ?? null) : null,
      dueAt: t.dueAt,
      ...(t.status === 'Done'
        ? {
            when: due.when,
            dueText: t.completedAt ? `Done ${formatDay(t.completedAt)}` : 'Done',
          }
        : due),
      priority: t.priority,
      done: t.status === 'Done',
      doneAt: t.completedAt,
      open: { kind: 'task' as const, taskId: t.id },
    };
  });
}

const WHEN_ORDER: When[] = ['overdue', 'today', 'upcoming', 'someday'];
const PRIORITY_ORDER: TaskPriority[] = ['High', 'Normal', 'Low'];

/** Overdue first, then today, then by due date, then priority; items with no date last. */
export function sortWork(items: WorkItem[]): WorkItem[] {
  return [...items].sort(
    (a, b) =>
      WHEN_ORDER.indexOf(a.when) - WHEN_ORDER.indexOf(b.when) ||
      (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999') ||
      PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
      a.title.localeCompare(b.title),
  );
}

export interface WorkLists {
  overdue: WorkItem[];
  today: WorkItem[];
  upcoming: WorkItem[];
  someday: WorkItem[];
  done: WorkItem[];
}

/** Everything on the person's list, split for the Tasks page; done tasks newest first. */
export function workLists(input: {
  homes: HomeData[];
  messages: InboxMessage[];
  tasks: TaskRow[];
  viewerId: string | null;
  now: Date;
  /** The viewer's scorecards; the submitted ones go to Done. */
  scorecards?: MyInterview[];
  /** The viewer's interviews (ADR 0011); the ones with feedback go to Done. */
  interviews?: MyInterviewRow[];
}): WorkLists {
  const { homes, messages, tasks, viewerId, now } = input;
  const all = [
    ...taskItems(tasks, homes, now),
    ...decisionItems(homes, viewerId, now),
    ...scorecardItems(homes, viewerId, now),
    ...inboxItems(messages, now),
    ...submittedScorecardItems(input.scorecards ?? []),
    ...interviewItems(input.interviews ?? [], now),
  ];
  const open = sortWork(all.filter((i) => !i.done));
  return {
    overdue: open.filter((i) => i.when === 'overdue'),
    today: open.filter((i) => i.when === 'today'),
    upcoming: open.filter((i) => i.when === 'upcoming'),
    someday: open.filter((i) => i.when === 'someday'),
    done: all.filter((i) => i.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
  };
}

/** A new task's problems; empty means it may be saved. */
export function taskProblems(title: string, requisitionId: string | null, applicationId: string | null): string[] {
  const out: string[] = [];
  if (!title.trim()) out.push('Say what the task is.');
  if (title.trim().length > 300) out.push('Keep the task to 300 characters; put the rest in Notes.');
  if (applicationId && !requisitionId) out.push('Choose the requisition of the candidate.');
  return out;
}
