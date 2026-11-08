import type { HomeData, Outcome, Queue } from '../data/types';
import { OUTCOMES, STATUSES } from '../data/types';
import { pendingDecisions, queueCounts, type PendingTarget } from './home';
import { onTeam, teamIds } from './team';

/** A decision waiting longer than this is highlighted. */
export const ATTENTION_DAYS = 3;
/** An open requisition this long in one status is stalled. */
export const STALLED_DAYS = 14;
/** How many decisions the dashboard lists at once. */
export const ATTENTION_ROWS = 10;
const RECENT_ROWS = 5;
const BUSIEST_ROWS = 5;
const WEEKS = 8;
const DAY = 24 * 60 * 60 * 1000;

const SCREENING: readonly (Queue | null)[] = [null, 'Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review'];
/** Screened and waiting for a recruiter to move them to interview or hold. */
const FOR_REVIEW: readonly (Queue | null)[] = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];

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

export type OpenedPeriod = 'all' | '30' | '90' | 'year';

export interface DashboardFilter {
  /** Requisitions where the signed-in person is the recruiter or hiring manager. */
  mine: boolean;
  recruiterId: string | null;
  hiringManagerId: string | null;
  location: string | null;
  level: string | null;
  opened: OpenedPeriod;
}

export const NO_FILTER: DashboardFilter = { mine: false, recruiterId: null, hiringManagerId: null, location: null, level: null, opened: 'all' };

export interface Person {
  id: string;
  name: string;
}

export interface FilterOptions {
  recruiters: Person[];
  hiringManagers: Person[];
  locations: string[];
  levels: string[];
}

export interface DashboardTiles {
  openRequisitions: number;
  /** Unscreened or in a screened queue, waiting for a recruiter. */
  inScreening: number;
  oldestScreeningDays: number | null;
  inInterview: number;
  decisionsWaiting: number;
  oldestDecisionDays: number | null;
  scorecardsPending: number;
  oldestScorecardDays: number | null;
}

export interface AttentionRow {
  reqId: string;
  label: string;
  kind: string;
  text: string;
  target: PendingTarget;
  role: string;
  person: string;
  /** Days since the version was proposed or the candidates entered the queue; null when unknown. */
  days: number | null;
}

/** One requisition in a watch list: where it stands and what it waits for. */
export interface WatchRow {
  id: string;
  code: string;
  name: string;
  status: string | null;
  /** Whole days in the current status; null when unknown. */
  daysInStage: number | null;
  /** Screened candidates waiting for a recruiter. */
  waiting: number;
  /** The longest-waiting decision on the requisition. */
  next: { kind: string; target: PendingTarget; days: number | null } | null;
  recruiter: string | null;
  openedAt: string | null;
}

export interface Dashboard {
  tiles: DashboardTiles;
  /** Outcome rows on the requisitions, by kind. Decisions people recorded, never a rating. */
  outcomes: Record<Outcome, number>;
  /** Every decision waiting on people, oldest first. */
  attention: AttentionRow[];
  /** Open requisitions 14 days or more in one status, longest first. */
  stalled: WatchRow[];
  /** The 5 most recently opened. */
  recent: WatchRow[];
  /** Open requisitions with the most candidates waiting for review: where recruiters are needed. Ranks requisitions only. */
  busiest: WatchRow[];
  workload: {
    recruiters: (Person & { openRequisitions: number; candidatesWaiting: number })[];
    hiringManagers: (Person & { decisionsWaiting: number })[];
  };
  byStage: { stage: string; count: number }[];
  /** Average whole days open requisitions have been in their current status. */
  stageDays: { stage: string; avgDays: number; requisitions: number }[];
  /** Candidates per queue across open requisitions. A count of people waiting, never a score. */
  pipeline: { queue: Queue; count: number }[];
  /** Oldest week first, from the first week with a requisition, at most 8; each week is the 7 days ending on its last day. */
  openedPerWeek: { weekOf: string; count: number }[];
  openedWithoutDate: number;
}

/** The people, locations and levels on the requisitions, for the filter dropdowns. */
export function filterOptions(homes: HomeData[]): FilterOptions {
  // The primary person and the team in the role (ADR 0006).
  const people = (pick: (h: HomeData) => (string | null)[]) => {
    const out = new Map<string, string>();
    for (const h of homes) {
      for (const id of pick(h)) if (id && !out.has(id)) out.set(id, h.users[id] ?? 'Unknown user');
    }
    return [...out].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  };
  const values = (pick: (h: HomeData) => string | null) =>
    [...new Set(homes.map(pick).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b));
  return {
    recruiters: people((h) => [h.requisition.recruiterId, ...teamIds(h, 'Recruiter')]),
    hiringManagers: people((h) => [h.requisition.hiringManagerId, ...teamIds(h, 'Hiring manager')]),
    locations: values((h) => h.requisition.location),
    levels: values((h) => h.requisition.level),
  };
}

