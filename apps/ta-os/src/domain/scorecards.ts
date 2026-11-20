import type { KitQuestionRow, ScorecardContent, ScorecardDataSource, ScorecardDetail, ScorecardEntry, ScorecardRow } from '../data/types';

export interface ScorecardSection {
  criterionId: string;
  criterion: string;
  mustHave: boolean;
  questions: KitQuestionRow[];
  /** This candidate's probes for the criterion. */
  probes: KitQuestionRow[];
}

/** One section per criterion of the kit, must-haves first, with the kit's questions and this candidate's probes. */
export function scorecardSections(content: ScorecardContent, applicationId: string): ScorecardSection[] {
  return [...content.criteria]
    .sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || a.ordinal - b.ordinal)
    .map((c) => {
      const forCriterion = content.questions.filter((q) => q.criterionId === c.id).sort((a, b) => a.ordinal - b.ordinal);
      return {
        criterionId: c.id,
        criterion: c.text,
        mustHave: c.mustHave,
        questions: forCriterion.filter((q) => q.kind === 'Question'),
        probes: forCriterion.filter((q) => q.kind === 'Probe' && q.applicationId === applicationId),
      };
    });
}

/** The saved entries, plus an empty one for every criterion not rated yet. Nothing is preselected. */
export function initialEntries(sections: ScorecardSection[], saved: ScorecardEntry[]): ScorecardEntry[] {
  return sections.map(
    (s) => saved.find((e) => e.criterionId === s.criterionId) ?? { criterionId: s.criterionId, itemId: null, rating: null, evidenceHeard: '' },
  );
}

/**
 * The entries after a reload that follows a save. Rows come from the server (they carry the item ids a later save
 * updates), except an entry the person changed while the save ran: that keeps what they typed, with the server's id.
 * `sent` is what the save wrote; null when the reload follows no save of this scorecard.
 */
export function mergeAfterSave(server: ScorecardEntry[], local: ScorecardEntry[], sent: ScorecardEntry[] | null): ScorecardEntry[] {
  if (!sent) return server;
  return server.map((s) => {
    const mine = local.find((e) => e.criterionId === s.criterionId);
    const wrote = sent.find((e) => e.criterionId === s.criterionId);
    if (!mine) return s;
    const changed = !wrote || mine.rating !== wrote.rating || mine.evidenceHeard !== wrote.evidenceHeard;
    return changed ? { ...mine, itemId: s.itemId ?? mine.itemId } : s;
  });
}

/** What stops a submit: an unrated must-have, or a rating without the evidence heard. Empty means it may be submitted. */
export function submitProblems(sections: ScorecardSection[], entries: ScorecardEntry[]): string[] {
  const problems: string[] = [];
  for (const s of sections) {
    const e = entries.find((x) => x.criterionId === s.criterionId);
    if (s.mustHave && !e?.rating) problems.push(`Rate the must-have "${s.criterion}".`);
    if (e?.rating && !e.evidenceHeard.trim()) problems.push(`Add the evidence you heard for "${s.criterion}".`);
  }
  return problems;
}

export class ScorecardRefusedError extends Error {}

/** Saves a draft or submits. Refuses a submitted or changed scorecard, and a submit with problems. */
export async function saveScorecard(
  data: ScorecardDataSource,
  input: {
    requisitionId: string;
    card: ScorecardDetail;
    sections: ScorecardSection[];
    entries: ScorecardEntry[];
    overallNotes: string;
    submit: boolean;
  },
): Promise<void> {
  const { card } = input;
  if (card.submitted) throw new ScorecardRefusedError('This scorecard is submitted and cannot be changed.');
  if (input.submit) {
    const problems = submitProblems(input.sections, input.entries);
    if (problems.length > 0) throw new ScorecardRefusedError(problems.join(' '));
  }
  const now = await data.readScorecardState(card.id);
  if (now.submitted || (card.rowVersion !== null && now.rowVersion !== null && now.rowVersion !== card.rowVersion)) {
    throw new ScorecardRefusedError('This scorecard changed since you opened it, perhaps submitted from another tab. Refresh and check it.');
  }
  const entries = input.entries
    .filter((e) => e.itemId !== null || e.rating !== null || e.evidenceHeard.trim() !== '')
    .map((e) => ({ ...e, evidenceHeard: e.evidenceHeard.trim() }));
  const criteria = input.sections.map((s) => ({ id: s.criterionId, text: s.criterion }));
  await data.saveScorecard(input.requisitionId, card, entries, criteria, input.overallNotes.trim(), input.submit);
}

export class AssignRefusedError extends Error {}

/** One scorecard per interviewer, candidate and kit. */
export function checkAssign(existing: ScorecardRow[], applicationId: string, kitId: string | null, interviewerId: string | null): void {
  if (!kitId) throw new AssignRefusedError('Publish the interview kit before assigning interviewers.');
  if (!interviewerId) throw new AssignRefusedError('Choose an interviewer.');
  if (existing.some((s) => s.applicationId === applicationId && s.kitId === kitId && s.interviewerId === interviewerId)) {
    throw new AssignRefusedError('This interviewer already has a scorecard for this candidate.');
  }
}

/**
 * A pending scorecard may be removed; the data source also refuses one that already has saved ratings (the screen
 * never reads a pending scorecard's ratings, so it cannot check that itself).
 */
export function canRemove(card: Pick<ScorecardRow, 'submitted'>): boolean {
  return !card.submitted;
}
