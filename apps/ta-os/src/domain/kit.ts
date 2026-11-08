import type { KitContent, KitDataSource, KitDecision, KitQuestionEdit, KitQuestionRow } from '../data/types';

export { canDecide as canDecideKit, canEdit as canEditKit } from './criteria';

export interface QuestionGroup {
  criterionId: string | null;
  criterion: string;
  mustHave: boolean;
  questions: KitQuestionRow[];
}

/** Questions by criterion, must-haves first in criterion order; questions without a known criterion come last. */
export function questionGroups(kit: KitContent): QuestionGroup[] {
  const criteria = new Map(kit.criteria.map((c) => [c.id, c]));
  const groups = new Map<string | null, QuestionGroup>();
  const questions = kit.questions.filter((q) => q.kind === 'Question').sort((a, b) => a.ordinal - b.ordinal);
  for (const q of questions) {
    const c = q.criterionId ? criteria.get(q.criterionId) : undefined;
    const key = c ? c.id : null;
    if (!groups.has(key)) {
      groups.set(key, { criterionId: key, criterion: c?.text ?? 'Other questions', mustHave: c?.mustHave ?? false, questions: [] });
    }
    groups.get(key)!.questions.push(q);
  }
  const order = (g: QuestionGroup) => (g.criterionId ? (criteria.get(g.criterionId)?.ordinal ?? 0) : Number.MAX_SAFE_INTEGER);
  return [...groups.values()].sort((a, b) => {
    if (!a.criterionId || !b.criterionId) return Number(!a.criterionId) - Number(!b.criterionId);
    return Number(b.mustHave) - Number(a.mustHave) || order(a) - order(b);
  });
}

export interface ProbeGroup {
  applicationId: string;
  code: string;
  probes: (KitQuestionRow & { criterion: string })[];
}

/** Probes by candidate code; each names the criterion whose evidence gap it targets. */
export function probeGroups(kit: KitContent): ProbeGroup[] {
  const criteria = new Map(kit.criteria.map((c) => [c.id, c.text]));
  const codes = new Map(kit.applications.map((c) => [c.id, c.code]));
  const groups = new Map<string, ProbeGroup>();
  for (const q of kit.questions.filter((x) => x.kind === 'Probe' && x.applicationId).sort((a, b) => a.ordinal - b.ordinal)) {
    const id = q.applicationId!;
    if (!groups.has(id)) groups.set(id, { applicationId: id, code: codes.get(id) ?? 'Candidate', probes: [] });
    groups.get(id)!.probes.push({ ...q, criterion: (q.criterionId && criteria.get(q.criterionId)) || 'Criterion not found' });
  }
  return [...groups.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export class InvalidKitEditError extends Error {}

export class StaleKitQuestionError extends Error {
  constructor() {
    super('This question was changed by someone else since the screen loaded. Refresh and edit again.');
    this.name = 'StaleKitQuestionError';
  }
}

export function validateKitEdit(edit: KitQuestionEdit): KitQuestionEdit {
  const r = edit.rubric;
  const clean = {
    text: edit.text.trim(),
    rubric: { belowBar: r.belowBar.trim(), partlyMeets: r.partlyMeets.trim(), meets: r.meets.trim(), exceeds: r.exceeds.trim() },
  };
  if (!clean.text) throw new InvalidKitEditError('The question cannot be empty.');
  if (clean.text.length > 400) throw new InvalidKitEditError('The question is limited to 400 characters.');
  if (Object.values(clean.rubric).some((level) => level.length > 1000)) {
    throw new InvalidKitEditError('Each rubric level is limited to 1000 characters.');
  }
  return clean;
}

export async function saveKitQuestion(data: KitDataSource, question: KitQuestionRow, edit: KitQuestionEdit): Promise<void> {
  const clean = validateKitEdit(edit);
  const now = await data.readKitQuestionVersion(question.id);
  if (question.rowVersion !== null && now !== null && now !== question.rowVersion) throw new StaleKitQuestionError();
  await data.updateKitQuestion(question.id, clean);
}

export class KitDecisionRefusedError extends Error {}

export async function decideKit(
  data: KitDataSource,
  input: { kitId: string; rowVersion: string | null; decision: KitDecision; comment: string; actorId: string | null },
): Promise<void> {
  const comment = input.comment.trim();
  if (input.decision === 'RequestChanges' && !comment) throw new KitDecisionRefusedError('Enter a comment to request changes.');
  if (!input.actorId) throw new KitDecisionRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.decideKit({
    interviewKitId: input.kitId,
    decision: input.decision,
    comment: comment || null,
    actorId: input.actorId,
    rowVersion: input.rowVersion,
  });
  if (out.result !== 'ok') throw new KitDecisionRefusedError(out.message || 'The decision was refused.');
}
