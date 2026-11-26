import { describe, expect, it, vi } from 'vitest';
import type { JdDataSource, JdVersionRow } from '../data/types';
import { canDecideJd, canEditJd, compareJds, decideJd, JdRefusedError, jdEdits, parseChangeSummary, saveJdText, inlineBold, inlineCompare, jdBlocks } from './jd';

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
  fileName: null,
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
  downloadJdFile: async () => null,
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

describe('rendering and comparing the JD', () => {
  it('renders markdown as blocks and never as text', () => {
    expect(jdBlocks('## What you will do\n- Build pipelines\n- Own the model\n\nPlain **bold** line')).toEqual([
      { kind: 'h2', text: 'What you will do' },
      { kind: 'ul', items: ['Build pipelines', 'Own the model'] },
      { kind: 'p', text: 'Plain **bold** line' },
    ]);
    expect(inlineBold('Plain **bold** line')).toEqual([
      { text: 'Plain ', bold: false },
      { text: 'bold', bold: true },
      { text: ' line', bold: false },
    ]);
    expect(jdBlocks('Senior Data Engineer\nWe build things.')[0]).toEqual({ kind: 'h1', text: 'Senior Data Engineer' });
  });

  it('marks a reworded line word by word, not as a whole-line strikethrough', () => {
    const c = inlineCompare('Title\nJoin the on-call rota one week in six.\nA digital native.', 'Title\nJoin the on-call rotation one week in six.\nWe welcome everyone.');
    expect(c[0]).toEqual({ kind: 'same', text: 'Title' });
    expect(c[1]).toMatchObject({ kind: 'changed' });
    const words = (c[1] as { words: { text: string; change: string }[] }).words;
    expect(words.filter((w) => w.change !== 'same').map((w) => [w.change, w.text])).toEqual([
      ['removed', 'rota'],
      ['added', 'rotation'],
    ]);
    expect(c.slice(2).map((p) => p.kind)).toEqual(['removed', 'added']);
  });
});

describe('jdEdits', () => {
  it("lists a v2 rewrite's edits one by one, dropping empty ones", () => {
    const stored = JSON.stringify({
      changes: [
        { kind: 'removed', before: 'Bilingual in English and French.', after: '', reason: 'left out of the lock: bilingual' },
        { kind: 'rewritten', before: 'young and energetic', after: 'motivated', reason: 'age wording' },
        { kind: 'removed', before: '  ', after: '', reason: 'nothing' },
      ],
    });
    expect(jdEdits(stored)).toEqual([
      { kind: 'removed', before: 'Bilingual in English and French.', after: '', reason: 'left out of the lock: bilingual' },
      { kind: 'rewritten', before: 'young and energetic', after: 'motivated', reason: 'age wording' },
    ]);
  });

  it('reads an older v1 summary as tagged notes with repeats dropped', () => {
    const v1 = 'Changes:\n- Removed salary details.\n- Removed salary details!\n- Simplified paragraphs.\n\nCompliance:\n- Removed age wording';
    expect(jdEdits(v1)).toEqual([
      { kind: 'note', tag: 'Compliance', text: 'Removed age wording' },
      { kind: 'note', tag: 'Scope', text: 'Removed salary details.' },
      { kind: 'note', tag: 'Clarity', text: 'Simplified paragraphs.' },
    ]);
    expect(jdEdits(null)).toEqual([]);
    expect(jdEdits('{"changes": [cut')).toEqual([{ kind: 'note', tag: 'Clarity', text: '{"changes": [cut' }]);
  });
});

describe('original lines beside the rewrite', () => {
  it('strikes a line whose criterion was left out or that the rewrite removed, and keeps the rest', async () => {
    const { originalLines } = await import('./jd');
    const lines = originalLines('# Senior Data Engineer\n\n- Required: Python with tests and CI.\n- Required: a digital native who fits a young team.\n- Required: 10+ years of Databricks.', [
      { quote: 'Required: a digital native who fits a young team.', tag: 'Discriminatory' },
      { quote: '10+ years of Databricks', tag: 'Inflated' },
      { quote: 'x', tag: 'Removed' },
    ]);
    expect(lines).toEqual([
      { text: 'Senior Data Engineer', tag: null },
      { text: 'Required: Python with tests and CI.', tag: null },
      { text: 'Required: a digital native who fits a young team.', tag: 'Discriminatory' },
      { text: 'Required: 10+ years of Databricks.', tag: 'Inflated' },
    ]);
  });
});
