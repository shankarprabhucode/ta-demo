import type { FitEvidence, RequisitionMatch, Verdict } from '../data/types';
import type { ListedApplication, PersonLine } from './candidates';

/**
 * A candidate's fit against open requisitions (ADR 0013). The kernel (ta_VerifyFit) writes each match's evidence as
 * {"items": [{criterion_id, criterion, must_have, verdict, quote, verified}]}; matches are suggestions, never scores.
 */

const VERDICT: Record<string, Verdict> = { met: 'Met', partly_met: 'Partly met', unclear: 'Unclear' };

export function parseFitEvidence(json: string | null | undefined): FitEvidence[] {
  if (!json) return [];
  try {
    const doc = JSON.parse(json) as { items?: Record<string, unknown>[] };
    return (doc.items ?? []).map((i) => ({
      criterionId: String(i.criterion_id ?? ''),
      criterion: typeof i.criterion === 'string' ? i.criterion : null,
      mustHave: i.must_have === true,
      verdict: VERDICT[String(i.verdict)] ?? 'Unclear',
      quote: typeof i.quote === 'string' ? i.quote : '',
      verified: i.verified === true,
    }));
  } catch {
    return [];
  }
}

/**
 * The newest match per requisition, leaving out requisitions the candidate has applied to since (an Added match shows
 * there as the application). Order: suggestions first, then by evidence, then newest; never by a score.
 */
export function currentMatches(matches: RequisitionMatch[], appliedRequisitionIds: string[]): RequisitionMatch[] {
  const applied = new Set(appliedRequisitionIds);
  const newest = new Map<string, RequisitionMatch>();
  for (const m of [...matches].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))) {
    if (!newest.has(m.requisitionId)) newest.set(m.requisitionId, m);
  }
  const queueOrder = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];
  const rank = (m: RequisitionMatch) => (m.queue ? queueOrder.indexOf(m.queue) : queueOrder.length);
  return [...newest.values()]
    .filter((m) => !applied.has(m.requisitionId) || m.status === 'Added')
    .filter((m) => m.status !== 'Added')
    .sort((a, b) => Number(a.status === 'Dismissed') - Number(b.status === 'Dismissed') || rank(a) - rank(b) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
}

/** The application whose resume the profile shows: the one with the newest activity, else the first. */
export function newestApplication(person: PersonLine): ListedApplication | null {
  const at = (a: ListedApplication) => a.latest?.at ?? a.since ?? '';
  return [...person.applications].sort((a, b) => at(b).localeCompare(at(a)))[0] ?? null;
}

/** When the person first appeared: the earliest time any of their applications shows. */
export function firstSeen(person: PersonLine, logTimes: (string | null)[]): string | null {
  const times = [...person.applications.map((a) => a.since), ...logTimes].filter((t): t is string => !!t).sort();
  return times[0] ?? null;
}
