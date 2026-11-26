import { describe, expect, it } from 'vitest';
import type { InterviewLevel, InterviewRow, ScreeningQuestionRow } from '../data/types';
import { answerProblem, formProblems, missingStandard, parseChoices, screenWarning } from './screeningForm';

const q = (over: Partial<ScreeningQuestionRow>): ScreeningQuestionRow => ({ id: 'q', text: 'Q', answerType: 'Text', choices: null, required: true, ordinal: 1, ...over });
const level = (id: string, ordinal: number, roundType: InterviewLevel['roundType'] = 'Interview'): InterviewLevel => ({
  id, name: id, ordinal, lengthMinutes: null, focus: null, roundType,
});
const interview = (over: Partial<InterviewRow>): InterviewRow => ({
  id: 'v', requisitionId: 'r1', applicationId: 'a1', levelId: 'screen', interviewerId: 'u', scheduledAt: null, status: 'Scheduled', kitId: 'k',
  rating: null, recommendation: null, feedback: null, submittedAt: null, rowVersion: '1', ...over,
});

describe('recruiter screening form', () => {
  it('checks each answer as the kernel does', () => {
    expect(answerProblem(q({}), '  ')).toMatch(/Answer/);
    expect(answerProblem(q({ required: false }), '')).toBeNull();
    expect(answerProblem(q({ answerType: 'Number' }), '12.5')).toBeNull();
    expect(answerProblem(q({ answerType: 'Number' }), '-5')).toMatch(/number/);
    expect(answerProblem(q({ answerType: 'Yes or no' }), 'NO')).toBeNull();
    expect(answerProblem(q({ answerType: 'Yes or no' }), 'Maybe')).toMatch(/Yes or No/);
    expect(answerProblem(q({ answerType: 'Date' }), '2027-01-15')).toBeNull();
    expect(answerProblem(q({ answerType: 'Date' }), '2027-02-30')).toMatch(/date/);
    expect(answerProblem(q({ answerType: 'Choice', choices: 'Office; Hybrid' }), 'hybrid')).toBeNull();
    expect(answerProblem(q({ answerType: 'Choice', choices: 'Office; Hybrid' }), 'Moon')).toMatch(/Office, Hybrid/);
  });

  it('lists the problems of a form by question', () => {
    expect(formProblems([q({ id: 'a' }), q({ id: 'b', required: false })], { b: '' })).toEqual({ a: 'Answer this question.' });
  });

  it('splits choices on semicolons and lines, without repeats', () => {
    expect(parseChoices('Office;\nhybrid ; Hybrid;;')).toEqual(['Office', 'hybrid']);
  });

  it('copies only the standard questions a round does not have', () => {
    const standard = [q({ id: 's1', text: 'Notice period', ordinal: 2 }), q({ id: 's2', text: 'Location', ordinal: 1 })];
    expect(missingStandard(standard, [q({ text: 'notice period ' })]).map((x) => x.text)).toEqual(['Location']);
  });

  it('warns, without blocking, when a later round comes before the screen is submitted', () => {
    const levels = [level('screen', 1, 'Recruiter screen'), level('l1', 2)];
    expect(screenWarning(levels, [], 'a1', 'l1')).toMatch(/not submitted yet/);
    expect(screenWarning(levels, [interview({ status: 'Feedback submitted' })], 'a1', 'l1')).toBeNull();
    expect(screenWarning(levels, [], 'a1', 'screen')).toBeNull();
    expect(screenWarning([level('l1', 1)], [], 'a1', 'l1')).toBeNull();
  });
});
