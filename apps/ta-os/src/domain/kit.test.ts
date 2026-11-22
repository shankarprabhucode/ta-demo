import { describe, expect, it, vi } from 'vitest';
import type { KitContent, KitDataSource, KitQuestionRow } from '../data/types';
import { addKitQuestion, decideKit, InvalidKitEditError, removeKitQuestion, KitDecisionRefusedError, probeGroups, questionGroups, saveKitQuestion, StaleKitQuestionError } from './kit';

const rubric = { belowBar: 'b', partlyMeets: 'p', meets: 'm', exceeds: 'e' };
const q = (over: Partial<KitQuestionRow>): KitQuestionRow => ({
  id: 'q',
  kind: 'Question',
  text: 'Question',
  criterionId: null,
  applicationId: null,
  gapReason: null,
  ordinal: 1,
  rubric,
  levelId: null,
  rowVersion: '1',
  ...over,
});

const kit: KitContent = {
  criteria: [
    { id: 'go', text: 'Go', mustHave: false, ordinal: 1 },
    { id: 'tf', text: 'Terraform', mustHave: true, ordinal: 3 },
    { id: 'k8s', text: 'Kubernetes', mustHave: true, ordinal: 2 },
  ],
  applications: [
    { id: 'c3', code: 'C-0003' },
    { id: 'c1', code: 'C-0001' },
  ],
  questions: [
    q({ id: 'q1', criterionId: 'go', ordinal: 1 }),
    q({ id: 'q2', criterionId: 'tf', ordinal: 2 }),
    q({ id: 'q3', criterionId: 'k8s', ordinal: 4 }),
    q({ id: 'q4', criterionId: 'k8s', ordinal: 3 }),
    q({ id: 'q5', criterionId: 'gone', ordinal: 5 }),
    q({ id: 'p1', kind: 'Probe', criterionId: 'tf', applicationId: 'c3', gapReason: 'Partly met: staging only', ordinal: 6 }),
    q({ id: 'p2', kind: 'Probe', criterionId: 'k8s', applicationId: 'c1', gapReason: 'Unclear', ordinal: 7 }),
  ],
};

describe('questionGroups', () => {
  it('groups questions by criterion, must-haves first, unknown criteria last', () => {
    const groups = questionGroups(kit);
    expect(groups.map((g) => [g.criterion, g.questions.map((x) => x.id)])).toEqual([
      ['Kubernetes', ['q4', 'q3']],
      ['Terraform', ['q2']],
      ['Go', ['q1']],
      ['Other questions', ['q5']],
    ]);
  });
});

describe('probeGroups', () => {
  it('groups probes by candidate code with the criterion and gap', () => {
    const groups = probeGroups(kit);
    expect(groups.map((g) => g.code)).toEqual(['C-0001', 'C-0003']);
    expect(groups[1].probes[0]).toMatchObject({ criterion: 'Terraform', gapReason: 'Partly met: staging only' });
  });
});

const source = (rowVersion: string | null, result = { result: 'ok', message: 'Done.' }) => ({
  listKits: async () => [],
  loadKit: async () => kit,
  readKitQuestionVersion: async () => rowVersion,
  updateKitQuestion: vi.fn<KitDataSource['updateKitQuestion']>(async () => {}),
  createKitQuestion: vi.fn<KitDataSource['createKitQuestion']>(async () => {}),
  deleteKitQuestion: vi.fn<KitDataSource['deleteKitQuestion']>(async () => {}),
  decideKit: vi.fn<KitDataSource['decideKit']>(async () => result),
});

describe('saveKitQuestion', () => {
  const edit = { text: ' Tell me about a cluster outage ', rubric: { ...rubric, meets: ' clear steps ' } };

  it('saves a trimmed edit', async () => {
    const s = source('1');
    await saveKitQuestion(s, q({ id: 'q1' }), edit);
    expect(s.updateKitQuestion).toHaveBeenCalledWith('q1', { text: 'Tell me about a cluster outage', rubric: { ...rubric, meets: 'clear steps' } });
  });

  it('refuses a stale row and an empty question', async () => {
    await expect(saveKitQuestion(source('2'), q({}), edit)).rejects.toBeInstanceOf(StaleKitQuestionError);
    await expect(saveKitQuestion(source('1'), q({}), { ...edit, text: '  ' })).rejects.toBeInstanceOf(InvalidKitEditError);
  });
});

describe('decideKit', () => {
  const base = { kitId: 'kit1', rowVersion: '4', comment: '', actorId: 'u1' };

  it('publishes through the flow', async () => {
    const s = source('1');
    await decideKit(s, { ...base, decision: 'Publish' });
    expect(s.decideKit).toHaveBeenCalledWith({ interviewKitId: 'kit1', decision: 'Publish', comment: null, actorId: 'u1', rowVersion: '4' });
  });

  it('needs a comment to request changes and reports refusals', async () => {
    await expect(decideKit(source('1'), { ...base, decision: 'RequestChanges' })).rejects.toBeInstanceOf(KitDecisionRefusedError);
    const refused = source('1', { result: 'refused', message: 'Interview kit v1 is no longer Proposed' });
    await expect(decideKit(refused, { ...base, decision: 'Publish' })).rejects.toThrow('no longer Proposed');
  });
});

describe('adding and deleting questions', () => {
  const edit = { text: ' Walk me through a Terraform module you designed ', rubric };

  it('adds a trimmed question on a criterion of the kit, after its last question', async () => {
    const s = source('1');
    await addKitQuestion(s, 'r1', { id: 'kit2', status: 'Proposed' }, kit, 'tf', edit);
    expect(s.createKitQuestion).toHaveBeenCalledWith('r1', 'kit2', 'tf', 8, { text: 'Walk me through a Terraform module you designed', rubric });
  });

  it('refuses once the kit is published, on a criterion not in the kit, and with no question text', async () => {
    const s = source('1');
    await expect(addKitQuestion(s, 'r1', { id: 'kit1', status: 'Published' }, kit, 'tf', edit)).rejects.toBeInstanceOf(InvalidKitEditError);
    await expect(addKitQuestion(s, 'r1', { id: 'kit2', status: 'Proposed' }, kit, 'gone', edit)).rejects.toBeInstanceOf(InvalidKitEditError);
    await expect(addKitQuestion(s, 'r1', { id: 'kit2', status: 'Draft' }, kit, 'tf', { ...edit, text: ' ' })).rejects.toBeInstanceOf(InvalidKitEditError);
    expect(s.createKitQuestion).not.toHaveBeenCalled();
  });

  it('deletes a question only before the kit is published', async () => {
    const s = source('1');
    await removeKitQuestion(s, { status: 'Proposed' }, q({ id: 'q2' }));
    expect(s.deleteKitQuestion).toHaveBeenCalledWith('q2');
    await expect(removeKitQuestion(s, { status: 'Published' }, q({ id: 'q3' }))).rejects.toBeInstanceOf(InvalidKitEditError);
    expect(s.deleteKitQuestion).toHaveBeenCalledTimes(1);
  });
});
