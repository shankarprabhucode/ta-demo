import type { RequisitionStatus } from '../data/types';

/**
 * The one stage list every screen shows. Display only: the stored status keeps its seven values, which ta_Transition
 * checks, and each maps onto one of these.
 */
export const STAGES = ['Draft', 'Criteria', 'Screening', 'Interviewing', 'Decision', 'Closed'] as const;
export type Stage = (typeof STAGES)[number];

const MAP: Record<RequisitionStatus, Stage> = {
  Draft: 'Draft',
  'Criteria review': 'Criteria',
  'Criteria locked': 'Criteria',
  Screening: 'Screening',
  Interviewing: 'Interviewing',
  'Decision pending': 'Decision',
  Closed: 'Closed',
};

/** A requisition not opened yet shows as Draft. */
export function stageOf(status: RequisitionStatus | string | null): Stage {
  return (status && MAP[status as RequisitionStatus]) || 'Draft';
}
