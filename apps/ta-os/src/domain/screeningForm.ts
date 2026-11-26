import type { InterviewDataSource, InterviewLevel, InterviewRow, ScreeningAnswerRow, ScreeningQuestionInput, ScreeningQuestionRow } from '../data/types';

/**
 * The recruiter screening form (ADR 0014). The recruiter asks the round's questions on the call and records each
 * answer: facts, never scores, so nothing here sorts, ranks or compares candidates by an answer. ta_Transition
 * (ScreeningForm.CheckAnswers in the kernel) decides whether a screen can be submitted; these checks only say why early.
 */

export const MAX_ANSWER_LENGTH = 2000;

/** The TA team's starting list, offered on the Screening questions page while it is empty. */
export const SUGGESTED_SCREENING_QUESTIONS: ScreeningQuestionInput[] = [
  { text: 'Notice period, in days', answerType: 'Number', choices: null, required: false },
  { text: 'Current location (city)', answerType: 'Text', choices: null, required: false },
  { text: 'Willing to relocate to the role location?', answerType: 'Yes or no', choices: null, required: true },
  // Pay is typed as the candidate states it, with its currency: roles are in more than one country.
  { text: 'Current pay a year, with the currency (e.g. CAD 95,000)', answerType: 'Text', choices: null, required: false },
  { text: 'Expected pay a year, with the currency (e.g. CAD 105,000)', answerType: 'Text', choices: null, required: false },
  { text: 'Earliest start date', answerType: 'Date', choices: null, required: false },
  { text: 'Has the right to work in the role location?', answerType: 'Yes or no', choices: null, required: true },
  { text: 'Reason for looking for a change', answerType: 'Text', choices: null, required: false },
  { text: 'Way of working that suits them', answerType: 'Choice', choices: 'Office; Hybrid; Remote; Shifts', required: false },
];

export const isScreen = (level: Pick<InterviewLevel, 'roundType'> | undefined | null) => level?.roundType === 'Recruiter screen';

/** A question's choices, one per ";" or line; blanks and repeats (ignoring case) dropped. As the kernel splits them. */
export function parseChoices(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  return (text ?? '')
    .split(/[;\r\n]/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
}

/** What is wrong with one answer, or null. Mirrors ScreeningForm.Problems in the kernel. */
export function answerProblem(q: ScreeningQuestionInput, raw: string | null | undefined): string | null {
  const answer = (raw ?? '').trim();
  if (!answer) return q.required ? 'Answer this question.' : null;
  if (answer.length > MAX_ANSWER_LENGTH) return `Keep the answer under ${MAX_ANSWER_LENGTH} characters.`;
  switch (q.answerType) {
    case 'Number':
      return /^\d+(\.\d+)?$|^\.\d+$/.test(answer) ? null : 'Give a number, such as 60 or 12.5.';
    case 'Yes or no':
      return /^(yes|no)$/i.test(answer) ? null : 'Answer Yes or No.';
    case 'Date': {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(answer);
      const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
      return d && d.getUTCMonth() === Number(m![2]) - 1 && d.getUTCDate() === Number(m![3]) ? null : 'Give a date as YYYY-MM-DD.';
    }
    case 'Choice': {
      const choices = parseChoices(q.choices);
      return choices.length === 0 || choices.some((c) => c.toLowerCase() === answer.toLowerCase()) ? null : `Pick one of ${choices.join(', ')}.`;
    }
    default:
      return null;
  }
}

/** The problems with a whole form, by question id; empty when it can be submitted. */
export function formProblems(questions: ScreeningQuestionRow[], answers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of questions) {
    const p = answerProblem(q, answers[q.id]);
    if (p) out[q.id] = p;
  }
  return out;
}

/** The questions of one round, in order. */
export function roundQuestions(questions: ScreeningQuestionRow[], levelId: string): ScreeningQuestionRow[] {
  return questions.filter((q) => q.levelId === levelId).sort((a, b) => a.ordinal - b.ordinal);
}

