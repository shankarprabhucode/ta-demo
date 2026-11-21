import type { HomeData, Queue, QueueAction } from '../data/types';
import { offeredActions } from './board';
import type { ApplicationLine } from './candidates';
import { formatDay, plural } from './format';
import { whenDue } from './tasks';

/** One interviewer on a candidate: their scorecard on the kit, never its ratings. */
export interface InterviewerCell {
  scorecardId: string;
  name: string;
  state: 'submitted' | 'overdue' | 'sent';
  /** "Submitted", "Overdue · 2 days", "Kit sent · due Nov 27", "Kit sent". */
  text: string;
}

/** The one thing most worth doing for a candidate now, if anything. */
export type NextStep = 'run matching' | 'move' | 'assign recruiter' | 'add interviewer' | 'record outcome' | null;

export interface CandidateRow {
  line: ApplicationLine;
  /** Not matched yet, or matched into an AI queue (no counts of criteria met: evidence, not scores). */
  screening: { matched: false } | { matched: true; queue: Queue };
  moves: QueueAction[];
  recruiter: { id: string; name: string } | null;
  interviewers: InterviewerCell[];
  /** Why Add interviewer is not offered, or null when it is. */
  addInterviewer: string | null;
  outcome: 'recorded' | 'ready' | 'waiting';
  next: NextStep;
}

const AI_QUEUES: readonly Queue[] = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];

/** The recruiters a candidate can be given: the requisition's primary recruiter, then recruiters on its hiring team. */
export function requisitionRecruiters(home: HomeData): { id: string; name: string }[] {
  const ids = [home.requisition.recruiterId, ...(home.team ?? []).filter((m) => m.role === 'Recruiter').map((m) => m.userId)];
  return [...new Set(ids.filter((id): id is string => !!id))].map((id) => ({ id, name: home.users[id] ?? 'Unknown user' }));
}

/**
 * Each candidate's row on the requisition's Candidates grid: where they stand at every step and the one next step.
 * `kitPublished` is whether a published kit exists to send; `now` dates the scorecards.
 */
export function candidateRows(home: HomeData, lines: ApplicationLine[], kitPublished: boolean, now: Date): CandidateRow[] {
  const name = (id: string | null) => (id ? (home.users[id] ?? 'Unknown user') : 'Unassigned');
  return lines.map((line) => {
    const queue = line.queue ?? 'Unscreened';
    const matched = queue !== 'Unscreened';
    const interviewers: InterviewerCell[] = line.cards.map((c) => {
      if (c.submitted) return { scorecardId: c.id, name: name(c.interviewerId), state: 'submitted', text: 'Submitted' };
      const due = whenDue(c.dueAt, now);
      return due.when === 'overdue'
        ? { scorecardId: c.id, name: name(c.interviewerId), state: 'overdue', text: due.dueText }
        : { scorecardId: c.id, name: name(c.interviewerId), state: 'sent', text: c.dueAt ? `Kit sent · due ${formatDay(c.dueAt)}` : 'Kit sent' };
    });
    const addInterviewer = line.outcome
      ? 'The outcome is recorded.'
      : queue !== 'Interview'
        ? 'Move to Interview first.'
        : !kitPublished
          ? 'Publish the interview kit first.'
          : null;
    const allIn = interviewers.length > 0 && interviewers.every((i) => i.state === 'submitted');
    const outcome = line.outcome ? 'recorded' : allIn ? 'ready' : 'waiting';
    const next: NextStep = line.outcome
      ? null
      : !matched
        ? 'run matching'
        : AI_QUEUES.includes(queue)
          ? 'move'
          : !line.recruiterId
            ? 'assign recruiter'
            : queue === 'Interview' && interviewers.length === 0 && !addInterviewer
              ? 'add interviewer'
              : outcome === 'ready'
                ? 'record outcome'
                : null;
    return {
      line,
      screening: matched ? { matched: true, queue } : { matched: false },
      moves: line.outcome ? [] : offeredActions(line.queue),
      recruiter: line.recruiterId ? { id: line.recruiterId, name: name(line.recruiterId) } : null,
      interviewers,
      addInterviewer,
      outcome,
      next,
    };
  });
}

/** "2 of 3 submitted" under the interviewers, or null when there are none. */
export function interviewSummary(row: CandidateRow): string | null {
  const n = row.interviewers.length;
  if (n === 0) return null;
  const done = row.interviewers.filter((i) => i.state === 'submitted').length;
  return done === n ? `${plural(n, 'scorecard')} in` : `${done} of ${n} submitted`;
}
