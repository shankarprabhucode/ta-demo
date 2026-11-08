import type { HomeData } from '../data/types';
import type { PendingTarget } from './home';
import { publishedKitVersion } from './work';

/**
 * A data-integrity finding the app detects and shows rather than hides: a scorecard on an older kit, an interviewer
 * on a candidate who is not in Interview, an outcome without a reason.
 */
export interface Alert {
  reqId: string;
  kind: 'olderKit' | 'notInInterview' | 'outcomeWithoutReason';
  lead: string;
  text: string;
  target: PendingTarget;
  /** The button that opens where it is fixed. */
  fix: string;
}

export function governanceAlerts(home: HomeData): Alert[] {
  const r = home.requisition;
  const code = (id: string | null) => home.applications.find((c) => c.id === id)?.code ?? 'A candidate';
  const who = (id: string | null) => (id && home.users[id]) || 'an interviewer';
  const decided = new Set(home.log.filter((l) => l.kind === 'Outcome').map((l) => l.applicationId));
  const out: Alert[] = [];

  const kit = publishedKitVersion(home);
  for (const c of home.cards) {
    if (!c.submitted && kit !== null && c.kitVersion !== null && c.kitVersion < kit) {
      out.push({
        reqId: r.id,
        kind: 'olderKit',
        lead: 'Interviewer on an older kit.',
        text: `${r.code}: the scorecard for ${code(c.applicationId)} (${who(c.interviewerId)}) was issued on kit v${c.kitVersion}; kit v${kit} is published. Ratings will compare two rubrics.`,
        target: { kind: 'ratings' },
        fix: 'Review ratings',
      });
    }
  }

  const flagged = new Set<string>();
  for (const c of home.cards) {
    const candidate = home.applications.find((x) => x.id === c.applicationId);
    if (!candidate || flagged.has(candidate.id) || decided.has(candidate.id) || candidate.queue === 'Interview') continue;
    flagged.add(candidate.id);
    out.push({
      reqId: r.id,
      kind: 'notInInterview',
      lead: 'Interviewer assigned outside Interview.',
      text: `${r.code}: ${candidate.code} has an interviewer assigned (${who(c.interviewerId)}) but is in the ${candidate.queue ?? 'Unscreened'} queue.`,
      target: { kind: 'queues' },
      fix: 'Open screening',
    });
  }

  for (const l of home.log) {
    if (l.kind === 'Outcome' && !l.comment?.trim()) {
      out.push({
        reqId: r.id,
        kind: 'outcomeWithoutReason',
        lead: 'Outcome without a reason.',
        text: `${r.code}: ${l.action ?? 'An outcome'} for ${code(l.applicationId)} was recorded without a reason. Outcomes now need one.`,
        target: { kind: 'ratings' },
        fix: 'Open ratings',
      });
    }
  }
  return out;
}
