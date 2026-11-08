import type { HomeData } from '../data/types';
import { pendingDecisions, type PendingDecision } from './home';

export type ListFilter = 'Open' | 'All' | 'Closed';

export interface RequisitionListRow {
  id: string;
  code: string;
  name: string;
  status: string | null;
  levelLocation: string;
  hiringManager: string | null;
  recruiter: string | null;
  applications: number;
  inInterview: number;
  /** The same rules as Home and the agent's pending-decisions tool. */
  waiting: PendingDecision[];
  openedAt: string | null;
}

export function listRows(homes: HomeData[]): RequisitionListRow[] {
  return homes.map((h) => {
    const r = h.requisition;
    const name = (id: string | null) => (id && h.users[id]) || null;
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      status: r.status,
      levelLocation: [r.level, r.location].filter(Boolean).join(' · '),
      hiringManager: name(r.hiringManagerId),
      recruiter: name(r.recruiterId),
      applications: h.applications.length,
      inInterview: h.applications.filter((c) => c.queue === 'Interview').length,
      waiting: pendingDecisions(h),
      openedAt: r.openedAt,
    };
  });
}

/** Open means not Closed. Search matches code or title. Newest requisition (highest code) first, never ranked otherwise. */
export function filterRows(rows: RequisitionListRow[], filter: ListFilter, search: string): RequisitionListRow[] {
  const q = search.trim().toLowerCase();
  return rows
    .filter((r) => (filter === 'All' ? true : filter === 'Closed' ? r.status === 'Closed' : r.status !== 'Closed'))
    .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
    .sort((a, b) => b.code.localeCompare(a.code, undefined, { numeric: true }));
}
