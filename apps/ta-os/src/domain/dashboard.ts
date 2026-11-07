import type { HomeData, Queue } from '../data/types';
import { QUEUES, STATUSES } from '../data/types';
import { pendingDecisions, type PendingTarget } from './home';

export interface DashboardTiles {
  openRequisitions: number;
  /** Unscreened or in a screened queue, waiting for a recruiter. */
  inScreening: number;
  inInterview: number;
  decisionsWaiting: number;
  scorecardsPending: number;
}

export interface WaitingGroup {
  kind: string;
  requisitions: { id: string; label: string }[];
}

export interface Dashboard {
  tiles: DashboardTiles;
  byStage: { stage: string; count: number }[];
  /** Candidates per queue across open requisitions. A count of people waiting, never a score. */
  pipeline: { queue: Queue; count: number }[];
  waiting: WaitingGroup[];
  /** Oldest week first; each week is the 7 days ending on its last day. */
  openedPerWeek: { weekOf: string; count: number }[];
  openedWithoutDate: number;
}

const WEEKS = 8;
const DAY = 24 * 60 * 60 * 1000;
const SCREENING: readonly (Queue | null)[] = [null, 'Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review'];

/** What each pending decision is, in the order a requisition meets them. */
const WAITING_KIND: Record<PendingTarget['kind'], string> = {
  jd: 'Approve JD',
  criteria: 'Lock criteria',
  market: 'Acknowledge market brief',
  queues: 'Move screened candidates',
  kit: 'Publish interview kit',
  ratings: 'Record outcome',
  record: 'Other',
};

/** Counts for the landing dashboard from the same rows as the requisitions list. Closed requisitions count only by stage. */
export function dashboard(homes: HomeData[], now: Date): Dashboard {
  const open = homes.filter((h) => h.requisition.status !== 'Closed');
  const candidates = open.flatMap((h) => h.candidates);

  const waitingBy = new Map<string, WaitingGroup>(Object.values(WAITING_KIND).map((kind) => [kind, { kind, requisitions: [] }]));
  let decisionsWaiting = 0;
  for (const h of open) {
    for (const p of pendingDecisions(h)) {
      decisionsWaiting += 1;
      const group = waitingBy.get(WAITING_KIND[p.target.kind])!;
      if (!group.requisitions.some((r) => r.id === h.requisition.id)) {
        group.requisitions.push({ id: h.requisition.id, label: `${h.requisition.code} ${h.requisition.name}` });
      }
    }
  }

  const weeks = Array.from({ length: WEEKS }, (_, i) => ({
    weekOf: new Date(now.getTime() - (WEEKS - i) * 7 * DAY + DAY).toISOString().slice(0, 10),
    count: 0,
  }));
  let openedWithoutDate = 0;
  for (const h of homes) {
    const at = h.requisition.openedAt ? Date.parse(h.requisition.openedAt) : NaN;
    if (Number.isNaN(at)) {
      openedWithoutDate += 1;
      continue;
    }
    const ago = Math.floor((now.getTime() - at) / (7 * DAY));
    if (ago >= 0 && ago < WEEKS) weeks[WEEKS - 1 - ago].count += 1;
  }

  return {
    tiles: {
      openRequisitions: open.length,
      inScreening: candidates.filter((c) => SCREENING.includes(c.queue)).length,
      inInterview: candidates.filter((c) => c.queue === 'Interview').length,
      decisionsWaiting,
      scorecardsPending: open.reduce((n, h) => n + h.scorecards.pending, 0),
    },
    byStage: [
      { stage: 'Not opened', count: homes.filter((h) => !h.requisition.status).length },
      ...STATUSES.map((stage) => ({ stage, count: homes.filter((h) => h.requisition.status === stage).length })),
    ],
    pipeline: QUEUES.map((queue) => ({
      queue,
      count: candidates.filter((c) => c.queue === queue || (queue === 'Unscreened' && c.queue === null)).length,
    })),
    waiting: [...waitingBy.values()].filter((g) => g.requisitions.length > 0),
    openedPerWeek: weeks,
    openedWithoutDate,
  };
}
