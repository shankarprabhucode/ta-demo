import type { Queue } from '../data/types';
import type { CriterionEvidence } from './board';
import type { MatchBar } from './pipeline';
import { SCREENED } from './work';

/**
 * The fit summary of one candidate on one requisition (ADR 0021): what the AI match found, said in one place. It is
 * the evidence added up in words, never a score: the band is the queue ta_Screen sorted the candidate into, the rows
 * count verdicts per criterion, and nothing here compares one candidate with another, grades them, or says what to do
 * with them. A person reads it and decides.
 */

export type Band = Extract<Queue, 'Strong evidence' | 'Mixed' | 'Unclear' | 'Needs review'>;

export interface FitRow {
  label: string;
  /** "2 of 3 met · 1 partly". */
  detail: string;
  /** One mark per criterion, in the order they were checked: a picture of the detail, which says the same in words. */
  marks: MatchBar[];
}

export interface FitSummary {
  /** The band the kernel sorted the candidate into; null once a person has moved them (Interview, Hold). */
  band: Band | null;
  /** What the band means for this candidate: the kernel's own reason when it gave one. */
  meaning: string;
  rows: FitRow[];
  /** Criteria that are not fully met, must-haves first: what a recruiter may want to ask about. */
  toCheck: string[];
}

/** What each band means, as ta_Screen decides it (kernel/TA.Kernel/Screen.cs). */
const MEANING: Record<Band, string> = {
  'Strong evidence': 'Every must-have is met, each with a quote found in the resume.',
  Mixed: 'No must-have is unclear; at least one is only partly met.',
  Unclear: 'At least one must-have is unclear: the resume neither shows it nor rules it out.',
  'Needs review': 'The evidence cannot be relied on yet. A person needs to look at it first.',
};

const MARK: Record<string, MatchBar> = { Met: 'met', 'Partly met': 'partly', Unclear: 'unclear' };

function row(label: string, items: CriterionEvidence[]): FitRow {
  const marks = items.map((e) => MARK[e.verdict ?? ''] ?? 'unclear');
  const n = (m: MatchBar) => marks.filter((x) => x === m).length;
  const rest = [n('partly') ? `${n('partly')} partly` : null, n('unclear') ? `${n('unclear')} unclear` : null].filter(Boolean);
  return { label, detail: [`${n('met')} of ${items.length} met`, ...rest].join(' · '), marks };
}

export function fitSummary(evidence: CriterionEvidence[], queue: Queue | null, triageReason: string | null): FitSummary | null {
  if (evidence.length === 0) return null;
  const band = queue && (SCREENED as readonly Queue[]).includes(queue) ? (queue as Band) : null;
  const must = evidence.filter((e) => e.mustHave);
  const nice = evidence.filter((e) => !e.mustHave);
  const quoted = evidence.filter((e) => e.quote);
  const found = quoted.filter((e) => e.quoteVerified).length;
  // "Strong evidence: every must-have met" -> "Every must-have met."
  const said = triageReason && band && triageReason.startsWith(`${band}:`) ? triageReason.slice(band.length + 1).trim() : '';
  const rows = [row('Must-haves', must)];
  if (nice.length > 0) rows.push(row('Nice-to-haves', nice));
  if (quoted.length > 0) rows.push({ label: 'Quotes found in the resume', detail: `${found} of ${quoted.length} quotes`, marks: quoted.map((e) => (e.quoteVerified ? 'met' : 'unclear')) });
  const open = (e: CriterionEvidence) => e.verdict !== 'Met';
  const word = (e: CriterionEvidence) => (e.verdict === 'Partly met' ? 'partly met' : 'unclear');
  return {
    band,
    meaning: said ? `${said.replace(/^./, (c) => c.toUpperCase())}.` : band ? MEANING[band] : 'A person has moved this candidate on; this is what the AI match found.',
    rows,
    toCheck: [...must.filter(open).map((e) => `${e.criterion} (${word(e)})`), ...nice.filter(open).map((e) => `${e.criterion} (${word(e)}, nice to have)`)],
  };
}

/** The band as a chip, for a pipeline card; null for a candidate who is not in one. */
export function bandChip(queue: Queue | null): { kind: 'met' | 'partly' | 'unclear'; text: Band } | null {
  if (queue === 'Strong evidence') return { kind: 'met', text: queue };
  if (queue === 'Mixed' || queue === 'Needs review') return { kind: 'partly', text: queue };
  if (queue === 'Unclear') return { kind: 'unclear', text: queue };
  return null;
}
