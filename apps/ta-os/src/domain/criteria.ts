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

/** Locked with nobody named: the extraction flow locked it (ADR 0020). A lock a person made always names them. */
export function lockedAutomatically(version: { status: string | null; lockedById: string | null }): boolean {
  return version.status === 'Locked' && !version.lockedById;
}

/** A locked version is never edited; the newest one can be reopened as an editable copy, the next version. */
export function canReopen(versions: { id: string; version: number; status: string | null }[], versionId: string): boolean {
  const newest = [...versions].sort((a, b) => b.version - a.version)[0];
  return !!newest && newest.id === versionId && newest.status === 'Locked';
}

/** Must-haves first, then by ordinal. */
export function ordered(criteria: CriterionDetail[]): CriterionDetail[] {
  return [...criteria].sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || a.ordinal - b.ordinal);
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

/** A person adds a criterion to a draft that is not locked yet: after the last one, checked like an edit. */
export async function addCriterion(data: CriteriaDataSource, requisitionId: string, version: { id: string; status: string | null }, existing: CriterionDetail[], edit: CriterionEdit): Promise<number> {
  if (!canEdit(version.status)) throw new InvalidEditError('Criteria can be added only before they are locked.');
  const clean = validateEdit(edit);
  const ordinal = Math.max(0, ...existing.map((c) => c.ordinal)) + 1;
  await data.addCriterion(requisitionId, version.id, ordinal, clean);
  return ordinal;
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

/** Reopens the newest locked version as an editable copy (ADR 0020); a refusal comes back as an error with the flow's message. */
export async function reopen(data: CriteriaDataSource, input: { criteriaVersionId: string; rowVersion: string | null; actorId: string | null }): Promise<string> {
  if (!input.actorId) throw new DecisionRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.reopenCriteria({ criteriaVersionId: input.criteriaVersionId, actorId: input.actorId, rowVersion: input.rowVersion });
  if (out.result !== 'ok') throw new DecisionRefusedError(out.message || 'The criteria could not be reopened.');
  return out.message;
}
