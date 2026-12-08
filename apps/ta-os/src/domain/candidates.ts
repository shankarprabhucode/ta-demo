import type { HomeData, LogRow, Queue, RequisitionStatus, ScorecardSummary } from '../data/types';
import { activityLine, type ActivityLine } from './activity';
import { daysSince, plural } from './format';
import type { ListFilter } from './requisitions';

// A candidate is the person; an application is one candidate on one requisition (ADR 0005). Screens label both by the
// candidate's code, which is unique within a requisition.

/** Candidates sort by code or by how long they have waited, never by how much evidence they have. */
export const CANDIDATE_SORTS = ['Candidate ID', 'Longest in queue'] as const;
export type CandidateSort = (typeof CANDIDATE_SORTS)[number];

export interface ApplicationOutcome {
  action: string;
  by: string | null;
  at: string | null;
  reason: string | null;
}

export interface ApplicationLine {
  id: string;
  candidateId: string | null;
  code: string;
  queue: Queue | null;
  /** When the application entered the current queue. */
  since: string | null;
  /** Scorecards for the application: status only, never ratings. */
  cards: ScorecardSummary[];
  outcome: ApplicationOutcome | null;
  latest: ActivityLine | null;
  /** The recruiter who owns the candidate on this requisition, when assigned. */
  recruiterId: string | null;
}

export interface ApplicationRequisition {
  id: string;
  code: string;
  name: string;
  status: RequisitionStatus | null;
}

/** An application with its requisition, for views across requisitions. */
export interface ListedApplication extends ApplicationLine {
  requisition: ApplicationRequisition;
}

/** A candidate and their applications, on the Candidates page. */
export interface PersonLine {
  candidateId: string;
  code: string;
  applications: ListedApplication[];
}

const newest = (rows: LogRow[]) => [...rows].sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))[0];

/** One line per application on a requisition, from what Home loads. */
export function applicationLines(home: HomeData): ApplicationLine[] {
  const codes = Object.fromEntries(home.applications.map((c) => [c.id, c.code]));
  return home.applications.map((c) => {
    const log = home.log.filter((l) => l.applicationId === c.id);
    const moved = newest(log.filter((l) => l.kind === 'Transition'));
    const outcome = newest(log.filter((l) => l.kind === 'Outcome'));
    const latest = newest(log);
    return {
      id: c.id,
      candidateId: c.candidateId,
      code: c.code,
      queue: c.queue,
      since: c.since ?? moved?.occurredAt ?? null,
      cards: home.cards.filter((s) => s.applicationId === c.id),
      outcome: outcome
        ? { action: outcome.action ?? 'Outcome', by: (outcome.actorId && home.users[outcome.actorId]) || null, at: outcome.occurredAt, reason: outcome.comment?.trim() || null }
        : null,
      latest: latest ? activityLine(latest, home.users, codes) : null,
      recruiterId: c.recruiterId ?? null,
    };
  });
}

/** Every application on every requisition. */
export function listedApplications(homes: HomeData[]): ListedApplication[] {
  return homes.flatMap((h) => {
    const r = h.requisition;
    const requisition = { id: r.id, code: r.code, name: r.name, status: r.status };
    return applicationLines(h).map((c) => ({ ...c, requisition }));
  });
}

export function sortApplications<T extends ApplicationLine>(lines: T[], sort: CandidateSort): T[] {
  const byCode = (a: T, b: T) => a.code.localeCompare(b.code);
  if (sort === 'Candidate ID') return [...lines].sort(byCode);
  // Oldest entry first; applications with no time go last.
  return [...lines].sort((a, b) => (a.since ?? '￿').localeCompare(b.since ?? '￿') || byCode(a, b));
}

export interface CandidateFilter {
  show: ListFilter;
  queue: Queue | 'All';
  requisitionId: string | 'All';
  search: string;
}

export const ALL_CANDIDATES: CandidateFilter = { show: 'Open', queue: 'All', requisitionId: 'All', search: '' };

