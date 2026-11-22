import type { ArtifactVersion, AiAction, HomeData, InterviewRow, HomeDataSource, LogKind, LogRow, Queue, RequisitionAction, RequisitionStatus, RunState } from '../data/types';
import { AI_ACTIONS, QUEUES, STATUSES } from '../data/types';

/** Position on the status track; -1 before the requisition is opened. */
export function stageIndex(status: RequisitionStatus | null): number {
  return status ? STATUSES.indexOf(status) : -1;
}

export type PendingTarget = { kind: 'queues' } | { kind: 'jd' } | { kind: 'criteria' } | { kind: 'market' } | { kind: 'kit' } | { kind: 'ratings' } | { kind: 'record'; table: string; id: string };

export interface PendingDecision {
  role: 'Hiring manager' | 'Recruiter';
  person: string;
  text: string;
  target: PendingTarget;
}

const SCREENED: readonly Queue[] = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];

/**
 * What is waiting for a person. Keep in step with flow_pending in provision/10_agent.py (the agent's "pending
 * decisions" tool): proposed criteria, brief and kit, screened candidates, and candidates in Interview without an
 * Outcome row, plus a proposed optimized JD.
 */
export function pendingDecisions(home: HomeData): PendingDecision[] {
  const { requisition: req, users } = home;
  const name = (id: string | null, fallback: string) => (id && users[id]) || (req.ownerId && users[req.ownerId]) || fallback;
  const manager = name(req.hiringManagerId, 'The hiring manager');
  const recruiter = name(req.recruiterId, 'The recruiter');
  const out: PendingDecision[] = [];

  if (home.jd?.status === 'Proposed') {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Approve optimized JD v${home.jd.version}`,
      target: { kind: 'jd' },
    });
  }
  if (home.criteria?.status === 'Proposed') {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Review and lock criteria v${home.criteria.version}`,
      target: { kind: 'criteria' },
    });
  }
  if (home.brief?.status === 'Proposed') {
    out.push({
      role: 'Recruiter',
      person: recruiter,
      text: `Acknowledge market brief v${home.brief.version}`,
      target: { kind: 'market' },
    });
  }
  const screened = home.applications.filter((c) => c.queue && SCREENED.includes(c.queue));
  if (screened.length > 0) {
    out.push({
      role: 'Recruiter',
      person: recruiter,
      text: `Move to interview or hold: ${codes(screened)}`,
      target: { kind: 'queues' },
    });
  }
  if (home.kit?.status === 'Proposed') {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Publish interview kit v${home.kit.version}`,
      target: { kind: 'kit' },
    });
  }
  const decided = new Set(home.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
  const awaiting = home.applications.filter((c) => c.queue === 'Interview' && !decided.has(c.id));
  if (awaiting.length > 0) {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Record the outcome once scorecards are in: ${codes(awaiting)}`,
      target: { kind: 'ratings' },
    });
  }
  return out;
}

function codes(applications: { code: string }[]): string {
  return [...applications]
    .map((c) => c.code)
    .sort()
    .join(', ');
}

/**
 * Queue counts in board order. The one count every screen uses (dashboard, Home, screening), so they never disagree.
 * A count is how many wait in a queue, never a score.
 */
export function queueCounts(applications: { queue: Queue | null }[]): { queue: Queue; count: number }[] {
  return QUEUES.map((queue) => ({ queue, count: applications.filter((c) => (c.queue ?? 'Unscreened') === queue).length }));
}

/** Newest first, optionally only some kinds. Rows without a time sort last. */
export function timeline(log: LogRow[], kinds?: ReadonlySet<LogKind>): LogRow[] {
  return log
    .filter((row) => !kinds || kinds.size === 0 || (row.kind !== null && kinds.has(row.kind)))
    .sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''));
}

export function describe(row: LogRow): string {
  const action = row.action ?? row.kind ?? 'Entry';
  if (row.from || row.to) return `${action}: ${row.from || 'none'} → ${row.to || 'none'}`;
  if (row.artifact) return `${action}: ${row.artifact}${row.artifactVersion ? ` v${row.artifactVersion}` : ''}`;
  return action;
}

/** Which AI step makes sense now; the flow and the kernel still decide whether it may run. */
export function suggestedActions(status: RequisitionStatus | null): AiAction[] {
  switch (status) {
    case null:
    case 'Draft':
      return ['Extract criteria'];
    case 'Criteria review':
      return ['Extract criteria', 'Build market brief'];
    case 'Criteria locked':
      return ['Build interview kit', 'Optimize JD', 'Run matching', 'Build market brief'];
    case 'Screening':
      return ['Run matching', 'Build interview kit', 'Build market brief'];
    case 'Interviewing':
      return ['Build interview kit', 'Run matching'];
    default:
      return [];
  }
}