export function applyFilter(homes: HomeData[], f: DashboardFilter, actorId: string | null, now: Date): HomeData[] {
  const from =
    f.opened === '30' ? now.getTime() - 30 * DAY : f.opened === '90' ? now.getTime() - 90 * DAY : f.opened === 'year' ? Date.UTC(now.getUTCFullYear(), 0, 1) : null;
  return homes.filter((h) => {
    const r = h.requisition;
    // Primary or on the hiring team (ADR 0006).
    if (f.mine && !onTeam(h, actorId)) return false;
    if (f.recruiterId && r.recruiterId !== f.recruiterId && !teamIds(h, 'Recruiter').includes(f.recruiterId)) return false;
    if (f.hiringManagerId && r.hiringManagerId !== f.hiringManagerId && !teamIds(h, 'Hiring manager').includes(f.hiringManagerId)) return false;
    if (f.location && r.location !== f.location) return false;
    if (f.level && r.level !== f.level) return false;
    if (from !== null && !(r.openedAt && Date.parse(r.openedAt) >= from)) return false;
    return true;
  });
}

/** Counts for the landing dashboard from the same rows as the requisitions list. Closed requisitions count only by stage and outcome. */
export function dashboard(homes: HomeData[], now: Date): Dashboard {
  const daysSince = (at: string | null | undefined) => {
    const t = at ? Date.parse(at) : NaN;
    return Number.isNaN(t) ? null : Math.max(0, Math.floor((now.getTime() - t) / DAY));
  };
  const oldest = (ats: (string | null | undefined)[]) => {
    const days = ats.map(daysSince).filter((d): d is number => d !== null);
    return days.length ? Math.max(...days) : null;
  };
  const label = (h: HomeData) => `${h.requisition.code} ${h.requisition.name}`;

  const open = homes.filter((h) => h.requisition.status !== 'Closed');
  const candidates = open.flatMap((h) => h.applications);
  const screening = candidates.filter((c) => SCREENING.includes(c.queue));

  const attention: AttentionRow[] = [];
  for (const h of open) {
    for (const p of pendingDecisions(h)) {
      const kind = WAITING_KIND[p.target.kind];
      attention.push({ reqId: h.requisition.id, label: label(h), kind, text: p.text, target: p.target, role: p.role, person: p.person, days: decisionAge(h, p.target, oldest) });
    }
  }
  attention.sort((a, b) => (b.days ?? -1) - (a.days ?? -1));

  const watch = (h: HomeData): WatchRow => {
    const r = h.requisition;
    const next = attention.find((a) => a.reqId === r.id);
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      status: r.status,
      daysInStage: daysSince(r.stageSince),
      waiting: h.applications.filter((c) => FOR_REVIEW.includes(c.queue)).length,
      next: next ? { kind: next.kind, target: next.target, days: next.days } : null,
      recruiter: r.recruiterId ? (h.users[r.recruiterId] ?? 'Unknown user') : null,
      openedAt: r.openedAt,
    };
  };

  const inStage = open
    .map((h) => ({ h, days: daysSince(h.requisition.stageSince) }))
    .filter((x): x is { h: HomeData; days: number } => x.days !== null && x.h.requisition.status !== null);

  const recruiters = new Map<string, Dashboard['workload']['recruiters'][number]>();
  const managers = new Map<string, Dashboard['workload']['hiringManagers'][number]>();
  for (const h of open) {
    const r = h.requisition;
    if (r.recruiterId) {
      const row = recruiters.get(r.recruiterId) ?? { id: r.recruiterId, name: h.users[r.recruiterId] ?? 'Unknown user', openRequisitions: 0, candidatesWaiting: 0 };
      row.openRequisitions += 1;
      row.candidatesWaiting += h.applications.filter((c) => FOR_REVIEW.includes(c.queue)).length;
      recruiters.set(r.recruiterId, row);
    }
    if (r.hiringManagerId) {
      const row = managers.get(r.hiringManagerId) ?? { id: r.hiringManagerId, name: h.users[r.hiringManagerId] ?? 'Unknown user', decisionsWaiting: 0 };
      row.decisionsWaiting += pendingDecisions(h).filter((p) => p.role === 'Hiring manager').length;
      managers.set(r.hiringManagerId, row);
    }
  }
  const byName = <T extends Person>(rows: Iterable<T>) => [...rows].sort((a, b) => a.name.localeCompare(b.name));

  const outcomes = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>;
  for (const l of homes.flatMap((h) => h.log)) {
    if (l.kind === 'Outcome' && l.action && (OUTCOMES as readonly string[]).includes(l.action)) outcomes[l.action as Outcome] += 1;
  }

  const weeks = Array.from({ length: WEEKS }, (_, i) => ({
    weekOf: new Date(now.getTime() - (WEEKS - i) * 7 * DAY + DAY).toISOString().slice(0, 10),
    count: 0,
  }));
  let openedWithoutDate = 0;
  let firstWeek = WEEKS;
  for (const h of homes) {
    const at = h.requisition.openedAt ? Date.parse(h.requisition.openedAt) : NaN;
    if (Number.isNaN(at)) {
      openedWithoutDate += 1;
      continue;
    }
    const ago = Math.floor((now.getTime() - at) / (7 * DAY));
    if (ago >= 0 && ago < WEEKS) {
      weeks[WEEKS - 1 - ago].count += 1;
      firstWeek = Math.min(firstWeek, WEEKS - 1 - ago);
    }
  }

  return {
    tiles: {
      openRequisitions: open.length,
      inScreening: screening.length,
      oldestScreeningDays: oldest(screening.map((c) => c.since)),
      inInterview: candidates.filter((c) => c.queue === 'Interview').length,
      decisionsWaiting: attention.length,
      oldestDecisionDays: attention[0]?.days ?? null,
      scorecardsPending: open.reduce((n, h) => n + h.scorecards.pending, 0),
      oldestScorecardDays: oldest(open.map((h) => h.scorecards.oldestPendingAt)),
    },
    outcomes,
    attention,
    stalled: inStage
      .filter((x) => x.days >= STALLED_DAYS)
      .sort((a, b) => b.days - a.days)
      .map(({ h }) => watch(h)),
    recent: homes
      .filter((h) => h.requisition.openedAt)
      .sort((a, b) => b.requisition.openedAt!.localeCompare(a.requisition.openedAt!))
      .slice(0, RECENT_ROWS)
      .map(watch),
    busiest: open
      .map(watch)
      .filter((b) => b.waiting > 0)
      .sort((a, b) => b.waiting - a.waiting || a.code.localeCompare(b.code))
      .slice(0, BUSIEST_ROWS),
    workload: { recruiters: byName(recruiters.values()), hiringManagers: byName(managers.values()) },
    byStage: [
      { stage: 'Not opened', count: homes.filter((h) => !h.requisition.status).length },
      ...STATUSES.map((stage) => ({ stage, count: homes.filter((h) => h.requisition.status === stage).length })),
    ],
    stageDays: STATUSES.filter((s) => s !== 'Closed')
      .map((stage) => {
        const rows = inStage.filter((x) => x.h.requisition.status === stage);
        return { stage, avgDays: rows.length ? Math.round(rows.reduce((n, x) => n + x.days, 0) / rows.length) : 0, requisitions: rows.length };
      })
      .filter((s) => s.requisitions > 0),
    pipeline: queueCounts(candidates),
    openedPerWeek: weeks.slice(firstWeek),
    openedWithoutDate,
  };
}

/** How long one pending decision has waited: since its version was proposed, or since the oldest candidate it covers entered the queue. */
function decisionAge(h: HomeData, target: PendingTarget, oldest: (ats: (string | null | undefined)[]) => number | null): number | null {
  switch (target.kind) {
    case 'jd':
      return oldest([h.jd?.createdAt]);
    case 'criteria':
      return oldest([h.criteria?.createdAt]);
    case 'market':
      return oldest([h.brief?.createdAt]);
    case 'kit':
      return oldest([h.kit?.createdAt]);
    case 'queues':
      return oldest(h.applications.filter((c) => FOR_REVIEW.includes(c.queue)).map((c) => c.since));
    case 'ratings': {
      const decided = new Set(h.log.filter((l) => l.kind === 'Outcome').map((l) => l.applicationId));
      return oldest(h.applications.filter((c) => c.queue === 'Interview' && !decided.has(c.id)).map((c) => c.since));
    }
    default:
      return null;
  }
}
