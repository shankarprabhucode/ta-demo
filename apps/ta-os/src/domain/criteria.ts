import type { CriteriaDataSource, CriteriaDecision, CriterionDetail, CriterionEdit } from '../data/types';

/** Criteria may be edited and toggled before the lock; a locked or superseded version is read-only (CLAUDE.md). */
export function canEdit(status: string | null): boolean {
  return status === 'Draft' || status === 'Proposed';
}

/** Only a Proposed version waits for the hiring manager's decision. */
export function canDecide(status: string | null): boolean {
  return status === 'Proposed';
}

/**
 * Starting "left out" set on a Proposed version: everything already left out, plus every flagged criterion. As on the
 * Teams card, a flagged criterion stays in the lock only when the person switches it back on.
 */
export function defaultLeaveOut(criteria: CriterionDetail[]): Set<string> {
  return new Set(criteria.filter((c) => !c.includedInLock || c.flag !== 'None').map((c) => c.id));
}

/** Must-haves first, then by ordinal. */
export function ordered(criteria: CriterionDetail[]): CriterionDetail[] {
  return [...criteria].sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || a.ordinal - b.ordinal);
}

export interface JdSegment {
  text: string;
  /** Criteria whose source sentence covers this segment. */
  criterionIds: string[];
}

/**
 * Where a source sentence sits in the JD, as [start, end) in the original text. Whitespace runs match any whitespace;
 * the match is case-sensitive and verbatim otherwise. Null when the sentence is not in the text.
 */
export function findSource(jd: string, quote: string | null): [number, number] | null {
  const words = quote?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words.length === 0) return null;
  const pattern = new RegExp(words.map(escape).join('\\s+'));
  const match = pattern.exec(jd);
  return match ? [match.index, match.index + match[0].length] : null;
}

/** The JD cut into plain and highlighted pieces, one highlight per located source sentence. */
export function jdSegments(jd: string, criteria: CriterionDetail[]): JdSegment[] {
  const marks = criteria
    .map((c) => ({ id: c.id, span: findSource(jd, c.sourceQuote) }))
    .filter((m): m is { id: string; span: [number, number] } => m.span !== null);
  const cuts = [...new Set([0, jd.length, ...marks.flatMap((m) => m.span)])].sort((a, b) => a - b);
  const segments: JdSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [start, end] = [cuts[i], cuts[i + 1]];
    if (start === end) continue;
    const ids = marks.filter((m) => m.span[0] <= start && end <= m.span[1]).map((m) => m.id);
    segments.push({ text: jd.slice(start, end), criterionIds: ids });
  }
  return segments;
}

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class StaleCriterionError extends Error {
  constructor() {
    super('This criterion was changed by someone else since the screen loaded. Refresh and edit again.');
    this.name = 'StaleCriterionError';
  }
}

export class InvalidEditError extends Error {}

export function validateEdit(edit: CriterionEdit): CriterionEdit {
  const clean = {
    text: edit.text.trim(),
    mustHave: edit.mustHave,
    definition: edit.definition.trim(),
    evidenceRule: edit.evidenceRule.trim(),
  };
  if (!clean.text) throw new InvalidEditError('The criterion text cannot be empty.');
  if (clean.text.length > 400) throw new InvalidEditError('The criterion text is limited to 400 characters.');
  if (clean.definition.length > 2000 || clean.evidenceRule.length > 2000) {
    throw new InvalidEditError('Definition and evidence rule are limited to 2000 characters each.');
  }
  return clean;
}

/** Saves an edit unless the row changed since the screen read it. */
export async function saveCriterion(data: CriteriaDataSource, criterion: CriterionDetail, edit: CriterionEdit): Promise<void> {
  const clean = validateEdit(edit);
  const now = await data.readCriterionVersion(criterion.id);
  if (criterion.rowVersion !== null && now !== null && now !== criterion.rowVersion) throw new StaleCriterionError();
  await data.updateCriterion(criterion.id, clean);
}

export class DecisionRefusedError extends Error {}

/** Lock or request changes through the shared flow; a refusal comes back as an error with the flow's message. */
export async function decide(
  data: CriteriaDataSource,
  input: {
    criteriaVersionId: string;
    rowVersion: string | null;
    decision: CriteriaDecision;
    leaveOut: Set<string>;
    comment: string;
    actorId: string | null;
  },
): Promise<string> {
  const comment = input.comment.trim();
  if (input.decision === 'RequestChanges' && !comment) throw new DecisionRefusedError('Enter a comment to request changes.');
  if (!input.actorId) throw new DecisionRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.decideCriteria({
    criteriaVersionId: input.criteriaVersionId,
    decision: input.decision,
    leaveOutIds: input.decision === 'LockCriteria' ? [...input.leaveOut] : [],
    comment: comment || null,
    actorId: input.actorId,
    rowVersion: input.rowVersion,
  });
  if (out.result !== 'ok') throw new DecisionRefusedError(out.message || 'The decision was refused.');
  return out.message;
}
