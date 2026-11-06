import type { AiAction, HomeData, HomeDataSource, LogKind, LogRow, Queue, RequisitionStatus, RunState } from '../data/types';
import { STATUSES } from '../data/types';

/** Position on the status track; -1 before the requisition is opened. */
export function stageIndex(status: RequisitionStatus | null): number {
  return status ? STATUSES.indexOf(status) : -1;
}

export type PendingTarget = { kind: 'queues' } | { kind: 'record'; table: string; id: string };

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
 * Outcome row.
 */
export function pendingDecisions(home: HomeData): PendingDecision[] {
  const { requisition: req, users } = home;
  const name = (id: string | null, fallback: string) => (id && users[id]) || (req.ownerId && users[req.ownerId]) || fallback;
  const manager = name(req.hiringManagerId, 'The hiring manager');
  const recruiter = name(req.recruiterId, 'The recruiter');
  const out: PendingDecision[] = [];

  if (home.criteria?.status === 'Proposed') {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Review and lock criteria v${home.criteria.version}`,
      target: { kind: 'record', table: home.criteria.table, id: home.criteria.id },
    });
  }
  if (home.brief?.status === 'Proposed') {
    out.push({
      role: 'Recruiter',
      person: recruiter,
      text: `Acknowledge market brief v${home.brief.version}`,
      target: { kind: 'record', table: home.brief.table, id: home.brief.id },
    });
  }
  const screened = home.candidates.filter((c) => c.queue && SCREENED.includes(c.queue));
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
      target: { kind: 'record', table: home.kit.table, id: home.kit.id },
    });
  }
  const decided = new Set(home.log.filter((l) => l.kind === 'Outcome' && l.candidateId).map((l) => l.candidateId));
  const awaiting = home.candidates.filter((c) => c.queue === 'Interview' && !decided.has(c.id));
  if (awaiting.length > 0) {
    out.push({
      role: 'Hiring manager',
      person: manager,
      text: `Record the outcome once scorecards are in: ${codes(awaiting)}`,
      target: { kind: 'queues' },
    });
  }
  return out;
}

function codes(candidates: { code: string }[]): string {
  return [...candidates]
    .map((c) => c.code)
    .sort()
    .join(', ');
}

/** Queue counts for the summary, in board order. A count is how many wait in a queue, never a score. */
export function queueCounts(home: HomeData): { queue: Queue; count: number }[] {
  const order: Queue[] = ['Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review', 'Interview', 'Hold'];
  return order.map((queue) => ({ queue, count: home.candidates.filter((c) => (c.queue ?? 'Unscreened') === queue).length }));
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
      return ['Build market brief', 'Run matching'];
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

/** A run is over when the flow cleared Requested action (it writes Last run in the same update). */
export function runFinished(started: RunState, now: RunState): boolean {
  return !now.requestedAction && (now.lastRun !== started.lastRun || now.rowVersion !== started.rowVersion);
}
