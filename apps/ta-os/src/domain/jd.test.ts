import { describe, expect, it, vi } from 'vitest';
import type { JdDataSource, JdVersionRow } from '../data/types';
import { canDecideJd, canEditJd, compareJds, decideJd, JdRefusedError, parseChangeSummary, saveJdText } from './jd';

const jd = (over: Partial<JdVersionRow>): JdVersionRow => ({
  id: 'jd2',
  version: 2,
  kind: 'Optimized',
  status: 'Proposed',
  text: 'x'.repeat(250),
  basedOnId: 'jd1',
  changeSummary: null,
  approvedBy: null,
  approvedAt: null,
  promptVersion: 'TA Optimize JD v1',
  model: 'AI Builder GPT',
  rowVersion: '3',
  ...over,
});

describe('status rules', () => {
  it('reviews only the rewrite, while draft or proposed', () => {
    expect(canEditJd(jd({}))).toBe(true);
    expect(canDecideJd(jd({}))).toBe(true);
    expect(canDecideJd(jd({ status: 'Draft' }))).toBe(false);
    expect(canEditJd(jd({ kind: 'Original', status: 'Draft' }))).toBe(false);
    expect(canEditJd(jd({ status: 'Approved' }))).toBe(false);
  });
});

describe('parseChangeSummary', () => {
  it('splits the two labelled lists the flow writes', () => {
    expect(parseChangeSummary('Changes:\n- Added Spark\n- Removed rockstar\n\nCompliance:\n- Removed age wording')).toEqual({
      changes: ['Added Spark', 'Removed rockstar'],
      compliance: ['Removed age wording'],
    });
    expect(parseChangeSummary('one free-text summary')).toEqual({ changes: ['one free-text summary'], compliance: [] });
    expect(parseChangeSummary(null)).toEqual({ changes: [], compliance: [] });
  });
});

describe('compareJds', () => {
  it('marks removed paragraphs in the original and added ones in the rewrite', () => {
    const { left, right } = compareJds('Intro\nYoung digital natives wanted\nBuild pipelines', 'Intro\nBuild pipelines\nYou use dbt');
    expect(left.map((l) => l.change)).toEqual(['same', 'removed', 'same']);
    expect(right.map((r) => [r.text, r.change])).toEqual([
      ['Intro', 'same'],
      ['Build pipelines', 'same'],
      ['You use dbt', 'added'],
    ]);
  });

  it('ignores case and spacing differences', () => {
    expect(compareJds('Build  Pipelines', 'build pipelines').right[0].change).toBe('same');
  });
});

const source = (rowVersion: string | null, result = { result: 'ok', message: 'Done.' }) => ({
  listJds: async () => [],
  readJdVersion: async () => rowVersion,
  updateJdText: vi.fn<JdDataSource['updateJdText']>(async () => {}),
  decideJd: vi.fn<JdDataSource['decideJd']>(async () => result),
});

describe('saveJdText', () => {
  it('saves a trimmed rewrite and refuses short, stale or locked ones', async () => {
    const s = source('3');
    await saveJdText(s, jd({}), `  ${'y'.repeat(220)}  `);
    expect(s.updateJdText).toHaveBeenCalledWith('jd2', 'y'.repeat(220));
    await expect(saveJdText(source('3'), jd({}), 'short')).rejects.toBeInstanceOf(JdRefusedError);
    await expect(saveJdText(source('4'), jd({}), 'y'.repeat(220))).rejects.toThrow('changed');
    await expect(saveJdText(source('3'), jd({ status: 'Approved' }), 'y'.repeat(220))).rejects.toThrow('draft or proposed');
  });
});

describe('decideJd', () => {
  it('approves through the flow and needs a comment to request changes', async () => {
    const s = source('3');
    await decideJd(s, { jd: jd({}), decision: 'Approve', comment: '', actorId: 'hm' });
    expect(s.decideJd).toHaveBeenCalledWith({ jdVersionId: 'jd2', decision: 'Approve', comment: null, actorId: 'hm', rowVersion: '3' });
    await expect(decideJd(s, { jd: jd({}), decision: 'RequestChanges', comment: ' ', actorId: 'hm' })).rejects.toThrow('comment');
  });

  it('reports a refusal from the flow', async () => {
    const s = source('3', { result: 'refused', message: 'JD v2 is no longer Proposed' });
    await expect(decideJd(s, { jd: jd({}), decision: 'Approve', comment: '', actorId: 'hm' })).rejects.toThrow('no longer Proposed');
  });
});
