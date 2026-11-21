import { describe, expect, it, vi, type Mock } from 'vitest';
import type { CriteriaDataSource, CriterionDetail } from '../data/types';
import {
  addCriterion,
  canDecide,
  canEdit,
  decide,
  DecisionRefusedError,
  defaultLeaveOut,
  InvalidEditError,
  ordered,
  saveCriterion,
  StaleCriterionError,
} from './criteria';

const criterion = (over: Partial<CriterionDetail>): CriterionDetail => ({
  id: 'k',
  ordinal: 1,
  text: 'Criterion',
  mustHave: true,
  definition: null,
  evidenceRule: null,
  sourceQuote: null,
  flag: 'None',
  flagReason: null,
  includedInLock: true,
  rowVersion: '1',
  ...over,
});

describe('status rules', () => {
  it('allows edits before the lock and a decision only while Proposed', () => {
    expect(['Draft', 'Proposed'].map(canEdit)).toEqual([true, true]);
    expect(['Locked', 'Superseded', null].map(canEdit)).toEqual([false, false, false]);
    expect(canDecide('Proposed')).toBe(true);
    expect(canDecide('Draft')).toBe(false);
  });
});

describe('defaultLeaveOut', () => {
  it('leaves out flagged criteria and those already out, like the Teams card', () => {
    const set = defaultLeaveOut([
      criterion({ id: 'a' }),
      criterion({ id: 'b', flag: 'Vague' }),
      criterion({ id: 'c', includedInLock: false }),
    ]);
    expect([...set].sort()).toEqual(['b', 'c']);
  });
});

describe('ordered', () => {
  it('puts must-haves first, then by ordinal', () => {
    const out = ordered([
      criterion({ id: 'n1', mustHave: false, ordinal: 1 }),
      criterion({ id: 'm2', ordinal: 3 }),
      criterion({ id: 'm1', ordinal: 2 }),
    ]);
    expect(out.map((c) => c.id)).toEqual(['m1', 'm2', 'n1']);
  });
});

function source(rowVersion: string | null, result = { result: 'ok', message: 'Done.' }) {
  return {
    listCriteriaVersions: async () => [],
    loadCriteria: async () => [],
    loadJdText: async () => null,
    readCriterionVersion: async () => rowVersion,
    updateCriterion: vi.fn<CriteriaDataSource['updateCriterion']>(async () => {}),
    addCriterion: vi.fn<CriteriaDataSource['addCriterion']>(async () => {}),
    decideCriteria: vi.fn<CriteriaDataSource['decideCriteria']>(async () => result),
  } satisfies CriteriaDataSource & { updateCriterion: Mock; decideCriteria: Mock; addCriterion: Mock };
}

describe('saveCriterion', () => {
  const edit = { text: '  Runs Kubernetes  ', mustHave: true, definition: ' d ', evidenceRule: '' };

  it('saves a trimmed edit when nothing changed', async () => {
    const data = source('1');
    await saveCriterion(data, criterion({ id: 'k1' }), edit);
    expect(data.updateCriterion).toHaveBeenCalledWith('k1', { text: 'Runs Kubernetes', mustHave: true, definition: 'd', evidenceRule: '' });
  });

  it('refuses when the row changed since the screen read it', async () => {
    const data = source('2');
    await expect(saveCriterion(data, criterion({}), edit)).rejects.toBeInstanceOf(StaleCriterionError);
    expect(data.updateCriterion).not.toHaveBeenCalled();
  });

  it('refuses empty text', async () => {
    await expect(saveCriterion(source('1'), criterion({}), { ...edit, text: ' ' })).rejects.toBeInstanceOf(InvalidEditError);
  });
});

describe('decide', () => {
  const base = { criteriaVersionId: 'cv', rowVersion: '7', leaveOut: new Set(['b']), comment: '', actorId: 'u1' };

  it('locks with the leave-out ids and the person', async () => {
    const data = source('1');
    await decide(data, { ...base, decision: 'LockCriteria' });
    expect(data.decideCriteria).toHaveBeenCalledWith({
      criteriaVersionId: 'cv',
      decision: 'LockCriteria',
      leaveOutIds: ['b'],
      comment: null,
      actorId: 'u1',
      rowVersion: '7',
    });
  });

  it('needs a comment to request changes and sends no leave-out ids', async () => {
    const data = source('1');
    await expect(decide(data, { ...base, decision: 'RequestChanges' })).rejects.toBeInstanceOf(DecisionRefusedError);
    await decide(data, { ...base, decision: 'RequestChanges', comment: 'Split criterion 2' });
    expect(data.decideCriteria).toHaveBeenLastCalledWith(expect.objectContaining({ leaveOutIds: [], comment: 'Split criterion 2' }));
  });

  it('turns a refusal from the flow into an error with its message', async () => {
    const data = source('1', { result: 'refused', message: 'Criteria v2 is no longer Proposed' });
    await expect(decide(data, { ...base, decision: 'LockCriteria' })).rejects.toThrow('no longer Proposed');
  });

  it('refuses without a known person', async () => {
    await expect(decide(source('1'), { ...base, decision: 'LockCriteria', actorId: null })).rejects.toBeInstanceOf(DecisionRefusedError);
  });
});

describe('addCriterion', () => {
  const edit = { text: '  Has run on-call  ', mustHave: false, definition: '', evidenceRule: '' };

  it('adds a trimmed criterion after the last one while the draft is open', async () => {
    const data = source('1');
    const ordinal = await addCriterion(data, 'r1', { id: 'cv1', status: 'Proposed' }, [criterion({ ordinal: 3 }), criterion({ ordinal: 7 })], edit);
    expect(ordinal).toBe(8);
    expect(data.addCriterion).toHaveBeenCalledWith('r1', 'cv1', 8, { text: 'Has run on-call', mustHave: false, definition: '', evidenceRule: '' });
  });

  it('refuses once the criteria are locked, and refuses empty text', async () => {
    const data = source('1');
    await expect(addCriterion(data, 'r1', { id: 'cv1', status: 'Locked' }, [], edit)).rejects.toBeInstanceOf(InvalidEditError);
    await expect(addCriterion(data, 'r1', { id: 'cv1', status: 'Proposed' }, [], { ...edit, text: '  ' })).rejects.toBeInstanceOf(InvalidEditError);
    expect(data.addCriterion).not.toHaveBeenCalled();
  });
});