export function filterApplications(lines: ListedApplication[], f: CandidateFilter): ListedApplication[] {
  const q = f.search.trim().toLowerCase();
  return lines.filter((c) => {
    const closed = c.requisition.status === 'Closed';
    if (f.show === 'Open' && closed) return false;
    if (f.show === 'Closed' && !closed) return false;
    if (f.queue !== 'All' && (c.queue ?? 'Unscreened') !== f.queue) return false;
    if (f.requisitionId !== 'All' && c.requisition.id !== f.requisitionId) return false;
    return !q || c.code.toLowerCase().includes(q) || c.requisition.code.toLowerCase().includes(q);
  });
}

/**
 * Applications grouped by candidate, each candidate's applications oldest-requisition first. Sorted by code, or by the
 * longest wait among their applications. An application with no candidate stands on its own.
 */
export function people(lines: ListedApplication[], sort: CandidateSort): PersonLine[] {
  const byPerson = new Map<string, PersonLine>();
  for (const a of lines) {
    const key = a.candidateId ?? `application:${a.id}`;
    const person = byPerson.get(key) ?? { candidateId: key, code: a.code, applications: [] };
    person.applications.push(a);
    byPerson.set(key, person);
  }
  const all = [...byPerson.values()].map((p) => ({ ...p, applications: [...p.applications].sort((x, y) => x.requisition.code.localeCompare(y.requisition.code)) }));
  const waited = (p: PersonLine) => p.applications.map((a) => a.since ?? '￿').sort()[0] ?? '￿';
  return all.sort((a, b) => (sort === 'Longest in queue' ? waited(a).localeCompare(waited(b)) : 0) || a.code.localeCompare(b.code));
}

/** The candidate's applications on other requisitions. */
export function otherApplications(all: ListedApplication[], candidateId: string | null, requisitionId: string): ListedApplication[] {
  if (!candidateId) return [];
  return all.filter((a) => a.candidateId === candidateId && a.requisition.id !== requisitionId);
}

/** Candidates who can be added to this requisition: they have applied elsewhere, not here. One entry per candidate. */
export function addableCandidates(all: ListedApplication[], requisitionId: string): PersonLine[] {
  const here = new Set(all.filter((a) => a.requisition.id === requisitionId).map((a) => a.candidateId));
  return people(
    all.filter((a) => a.candidateId && !here.has(a.candidateId)),
    'Candidate ID',
  );
}

/** "2 of 3 in", "None assigned": scorecard status, never ratings. */
export function scorecardStatus(cards: ScorecardSummary[]): string {
  if (cards.length === 0) return 'None assigned';
  const done = cards.filter((c) => c.submitted).length;
  return done === cards.length ? `All ${cards.length} in` : `${done} of ${cards.length} in`;
}

/** "3 days" in the current queue, or null. */
export function timeInQueue(since: string | null, now: Date): string | null {
  const days = daysSince(since, now);
  return days === null ? null : days === 0 ? 'Today' : plural(days, 'day');
}

/**
 * Removing an application undoes a mistaken add, so only before anyone acted on it: Unscreened, no scorecard, no
 * outcome. After that the decision is Hold or a Close outcome, recorded with a reason. Returns why not, or null.
 */
export function removeBlocker(line: { queue: Queue | null; cards: readonly unknown[]; outcome: unknown }): string | null {
  if (line.outcome) return 'An outcome is recorded for this application, so it stays on the record.';
  if (line.cards.length > 0) return 'Interviewers are assigned. Remove their pending scorecards first, or put the application on hold.';
  if (line.queue && line.queue !== 'Unscreened') return `It has been screened (${line.queue}). Put it on hold or record a Close outcome instead, with a reason.`;
  return null;
}

/** How long after a candidate is added the automatic match is taken to be on its way (ADR 0022). */
export const ARRIVING_MS = 10 * 60_000;

/**
 * Whether a candidate not matched yet has only just arrived: their resume is being read, redacted and matched by itself
 * (ADR 0022), so there is nothing to press. After ARRIVING_MS the pipeline offers Run AI match again, which is also what
 * a person presses where automatic matching is switched off.
 */
export function arriving(line: { queue: string | null; outcome?: unknown; since: string | null }, nowMs: number): boolean {
  if ((line.queue && line.queue !== 'Unscreened') || line.outcome || !line.since) return false;
  const age = nowMs - Date.parse(line.since);
  return age >= 0 && age < ARRIVING_MS;
}