export class ActionRunningError extends Error {
  constructor(action: string) {
    super(`${action} is still running. Wait for it to finish, then try again.`);
    this.name = 'ActionRunningError';
  }
}

export class StaleRequisitionError extends Error {
  constructor() {
    super('The requisition changed since this page loaded. Refresh and try again.');
    this.name = 'StaleRequisitionError';
  }
}

/** Refuses while another action runs or when the requisition changed since the page read it, then presses the button. */
export async function startAction(
  data: HomeDataSource,
  requisitionId: string,
  seen: RunState,
  action: AiAction,
): Promise<RunState> {
  const now = await data.readRun(requisitionId);
  if (now.requestedAction) throw new ActionRunningError(now.requestedAction);
  if (seen.rowVersion !== null && now.rowVersion !== null && seen.rowVersion !== now.rowVersion) {
    throw new StaleRequisitionError();
  }
  await data.requestAction(requisitionId, action);
  return { ...now, requestedAction: action };
}

/** How long a request may wait before the page says nothing seems to have picked it up. */
export const STUCK_AFTER_MS = 90_000;

/**
 * Stops waiting for an AI action: clears Requested action so the button can be pressed again. A flow that already
 * started may still finish and write its draft; one that never started (turned off, or not licensed) never will.
 */
export async function stopAction(data: HomeDataSource, requisitionId: string): Promise<void> {
  await data.clearAction(requisitionId);
}

/** A run is over when the flow cleared Requested action (it writes Last run in the same update). */
export function runFinished(started: RunState, now: RunState): boolean {
  return !now.requestedAction && (now.lastRun !== started.lastRun || now.rowVersion !== started.rowVersion);
}

/** The next action a finished run pressed in the same process (the kit presses Optimize JD), to follow it; else null. */
export function chainedTo(started: RunState, now: RunState): AiAction | null {
  const next = now.requestedAction;
  return next && next !== started.requestedAction && (AI_ACTIONS as readonly string[]).includes(next) ? (next as AiAction) : null;
}

export interface StatusAction {
  action: RequisitionAction;
  label: string;
  /** Why the button is disabled, or what to know before pressing it. */
  note: string | null;
  enabled: boolean;
}

/**
 * The person's next status step, if any: Interviewing moves to Decision pending once every scorecard is submitted,
 * and Decision pending can be closed. ta_Transition decides whether the move is allowed.
 */
