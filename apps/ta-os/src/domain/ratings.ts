import type { KitRow, Outcome, OutcomeRow, Rating, RatingsData, RatingsDataSource } from '../data/types';
import { RATINGS } from '../data/types';

export interface RatingsCandidate {
  id: string;
  code: string;
  submitted: number;
  expected: number;
  outcome: OutcomeRow | null;
}

/** Candidates in Interview or with a scorecard, by code. Counts are scorecards in, never a measure of the candidate. */
export function ratingsCandidates(data: RatingsData): RatingsCandidate[] {
  const withCards = new Set(data.scorecards.map((s) => s.applicationId));
  return data.applications
    .filter((c) => c.queue === 'Interview' || withCards.has(c.id))
    .map((c) => {
      // Every scorecard counts, whichever kit it was issued on; the grid flags the ones on an older kit.
      const cards = data.scorecards.filter((s) => s.applicationId === c.id);
      return {
        id: c.id,
        code: c.code,
        submitted: cards.filter((s) => s.submitted).length,
        expected: cards.length,
        outcome: data.outcomes.filter((o) => o.applicationId === c.id).at(-1) ?? null,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}

/**
 * The kit the grid compares on: the newest Published kit, else the newest among the candidate's scorecards. A
 * scorecard on another kit stays in the grid, flagged, so publishing a kit never hides an in-flight scorecard.
 */
export function kitFor(data: RatingsData, applicationId: string): KitRow | null {
  const ids = new Set(data.scorecards.filter((s) => s.applicationId === applicationId).map((s) => s.kitId));
  const newest = (kits: KitRow[]) => [...kits].sort((a, b) => b.version - a.version)[0] ?? null;
  return newest(data.kits.filter((k) => k.status === 'Published')) ?? newest(data.kits.filter((k) => ids.has(k.id)));
}

export interface GridColumn {
  scorecardId: string;
  interviewer: string;
  /** The kit version this scorecard was issued on. */
  kitVersion: number | null;
  /** Issued on a different kit from the one the grid shows: two rubrics are being compared. */
  otherKit: boolean;
  submitted: boolean;
  dueAt: string | null;
  submittedAt: string | null;
  overallNotes: string | null;
}

export interface GridCell {
  rating: Rating | null;
  evidenceHeard: string | null;
}

export interface GridRow {
  criterionId: string;
  criterion: string;
  mustHave: boolean;
  /** One cell per column; pending scorecards always give an empty cell, so no draft is shown. */
  cells: (GridCell | null)[];
  /** Submitted ratings two or more levels apart: a prompt for the panel to talk, not a figure. */
  discuss: boolean;
  /** Set on a criterion only an older kit's scorecard rated: that kit's version. */
  onlyOnKit?: number;
}

export interface Grid {
  kit: KitRow | null;
  columns: GridColumn[];
  rows: GridRow[];
}

export function buildGrid(data: RatingsData, applicationId: string): Grid {
  const kit = kitFor(data, applicationId);
  const kits = new Map(data.kits.map((k) => [k.id, k]));
  const cards = data.scorecards
    .filter((s) => s.applicationId === applicationId)
    .sort((a, b) => Number(b.submitted) - Number(a.submitted) || name(data, a.interviewerId).localeCompare(name(data, b.interviewerId)));
  const columns = cards.map((s) => ({
    scorecardId: s.id,
    interviewer: name(data, s.interviewerId),
    kitVersion: s.kitId ? (kits.get(s.kitId)?.version ?? null) : null,
    otherKit: !!kit && s.kitId !== kit.id,
    submitted: s.submitted,
    dueAt: s.dueAt,
    submittedAt: s.submittedAt,
    overallNotes: s.submitted ? s.overallNotes : null,
  }));
  const criteria = data.criteria
    .filter((c) => kit?.criteriaVersionId && c.criteriaVersionId === kit.criteriaVersionId && c.includedInLock)
    .sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || a.ordinal - b.ordinal);
  // A scorecard on another kit rated that kit's criteria: its rating shows on the shown kit's criterion of the same
  // name, and a criterion the shown kit lacks gets a row of its own, so a submitted rating is never hidden.
  const byId = new Map(data.criteria.map((c) => [c.id, c]));
  const key = (text: string) => text.trim().toLowerCase();
  const itemFor = (scorecardId: string, criterionId: string, text: string) =>
    data.items.find((i) => i.scorecardId === scorecardId && i.criterionId === criterionId) ??
    data.items.find((i) => i.scorecardId === scorecardId && i.criterionId !== criterionId && key((i.criterionId && byId.get(i.criterionId)?.text) || '') === key(text));
  const row = (criterionId: string, text: string, mustHave: boolean, onlyOnKit?: number): GridRow => {
    const cells = cards.map((s) => {
      if (!s.submitted) return null;
      const item = itemFor(s.id, criterionId, text);
      return item ? { rating: item.rating, evidenceHeard: item.evidenceHeard } : { rating: null, evidenceHeard: null };
    });
    return { criterionId, criterion: text, mustHave, cells, discuss: apart(cells.map((x) => x?.rating ?? null)), ...(onlyOnKit === undefined ? {} : { onlyOnKit }) };
  };
  const rows = criteria.map((c) => row(c.id, c.text, c.mustHave));
  const shown = new Set(criteria.map((c) => key(c.text)));
  for (const s of cards.filter((x) => x.submitted && kit && x.kitId !== kit.id)) {
    for (const item of data.items.filter((i) => i.scorecardId === s.id)) {
      const c = item.criterionId ? byId.get(item.criterionId) : undefined;
      if (!c || shown.has(key(c.text))) continue;
      shown.add(key(c.text));
      rows.push(row(c.id, c.text, c.mustHave, s.kitId ? kits.get(s.kitId)?.version : undefined));
    }
  }
  return { kit, columns, rows };
}

function apart(ratings: (Rating | null)[]): boolean {
  const levels = ratings.filter((r): r is Rating => r !== null).map((r) => RATINGS.indexOf(r));
  return levels.length >= 2 && Math.max(...levels) - Math.min(...levels) >= 2;
}

function name(data: RatingsData, id: string | null): string {
  return (id && data.users[id]) || 'Interviewer';
}

/**
 * Why the outcome cannot be recorded yet, or null when it can: the candidate needs an interview kit and at least one
 * submitted scorecard on it, so a decision always follows an interview.
 */
export function outcomeBlocker(grid: Grid): string | null {
  if (!grid.kit) return 'No interview kit yet. Build and publish the interview kit, then interviewers submit scorecards.';
  if (!grid.columns.some((c) => c.submitted)) {
    return grid.columns.length === 0
      ? `No scorecards on interview kit v${grid.kit.version} yet. The outcome is recorded once interviewers have submitted theirs.`
      : 'No scorecard is submitted yet. The outcome is recorded once at least one interviewer has submitted.';
  }
  return null;
}

export class OutcomeRefusedError extends Error {}

/** Record Proceed, Hold or Close through the shared flow. Every outcome needs a reason. */
export async function recordOutcome(
  data: RatingsDataSource,
  input: { applicationId: string; kitId: string | null; decision: Outcome | null; reason: string; actorId: string | null },
): Promise<void> {
  const reason = input.reason.trim();
  if (!input.decision) throw new OutcomeRefusedError('Choose Proceed, Hold or Close.');
  if (!reason) throw new OutcomeRefusedError('Enter a reason. Every outcome is recorded with the reason for it.');
  if (!input.kitId) throw new OutcomeRefusedError('This candidate has no interview kit, so there is nothing to decide on yet.');
  if (!input.actorId) throw new OutcomeRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.recordOutcome({
    applicationId: input.applicationId,
    interviewKitId: input.kitId,
    decision: input.decision,
    reason: reason || null,
    actorId: input.actorId,
  });
  if (out.result !== 'ok') throw new OutcomeRefusedError(out.message || 'The outcome was refused.');
}

export type Agreement = 'agree' | 'within1' | 'differ';

/**
 * How far apart the submitted ratings on one criterion are: a prompt for the panel to talk, never a figure. Null with
 * fewer than two ratings.
 */
export function agreement(cells: (GridCell | null)[]): Agreement | null {
  const levels = cells.map((c) => c?.rating).filter((r): r is Rating => !!r).map((r) => RATINGS.indexOf(r));
  if (levels.length < 2) return null;
  const spread = Math.max(...levels) - Math.min(...levels);
  return spread === 0 ? 'agree' : spread === 1 ? 'within1' : 'differ';
}

export type Readiness = 'ready' | 'waiting' | 'decided';

/** Where a candidate stands for the hiring manager: every scorecard in, still waiting, or an outcome recorded. */
export function readiness(c: RatingsCandidate): Readiness {
  if (c.outcome) return 'decided';
  return c.expected > 0 && c.submitted === c.expected ? 'ready' : 'waiting';
}
