import type { HomeData, LogRow, Queue, RequisitionStatus, ScorecardSummary } from '../data/types';
import { activityLine, type ActivityLine } from './activity';
import { daysSince, plural } from './format';
import type { ListFilter } from './requisitions';

/** Candidates sort by code or by how long they have waited, never by how much evidence they have. */
export const CANDIDATE_SORTS = ['Candidate ID', 'Longest in queue'] as const;
export type CandidateSort = (typeof CANDIDATE_SORTS)[number];

export interface CandidateOutcome {
  action: string;
  by: string | null;
  at: string | null;
  reason: string | null;
}

export interface CandidateLine {
  id: string;
  code: string;
  queue: Queue | null;
  /** When the candidate entered the current queue. */
  since: string | null;
  /** Scorecards for the candidate: status only, never ratings. */
  cards: ScorecardSummary[];
  outcome: CandidateOutcome | null;
  latest: ActivityLine | null;
}

export interface CandidateRequisition {
  id: string;
  code: string;
  name: string;
  status: RequisitionStatus | null;
}

/** A candidate on the cross-requisition Candidates page. */
export interface ListedCandidate extends CandidateLine {
  requisition: CandidateRequisition;
}

const newest = (rows: LogRow[]) => [...rows].sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))[0];

/** One line per candidate on a requisition, from what Home loads. */
export function candidateLines(home: HomeData): CandidateLine[] {
  const codes = Object.fromEntries(home.candidates.map((c) => [c.id, c.code]));
  return home.candidates.map((c) => {
    const log = home.log.filter((l) => l.candidateId === c.id);
    const moved = newest(log.filter((l) => l.kind === 'Transition'));
    const outcome = newest(log.filter((l) => l.kind === 'Outcome'));
    const latest = newest(log);
    return {
      id: c.id,
      code: c.code,
      queue: c.queue,
      since: c.since ?? moved?.occurredAt ?? null,
      cards: home.cards.filter((s) => s.candidateId === c.id),
      outcome: outcome
        ? { action: outcome.action ?? 'Outcome', by: (outcome.actorId && home.users[outcome.actorId]) || null, at: outcome.occurredAt, reason: outcome.comment?.trim() || null }
        : null,
      latest: latest ? activityLine(latest, home.users, codes) : null,
    };
  });
}

/** Every candidate on every requisition. */
export function listedCandidates(homes: HomeData[]): ListedCandidate[] {
  return homes.flatMap((h) => {
    const r = h.requisition;
    const requisition = { id: r.id, code: r.code, name: r.name, status: r.status };
    return candidateLines(h).map((c) => ({ ...c, requisition }));
  });
}

export function sortCandidates<T extends CandidateLine>(lines: T[], sort: CandidateSort): T[] {
  const byCode = (a: T, b: T) => a.code.localeCompare(b.code);
  if (sort === 'Candidate ID') return [...lines].sort(byCode);
  // Oldest entry first; candidates with no time go last.
  return [...lines].sort((a, b) => (a.since ?? '￿').localeCompare(b.since ?? '￿') || byCode(a, b));
}

export interface CandidateFilter {
  show: ListFilter;
  queue: Queue | 'All';
  requisitionId: string | 'All';
  search: string;
}

export const ALL_CANDIDATES: CandidateFilter = { show: 'Open', queue: 'All', requisitionId: 'All', search: '' };

export function filterCandidates(lines: ListedCandidate[], f: CandidateFilter): ListedCandidate[] {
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