export function statusAction(home: HomeData, interviews: InterviewRow[] = []): StatusAction | null {
  const { submitted, pending } = home.scorecards;
  // Interviews (ADR 0011) replace scorecards: with any interview, every one not cancelled needs its feedback.
  if (home.requisition.status === 'Interviewing' && interviews.length > 0) {
    const live = interviews.filter((v) => v.status !== 'Cancelled');
    const waiting = live.filter((v) => v.status !== 'Feedback submitted').length;
    return {
      action: 'AllFeedbackIn',
      label: 'All feedback is in',
      enabled: live.length > 0 && waiting === 0,
      note:
        live.length === 0
          ? 'Every interview is cancelled. Schedule interviews on the candidates first.'
          : waiting > 0
            ? `${waiting} ${waiting === 1 ? 'interview is' : 'interviews are'} still waiting for feedback.`
            : 'Moves the requisition to Decision pending. AI actions stop there, so schedule any further interviews first.',
    };
  }
  if (home.requisition.status === 'Interviewing') {
    const ready = pending === 0 && submitted > 0;
    return {
      action: 'AllScorecardsIn',
      label: 'All scorecards are in',
      enabled: ready,
      note:
        submitted === 0 && pending === 0
          ? 'No interviews yet. Schedule them on each candidate\'s Interviews tab.'
          : pending > 0
            ? `${pending} ${pending === 1 ? 'scorecard is' : 'scorecards are'} still pending.`
            : 'Moves the requisition to Decision pending. AI actions stop there, so assign any further interviewers first.',
    };
  }
  if (home.requisition.status === 'Decision pending') {
    const decided = new Set(home.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
    const open = home.applications.filter((c) => c.queue === 'Interview' && !decided.has(c.id));
    return {
      action: 'CloseRequisition',
      label: 'Close requisition',
      enabled: true,
      note: open.length > 0 ? `No outcome recorded yet for ${codes(open)}.` : null,
    };
  }
  return null;
}

/** Refuses if the requisition changed since the page loaded or an AI action is running, then asks the kernel. */
export async function runStatusAction(
  data: HomeDataSource,
  requisitionId: string,
  seen: RunState,
  action: RequisitionAction,
  actorId: string | null,
  comment: string,
): Promise<void> {
  const now = await data.readRun(requisitionId);
  if (now.requestedAction) throw new ActionRunningError(now.requestedAction);
  if (seen.rowVersion !== null && now.rowVersion !== null && seen.rowVersion !== now.rowVersion) throw new StaleRequisitionError();
  await data.requisitionTransition(requisitionId, action, actorId, comment.trim() || null);
}

export interface AiActionState {
  action: AiAction;
  available: boolean;
  /** The one action most worth running now; at most one, and never something already done. */
  primary: boolean;
  /** Its current context when available, or why it is not. */
  context: string;
}

/**
 * Which AI steps make sense now and why the others do not. Display only: the flow and the kernel still decide
 * whether a run may start.
 */
/**
 * Whether a JD version is the JD agent's rewrite rather than an intake JD. Its kind says so; the number does not (an
 * uploaded JD can be v2). Rows from before the kind column fall back to the number.
 */
export function isRewrite(jd: ArtifactVersion | null): boolean {
  if (!jd) return false;
  return jd.kind ? jd.kind === 'Optimized' : jd.version > 1;
}

export function aiActionStates(home: HomeData): AiActionState[] {
  const { requisition: r, criteria, jd, brief, kit, applications } = home;
  const stopped = r.status === 'Decision pending' || r.status === 'Closed';
  const locked = criteria?.status === 'Locked';
  const notLocked = 'Not available · needs locked criteria.';
  const unscreened = applications.filter((c) => !c.queue || c.queue === 'Unscreened').length;
  const unclear = applications.filter((c) => c.queue === 'Unclear').length;
  const interviewing = applications.filter((c) => c.queue === 'Interview').length;
  const optimized = isRewrite(jd);
  const date = (at: string | null | undefined) => (at ? ` ${formatDayShort(at)}` : '');

  const states: Omit<AiActionState, 'primary'>[] = [
    criteria?.status === 'Locked'
      ? { action: 'Extract criteria', available: false, context: `Not available · criteria v${criteria.version} are locked.` }
      : criteria?.status === 'Proposed'
        ? { action: 'Extract criteria', available: true, context: `Criteria v${criteria.version} wait to be locked · a re-run drafts v${criteria.version + 1}.` }
        : { action: 'Extract criteria', available: true, context: 'Reads the JD and drafts testable criteria for the hiring manager to lock.' },
    !locked
      ? { action: 'Optimize JD', available: false, context: notLocked }
      : jd?.status === 'Proposed' && optimized
        ? { action: 'Optimize JD', available: false, context: `Not available · JD v${jd.version} is waiting for approval.` }
        : jd?.status === 'Approved' && optimized
          ? { action: 'Optimize JD', available: false, context: `Not available · already approved (JD v${jd.version}).` }
          : { action: 'Optimize JD', available: true, context: `Rewrites the JD from criteria v${criteria!.version}.` },
    !criteria
      ? { action: 'Build market brief', available: false, context: 'Not available · needs criteria to name the skills.' }
      : brief?.status === 'Proposed'
        ? { action: 'Build market brief', available: false, context: `Not available · brief v${brief.version} is waiting to be acknowledged.` }
        : brief
          ? { action: 'Build market brief', available: true, context: `Refresh · v${brief.version} ${(brief.status ?? '').toLowerCase()}${date(brief.decidedAt)}.` }
          : { action: 'Build market brief', available: true, context: 'Sends role, level, location and criterion names only.' },
    !locked
      ? { action: 'Run matching', available: false, context: notLocked }
      : applications.length === 0
        ? { action: 'Run matching', available: false, context: 'Not available · no resumes uploaded yet.' }
        : { action: 'Run matching', available: true, context: `${unscreened} not matched yet · ${unclear} unclear.` },
    !locked
      ? { action: 'Build interview kit', available: false, context: notLocked }
      : kit?.status === 'Proposed'
        ? { action: 'Build interview kit', available: false, context: `Not available · kit v${kit.version} is waiting to be published.` }
        : kit?.status === 'Published'
          ? { action: 'Build interview kit', available: true, context: `Kit v${kit.version} is published · a rebuild drafts v${kit.version + 1} for review.` }
          : { action: 'Build interview kit', available: true, context: `Questions, rubrics and probes for ${interviewing} interview candidate${interviewing === 1 ? '' : 's'}.` },
  ];

  const stop = 'Not available · AI actions stop once the requisition reaches Decision.';
  const shown = states.map((s) => (stopped ? { ...s, available: false, context: stop } : s));
  // The one most worth running: the first missing artifact, in the order a requisition needs them.
  const wanted: AiAction | null = stopped
    ? null
    : !criteria
      ? 'Extract criteria'
      : locked && unscreened > 0
        ? 'Run matching'
        : locked && !optimized
          ? 'Optimize JD'
          : !brief
            ? 'Build market brief'
            : locked && !kit && interviewing > 0
              ? 'Build interview kit'
              : null;
  return shown.map((s) => ({ ...s, primary: s.available && s.action === wanted }));
}

function formatDayShort(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
