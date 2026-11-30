import type { InterviewRow, Queue, Recommendation, WatchlistFlag, WatchlistName } from '../data/types';
import { timeInQueue, type ApplicationLine } from './candidates';
import { formatDay } from './format';
import { SCREENED } from './work';
import { bandChip } from './fitSummary';

/**
 * The candidate pipeline as the design shows it: four columns over the existing queues, one card per application with
 * a bar per must-have and one action. The AI sorts; every move is a person's.
 */

/** How one must-have came out of the AI match; `notRun` until the match has run. */
export type MatchBar = 'met' | 'partly' | 'unclear' | 'notRun';

const BAR_WORD: Record<MatchBar, string> = { met: 'met', partly: 'partly met', unclear: 'unclear', notRun: 'not matched yet' };

/** The bars said in words, for a screen reader: "Must-haves: 2 met, 1 partly met, 1 unclear". */
export function matchLabel(bars: MatchBar[]): string {
  if (bars.length === 0) return 'Must-haves: none';
  const parts = (['met', 'partly', 'unclear', 'notRun'] as const)
    .map((k) => [k, bars.filter((b) => b === k).length] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${BAR_WORD[k]}`);
  return `Must-haves: ${parts.join(', ')}`;
}

// The board for one requisition (design C). Queues stay as they are underneath; the board groups them.

export const PIPELINE_COLUMNS = ['New', 'Recruiter screen', 'Interview', 'Outcome'] as const;
export type PipelineColumn = (typeof PIPELINE_COLUMNS)[number];

export const COLUMN_NOTE: Record<PipelineColumn, string> = {
  New: 'From the inbox or added by hand',
  'Recruiter screen': 'AI matched; the recruiter decides',
  Interview: 'Schedule a date; the interviewer gets the form in Teams',
  Outcome: 'Proceed, Hold or Do not proceed',
};

/** What the card's one button does; the screen decides where it leads. */
export type CardActionKind = 'watchlist' | 'screen' | 'schedule' | 'outcome';

export interface PipelineItem {
  /** The application. */
  id: string;
  candidateId: string | null;
  code: string;
  column: PipelineColumn;
  watchlist: { kind: 'met' | 'notMet' | 'neutral'; text: string } | null;
  /** The band the AI match sorted the candidate into, while they wait for the recruiter (ADR 0021). Never a rank. */
  band: { kind: 'met' | 'partly' | 'unclear'; text: string } | null;
  bars: MatchBar[];
  summary: string;
  sub: string;
  action: { kind: CardActionKind; label: string; primary: boolean } | null;
}

/** The column an application sits in: an outcome wins, then the queue. Hold stays with the recruiter's column. */
export function columnOf(queue: Queue | null, hasOutcome: boolean): PipelineColumn {
  if (hasOutcome) return 'Outcome';
  if (queue === 'Interview') return 'Interview';
  if (queue === 'Hold' || (queue !== null && SCREENED.includes(queue))) return 'Recruiter screen';
  return 'New';
}

/** The watchlist check in a few words. A match is a flag for a person to clear or confirm, never a rejection. */
export function watchlistChip(flag: WatchlistFlag | null | undefined): PipelineItem['watchlist'] {
  if (!flag || flag.status === null) return { kind: 'neutral', text: 'Watchlist not checked' };
  if (flag.status === 'Clear') return { kind: 'met', text: 'Watchlist clear' };
  if (flag.decision === 'Cleared') return { kind: 'met', text: 'Match cleared' };
  if (flag.decision === 'Confirmed') return { kind: 'notMet', text: 'Match confirmed' };
  return { kind: 'notMet', text: 'Watchlist match' };
}

const BAR: Record<string, MatchBar> = { Met: 'met', 'Partly met': 'partly', Unclear: 'unclear' };

/** "Proceed", "Hold" or "Do not proceed": the outcome as the design words it (Close and Reject are the same thing). */
export function outcomeWord(action: string): string {
  return action === 'Close' || action === 'Reject' ? 'Do not proceed' : action;
}

/** The first few words of a criterion, for a card's second line. */
export function shortCriterion(text: string, words = 4): string {
  const all = text.replace(/[.,;:]+$/, '').split(/\s+/);
  return all.length <= words ? all.join(' ') : `${all.slice(0, words).join(' ')}…`;
}

export interface PipelineInput {
  lines: ApplicationLine[];
  /** Each application's must-have evidence from its current evidence version; empty until the AI match has run. */
  evidence: Record<string, { criterion: string; mustHave: boolean; verdict: string | null }[]>;
  /** How many must-haves the locked criteria have: the bars shown before the match has run. */
  mustHaves: number;
  flags: Record<string, WatchlistFlag | null>;
  interviews: Pick<InterviewRow, 'applicationId' | 'status'>[];
  now: Date;
}

/** Every application as a card in its column, by candidate ID; nothing is ranked. */
export function pipeline(input: PipelineInput): Record<PipelineColumn, PipelineItem[]> {
  const out: Record<PipelineColumn, PipelineItem[]> = { New: [], 'Recruiter screen': [], Interview: [], Outcome: [] };
  for (const line of [...input.lines].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))) {
    const column = columnOf(line.queue, !!line.outcome);
    const flag = line.candidateId ? input.flags[line.candidateId] : null;
    const hit = !!flag && flag.status !== null && flag.status !== 'Clear' && !flag.decision;
    const must = (input.evidence[line.id] ?? []).filter((e) => e.mustHave);
    const bars: MatchBar[] = must.length ? must.map((e) => BAR[e.verdict ?? ''] ?? 'unclear') : Array.from({ length: input.mustHaves }, () => 'notRun' as const);
    const n = (b: MatchBar) => bars.filter((x) => x === b).length;
    const match = must.length
      ? [
          [n('met'), 'met'],
          [n('partly'), 'partly'],
          [n('unclear'), 'unclear'],
        ]
          .filter(([count]) => (count as number) > 0)
          .map(([count, word]) => `${count} ${word}`)
          .join(' · ')
      : 'AI match has not run yet';
    const waited = timeInQueue(line.since, input.now);
    const days = waited === null ? '' : waited === 'Today' ? 'since today' : waited;
    const unclear = must.filter((e) => e.verdict === 'Unclear').map((e) => shortCriterion(e.criterion));
    const mine = input.interviews.filter((v) => v.applicationId === line.id && v.status !== 'Cancelled');
    const done = mine.filter((v) => v.status === 'Feedback submitted').length;

    let summary = match;
    let sub = days ? `${days} waiting` : '';
    let action: PipelineItem['action'] = null;
    if (column === 'Recruiter screen') {
      sub = [line.queue === 'Hold' ? 'On hold' : unclear.length ? `Unclear on ${unclear.join(', ')}` : null, days].filter(Boolean).join(' · ');
      action = { kind: 'screen', label: line.queue === 'Hold' ? 'Review' : 'Screen', primary: line.queue !== 'Hold' };
    } else if (column === 'Interview') {
      summary = mine.length === 0 ? 'No interview scheduled' : `${done} of ${mine.length} ${mine.length === 1 ? 'scorecard' : 'scorecards'} in`;
      sub = days ? `In stage ${days}` : '';
      action = mine.length === 0 ? { kind: 'schedule', label: 'Schedule interview', primary: true } : done === mine.length ? { kind: 'outcome', label: 'Record outcome', primary: false } : null;
    } else if (column === 'Outcome' && line.outcome) {
      summary = outcomeWord(line.outcome.action);
      sub = [line.outcome.by, line.outcome.at ? formatDay(line.outcome.at) : null].filter(Boolean).join(' · ');
    }
    // A watchlist match waiting for a person comes first, wherever the candidate is.
    if (hit && column !== 'Outcome') action = { kind: 'watchlist', label: 'Review match', primary: true };
    out[column].push({ id: line.id, candidateId: line.candidateId, code: line.code, column, watchlist: watchlistChip(flag), band: column === 'Recruiter screen' ? bandChip(line.queue) : null, bars, summary, sub, action });
  }
  return out;
}

/** An interviewer's recommendation in the design's words. Display only: the stored values are ADR 0015's. */
export const RECOMMENDATION_WORD: Record<Recommendation, string> = { 'Move ahead': 'Proceed', Hold: 'Hold', Reject: 'Do not proceed' };

/** The watchlists by the names the Settings page gives them. */
export const LIST_LABEL: Record<WatchlistName, string> = { 'India employer': 'India employers', 'India university': 'India universities', 'USA company': 'USA companies' };

/** A watchlist match that still waits for a person. */
export const needsWatchlistReview = (flag: WatchlistFlag | null | undefined) => !!flag && flag.status !== null && flag.status !== 'Clear' && !flag.decision;
