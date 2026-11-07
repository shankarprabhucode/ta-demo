import type { CandidateAction, HomeData, Queue } from '../data/types';
import { BOARD_COLUMNS, offeredActions, type Board, type BoardCandidate, type CriterionEvidence } from './board';
import { formatDay } from './format';
import { scorecardsFor } from './work';

/** Queues that wait on the recruiter's decision come first; the rest follow in board order. */
const DECIDE: readonly Queue[] = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];
const GROUP_ORDER: readonly Queue[] = [...DECIDE, 'Unscreened', 'Interview', 'Hold'];

export interface MatrixColumn {
  criterionId: string;
  /** At most about 16 characters, for the column head; the full sentence is its tooltip. */
  short: string;
  full: string;
  mustHave: boolean;
}

export interface MatrixRow {
  candidate: BoardCandidate;
  /** One cell per column, in column order. */
  cells: (CriterionEvidence | null)[];
  /** "Unclear on Spark 4+ yrs" or "1 partly, none unclear": which criteria, never a count out of a total. */
  assessment: string;
  lastChange: string | null;
  interviewerAssigned: boolean;
  readyForOutcome: boolean;
  actions: CandidateAction[];
}

export interface MatrixGroup {
  queue: Queue;
  decide: boolean;
  rows: MatrixRow[];
}

export type MatrixSort = 'Needs my decision first' | 'Candidate ID';
export const MATRIX_SORTS: readonly MatrixSort[] = ['Needs my decision first', 'Candidate ID'];

/** A short column label: the first words up to about 16 characters. */
export function shortLabel(text: string, max = 16): string {
  const t = text.trim();
  if (t.length <= max + 2) return t;
  let out = '';
  for (const word of t.split(/\s+/)) {
    if ((out + ' ' + word).trim().length > max) break;
    out = (out + ' ' + word).trim();
  }
  return `${out || t.slice(0, max)}…`;
}

/** Columns: the must-have criteria the candidates were matched on, in criteria order. */
export function matrixColumns(board: Board): MatrixColumn[] {
  const seen = new Map<string, MatrixColumn>();
  const order = new Map<string, number>();
  for (const c of BOARD_COLUMNS.flatMap((q) => board[q])) {
    c.evidence.forEach((e, i) => {
      if (!e.criterionId || !e.mustHave || seen.has(e.criterionId)) return;
      seen.set(e.criterionId, { criterionId: e.criterionId, short: shortLabel(e.criterion), full: e.criterion, mustHave: e.mustHave });
      order.set(e.criterionId, i);
    });
  }
  return [...seen.values()].sort((a, b) => (order.get(a.criterionId) ?? 0) - (order.get(b.criterionId) ?? 0));
}

export function assessment(evidence: CriterionEvidence[], columns: MatrixColumn[]): string {
  if (evidence.length === 0) return 'Not matched yet';
  const label = (e: CriterionEvidence) => columns.find((c) => c.criterionId === e.criterionId)?.short ?? shortLabel(e.criterion);
  const must = evidence.filter((e) => e.mustHave);
  const unclear = must.filter((e) => e.verdict === 'Unclear' || e.verdict === null);
  const partly = must.filter((e) => e.verdict === 'Partly met');
  if (unclear.length > 0) return `Unclear on ${unclear.map(label).join(', ')}`;
  if (partly.length > 0) return `Partly on ${partly.map(label).join(', ')}`;
  return 'Every must-have met';
}

/** Rows grouped by queue, decisions first. Candidates sort by code inside a group, never by how much evidence they have. */
export function matrix(board: Board, home: HomeData | null, users: Record<string, string>, filter: Queue | 'All', sort: MatrixSort): { columns: MatrixColumn[]; groups: MatrixGroup[] } {
  const columns = matrixColumns(board);
  const decided = new Set((home?.log ?? []).filter((l) => l.kind === 'Outcome').map((l) => l.candidateId));
  const row = (c: BoardCandidate): MatrixRow => {
    const last = (home?.log ?? [])
      .filter((l) => l.candidateId === c.id && l.kind === 'Transition')
      .sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))[0];
    const cards = home ? scorecardsFor(home, c.id) : { cards: [], ready: false };
    return {
      candidate: c,
      cells: columns.map((col) => c.evidence.find((e) => e.criterionId === col.criterionId) ?? null),
      assessment: assessment(c.evidence, columns),
      lastChange: last ? `${formatDay(last.occurredAt)} · ${(last.actorId && users[last.actorId]) || 'matching'}` : null,
      interviewerAssigned: cards.cards.length > 0 && c.queue !== 'Interview',
      readyForOutcome: c.queue === 'Interview' && cards.ready && !decided.has(c.id),
      actions: offeredActions(c.queue),
    };
  };
  const queues = GROUP_ORDER.filter((q) => filter === 'All' || q === filter);
  if (sort === 'Candidate ID') {
    const rows = queues.flatMap((q) => board[q]).sort((a, b) => a.code.localeCompare(b.code)).map(row);
    return { columns, groups: rows.length ? [{ queue: filter === 'All' ? 'Unscreened' : filter, decide: false, rows }] : [] };
  }
  return {
    columns,
    groups: queues.filter((q) => board[q].length > 0).map((q) => ({ queue: q, decide: DECIDE.includes(q), rows: board[q].map(row) })),
  };
}

/** Candidates the bulk bar may act on with this action: each must offer it. */
export function bulkTargets(rows: MatrixRow[], selected: ReadonlySet<string>, action: CandidateAction): MatrixRow[] {
  return rows.filter((r) => selected.has(r.candidate.id) && r.actions.includes(action));
}
