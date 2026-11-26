import type { InterviewDataSource, InterviewLevel, InterviewRow, MyInterviewRow, NewInterview, Recommendation } from '../data/types';

/**
 * Interview levels and assigned interviews (ADR 0011). The recruiter plans the levels and assigns each interview to
 * one interviewer with a date; the interviewer recommends Move ahead, Hold or Reject with written feedback (ADR 0015).
 * Recommendations are shown side by side, never counted, totalled or ranked (rule 4); the hiring manager decides. ta_Transition owns the status; these checks only say why early.
 */

export class InterviewRefusedError extends Error {}

/** One level of one candidate's plan: the interviews at it, cancelled ones last. */
export interface PlanLevel {
  level: InterviewLevel;
  interviews: InterviewRow[];
}

export function candidatePlan(levels: InterviewLevel[], interviews: InterviewRow[], applicationId: string): PlanLevel[] {
  const rank = (v: InterviewRow) => (v.status === 'Cancelled' ? 1 : 0);
  return [...levels]
    .sort((a, b) => a.ordinal - b.ordinal)
    .map((level) => ({
      level,
      interviews: interviews
        .filter((v) => v.applicationId === applicationId && v.levelId === level.id)
        .sort((a, b) => rank(a) - rank(b) || (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')),
    }));
}

/** Why an interview cannot be scheduled yet, in the recruiter's words; null when it can. */
export function scheduleBlocker(input: { queue: string | null; levels: number }): string | null {
  if (input.queue !== 'Interview') return `Move the candidate to Interview first; they are in ${input.queue ?? 'Unscreened'}.`;
  if (input.levels === 0) return 'Plan the interview rounds on the Interviews tab first.';
  return null;
}

/** Schedules one interview after the checks a person can fix on the form. */
export async function scheduleInterview(data: InterviewDataSource, input: Omit<NewInterview, 'scheduledAt' | 'interviewerId'> & { interviewerId: string | null; date: string; time: string }) {
  if (!input.interviewerId) throw new InterviewRefusedError('Choose the interviewer.');
  if (!input.date) throw new InterviewRefusedError('Choose the date of the interview.');
  const scheduledAt = new Date(`${input.date}T${input.time || '09:00'}:00`);
  if (Number.isNaN(scheduledAt.getTime())) throw new InterviewRefusedError('The date or time is not valid.');
  await data.scheduleInterview({ ...input, interviewerId: input.interviewerId, scheduledAt: scheduledAt.toISOString() });
}

/** Submits the interviewer's own recommendation and feedback; both are required, and the kernel checks again. */
export async function submitFeedback(data: InterviewDataSource, interview: InterviewRow, recommendation: Recommendation | null, feedback: string, actorId: string | null) {
  if (!actorId || actorId !== interview.interviewerId) throw new InterviewRefusedError('Only the interviewer gives the feedback for this interview.');
  if (interview.status !== 'Scheduled') throw new InterviewRefusedError(`This interview is ${interview.status?.toLowerCase() ?? 'not scheduled'}.`);
  if (!recommendation) throw new InterviewRefusedError('Choose a recommendation before submitting the feedback: Move ahead, Hold or Reject.');
  if (!feedback.trim()) throw new InterviewRefusedError('Write the feedback before submitting: what you heard that supports your recommendation.');
  await data.submitFeedback(interview.id, { recommendation, feedback: feedback.trim() }, actorId);
}

/** Mirrors Transitions.AllFeedbackIn: every interview not cancelled has its feedback, with at least one. */
export function allFeedbackIn(interviews: InterviewRow[]): boolean {
  const live = interviews.filter((v) => v.status !== 'Cancelled');
  return live.length > 0 && live.every((v) => v.status === 'Feedback submitted');
}

/** Feedback the interviewer owes: scheduled interviews whose time has come, oldest first. */
export function feedbackDue(mine: MyInterviewRow[], now: Date): MyInterviewRow[] {
  return mine
    .filter((v) => v.status === 'Scheduled' && v.scheduledAt && new Date(v.scheduledAt) <= now)
    .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
}

/** The person's scheduled interviews on one day (local time). */
export function interviewsOn(mine: MyInterviewRow[], day: Date): MyInterviewRow[] {
  const same = (iso: string) => new Date(iso).toDateString() === day.toDateString();
  return mine.filter((v) => v.status !== 'Cancelled' && v.scheduledAt && same(v.scheduledAt)).sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!));
}

/** The levels in a new order after moving one up (-1) or down (+1). */
export function moveLevel(levels: InterviewLevel[], id: string, step: -1 | 1): string[] {
  const ids = [...levels].sort((a, b) => a.ordinal - b.ordinal).map((l) => l.id);
  const i = ids.indexOf(id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  return ids;
}