/** The standard questions a round does not have yet (same text, ignoring case), to copy onto it. */
export function missingStandard(standard: ScreeningQuestionRow[], round: ScreeningQuestionRow[]): ScreeningQuestionInput[] {
  const have = new Set(round.map((q) => q.text.trim().toLowerCase()));
  return [...standard]
    .sort((a, b) => a.ordinal - b.ordinal)
    .filter((q) => !have.has(q.text.trim().toLowerCase()))
    .map(({ text, answerType, choices, required }) => ({ text, answerType, choices, required }));
}

/** The answers of one interview, by question id. */
export function answersOf(answers: ScreeningAnswerRow[], interviewId: string): Record<string, string> {
  return Object.fromEntries(answers.filter((a) => a.interviewId === interviewId).map((a) => [a.questionId, a.answer]));
}

/**
 * A word of warning when a later round is scheduled before the candidate's recruiter screen is submitted. A warning
 * only: the screen does not block L1 (ADR 0014).
 */
export function screenWarning(levels: InterviewLevel[], interviews: InterviewRow[], applicationId: string, levelId: string): string | null {
  const level = levels.find((l) => l.id === levelId);
  if (!level || isScreen(level)) return null;
  const screens = levels.filter((l) => isScreen(l) && l.ordinal < level.ordinal);
  if (screens.length === 0) return null;
  const done = interviews.some((v) => v.applicationId === applicationId && screens.some((s) => s.id === v.levelId) && v.status === 'Feedback submitted');
  return done ? null : `The recruiter screen for this candidate is not submitted yet. You can still schedule ${level.name}.`;
}

/** How an answer reads on a card: dates as written, Yes/No capitalised. */
export function showAnswer(type: ScreeningQuestionInput['answerType'], answer: string): string {
  if (type === 'Yes or no') return /^yes$/i.test(answer.trim()) ? 'Yes' : /^no$/i.test(answer.trim()) ? 'No' : answer;
  return answer;
}

/** How a question's answer is described under it: "Yes or no · required". */
export function answerHint(q: ScreeningQuestionInput): string {
  const type = q.answerType === 'Choice' && parseChoices(q.choices).length ? `One of ${parseChoices(q.choices).join(', ')}` : q.answerType;
  return [type, q.required ? 'required' : 'optional'].join(' · ');
}

/** The round that holds a requisition's screening questions. */
export const SCREEN_ROUND = { name: 'Recruiter screen', lengthMinutes: 30, focus: 'Notice period, pay, location and interest in the role', roundType: 'Recruiter screen' as const };

/** The requisition's Recruiter screen round, added as its first round when it has none yet. Returns its id. */
export async function ensureScreenLevel(data: Pick<InterviewDataSource, 'listLevels' | 'addLevel' | 'reorderLevels'>, requisitionId: string): Promise<string> {
  const before = [...(await data.listLevels(requisitionId))].sort((a, b) => a.ordinal - b.ordinal);
  const have = before.find(isScreen);
  if (have) return have.id;
  await data.addLevel(requisitionId, SCREEN_ROUND);
  const added = (await data.listLevels(requisitionId)).find((l) => isScreen(l) && !before.some((b) => b.id === l.id));
  if (!added) throw new Error('The Recruiter screen round could not be added.');
  await data.reorderLevels([added.id, ...before.map((l) => l.id)]);
  return added.id;
}

/** The answers recorded on an application at the Recruiter screen step (no interview, ADR 0016), by question id. */
export function applicationAnswers(answers: ScreeningAnswerRow[], applicationId: string): Record<string, string> {
  return Object.fromEntries(answers.filter((a) => a.applicationId === applicationId && a.interviewId === null).map((a) => [a.questionId, a.answer]));
}

/** A question's key across the standard list and the round's copy of it: its text, ignoring case. */
export const questionKey = (q: Pick<ScreeningQuestionInput, 'text'>) => q.text.trim().toLowerCase();
