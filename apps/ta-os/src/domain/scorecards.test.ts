import { describe, expect, it, vi } from 'vitest';
import type { KitQuestionRow, ScorecardContent, ScorecardDataSource, ScorecardDetail, ScorecardEntry, ScorecardRow } from '../data/types';
import {
  mergeAfterSave,
  AssignRefusedError,
  canRemove,
  checkAssign,
  initialEntries,
  saveScorecard,
  ScorecardRefusedError,
  scorecardSections,
  submitProblems,
} from './scorecards';

const rubric = { belowBar: 'b', partlyMeets: 'p', meets: 'm', exceeds: 'e' };
const question = (over: Partial<KitQuestionRow>): KitQuestionRow => ({
  id: 'q',
  kind: 'Question',
  text: 'Q',
  criterionId: null,
  applicationId: null,
  gapReason: null,
  ordinal: 1,
  rubric,
  levelId: null,
  rowVersion: '1',
  ...over,
});

const content: ScorecardContent = {
  criteria: [
    { id: 'go', text: 'Go', mustHave: false, ordinal: 1 },
    { id: 'k8s', text: 'Kubernetes', mustHave: true, ordinal: 2 },
  ],
  questions: [
    question({ id: 'q1', criterionId: 'k8s' }),
    question({ id: 'p1', kind: 'Probe', criterionId: 'k8s', applicationId: 'c1' }),
    question({ id: 'p2', kind: 'Probe', criterionId: 'k8s', applicationId: 'c2' }),
    question({ id: 'q2', criterionId: 'go' }),
  ],
  entries: [{ criterionId: 'go', itemId: 'i1', rating: '3 Meets', evidenceHeard: 'Wrote Go services' }],
};

const card: ScorecardDetail = {
  id: 's1',
  applicationId: 'c1',
  candidateCode: 'C-0001',
  kitId: 'kit1',
  kitVersion: 1,
  criteriaVersionId: 'cv1',
  interviewerId: 'p1',
  submitted: false,
  dueAt: null,
  submittedAt: null,
  overallNotes: null,
  rowVersion: '5',
};

describe('scorecardSections', () => {
  it('puts must-haves first with the questions and only this candidate’s probes', () => {
    const sections = scorecardSections(content, 'c1');
    expect(sections.map((s) => [s.criterion, s.questions.map((q) => q.id), s.probes.map((q) => q.id)])).toEqual([
      ['Kubernetes', ['q1'], ['p1']],
      ['Go', ['q2'], []],
    ]);
  });
});

describe('entries and submit checks', () => {
  const sections = scorecardSections(content, 'c1');

  it('starts unrated except what was saved', () => {
    const entries = initialEntries(sections, content.entries);
    expect(entries).toEqual([
      { criterionId: 'k8s', itemId: null, rating: null, evidenceHeard: '' },
      { criterionId: 'go', itemId: 'i1', rating: '3 Meets', evidenceHeard: 'Wrote Go services' },
    ]);
  });

  it('needs every must-have rated and evidence for every rating', () => {
    const entries = initialEntries(sections, content.entries);
    expect(submitProblems(sections, entries)).toEqual(['Rate the must-have "Kubernetes".']);
    entries[0].rating = '2 Partly meets';
    expect(submitProblems(sections, entries)).toEqual(['Add the evidence you heard for "Kubernetes".']);
    entries[0].evidenceHeard = 'Only staging clusters';
    expect(submitProblems(sections, entries)).toEqual([]);
  });
});

describe('saveScorecard', () => {
  const source = (state = { rowVersion: '5', submitted: false }) =>
    ({
      readScorecardState: async () => state,
      saveScorecard: vi.fn<ScorecardDataSource['saveScorecard']>(async () => {}),
    }) as unknown as ScorecardDataSource & { saveScorecard: ReturnType<typeof vi.fn> };
  const sections = scorecardSections(content, 'c1');

  it('saves a draft with only the entries that have something', async () => {
    const data = source();
    const entries = initialEntries(sections, content.entries);
    await saveScorecard(data, { requisitionId: 'r1', card, sections, entries, overallNotes: ' ok ', submit: false });
    expect(data.saveScorecard).toHaveBeenCalledWith(
      'r1',
      card,
      [{ criterionId: 'go', itemId: 'i1', rating: '3 Meets', evidenceHeard: 'Wrote Go services' }],
      [
        { id: 'k8s', text: 'Kubernetes' },
        { id: 'go', text: 'Go' },
      ],
      'ok',
      false,
    );
  });

  it('refuses to submit with problems, and a changed or submitted scorecard', async () => {
    const entries = initialEntries(sections, content.entries);
    await expect(saveScorecard(source(), { requisitionId: 'r1', card, sections, entries, overallNotes: '', submit: true })).rejects.toThrow(
      'Rate the must-have',
    );
    await expect(
      saveScorecard(source({ rowVersion: '6', submitted: false }), { requisitionId: 'r1', card, sections, entries, overallNotes: '', submit: false }),
    ).rejects.toBeInstanceOf(ScorecardRefusedError);
    await expect(
      saveScorecard(source(), { requisitionId: 'r1', card: { ...card, submitted: true }, sections, entries, overallNotes: '', submit: false }),
    ).rejects.toThrow('submitted');
  });
});

describe('assigning interviewers', () => {
  const existing: ScorecardRow[] = [
    { id: 's1', applicationId: 'c1', kitId: 'kit1', interviewerId: 'p1', submitted: true, dueAt: null, submittedAt: null, overallNotes: null },
    { id: 's2', applicationId: 'c1', kitId: 'kit1', interviewerId: 'p2', submitted: false, dueAt: null, submittedAt: null, overallNotes: null },
  ];

  it('refuses a second scorecard for the same interviewer, candidate and kit', () => {
    expect(() => checkAssign(existing, 'c1', 'kit1', 'p1')).toThrow(AssignRefusedError);
    expect(() => checkAssign(existing, 'c1', 'kit1', 'p3')).not.toThrow();
    expect(() => checkAssign(existing, 'c1', null, 'p3')).toThrow('Publish the interview kit');
  });

  it('removes only pending scorecards', () => {
    expect(canRemove(existing[0])).toBe(false);
    expect(canRemove(existing[1])).toBe(true);
  });
});

describe('mergeAfterSave', () => {
  const e = (criterionId: string, itemId: string | null, rating: ScorecardEntry['rating'], evidenceHeard: string): ScorecardEntry => ({
    criterionId,
    itemId,
    rating,
    evidenceHeard,
  });

  it('takes the server rows, with their new item ids, when nothing changed during the save', () => {
    const sent = [e('k1', null, '3 Meets', 'Ran clusters')];
    expect(mergeAfterSave([e('k1', 'i1', '3 Meets', 'Ran clusters')], sent, sent)).toEqual([e('k1', 'i1', '3 Meets', 'Ran clusters')]);
  });

  it('keeps what the person typed while the save ran, with the server id', () => {
    const sent = [e('k1', null, '3 Meets', 'Ran'), e('k2', null, null, '')];
    const local = [e('k1', null, '3 Meets', 'Ran clusters in prod'), e('k2', null, '2 Partly meets', '')];
    const server = [e('k1', 'i1', '3 Meets', 'Ran'), e('k2', null, null, '')];
    expect(mergeAfterSave(server, local, sent)).toEqual([e('k1', 'i1', '3 Meets', 'Ran clusters in prod'), e('k2', null, '2 Partly meets', '')]);
  });

  it('takes the server rows on a reload that follows no save', () => {
    expect(mergeAfterSave([e('k1', 'i1', '4 Exceeds', 'x')], [e('k1', null, null, '')], null)).toEqual([e('k1', 'i1', '4 Exceeds', 'x')]);
  });
});
