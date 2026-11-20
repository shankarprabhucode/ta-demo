import { describe, expect, it, vi } from 'vitest';
import type { RatingsData, RatingsDataSource } from '../data/types';
import { agreement, buildGrid, kitFor, outcomeBlocker, OutcomeRefusedError, ratingsCandidates, readiness, recordOutcome } from './ratings';

const data = (): RatingsData => ({
  applications: [
    { id: 'c2', code: 'C-0002', queue: 'Interview' },
    { id: 'c1', code: 'C-0001', queue: 'Interview' },
    { id: 'c3', code: 'C-0003', queue: 'Mixed' },
  ],
  kits: [
    { id: 'kit1', version: 1, status: 'Superseded', criteriaVersionId: 'cv1' },
    { id: 'kit2', version: 2, status: 'Published', criteriaVersionId: 'cv2' },
  ],
  scorecards: [
    { id: 's1', applicationId: 'c1', kitId: 'kit2', interviewerId: 'p1', submitted: true, dueAt: null, submittedAt: '2026-11-05', overallNotes: 'Clear' },
    { id: 's2', applicationId: 'c1', kitId: 'kit2', interviewerId: 'p2', submitted: true, dueAt: null, submittedAt: '2026-11-05', overallNotes: 'Unsure' },
    { id: 's3', applicationId: 'c1', kitId: 'kit2', interviewerId: 'p3', submitted: false, dueAt: '2026-11-08', submittedAt: null, overallNotes: 'draft notes' },
  ],
  items: [
    { scorecardId: 's1', criterionId: 'k1', rating: '4 Exceeds', evidenceHeard: 'Ran 12 clusters' },
    { scorecardId: 's2', criterionId: 'k1', rating: '2 Partly meets', evidenceHeard: 'Only staging' },
    { scorecardId: 's1', criterionId: 'k2', rating: '3 Meets', evidenceHeard: null },
    { scorecardId: 's2', criterionId: 'k2', rating: '3 Meets', evidenceHeard: null },
    { scorecardId: 's3', criterionId: 'k1', rating: '1 Below bar', evidenceHeard: 'draft' },
  ],
  criteria: [
    { id: 'k3', criteriaVersionId: 'cv2', text: 'Go', mustHave: false, ordinal: 1, includedInLock: true },
    { id: 'k2', criteriaVersionId: 'cv2', text: 'Terraform', mustHave: true, ordinal: 2, includedInLock: true },
    { id: 'k1', criteriaVersionId: 'cv2', text: 'Kubernetes', mustHave: true, ordinal: 1, includedInLock: true },
    { id: 'k4', criteriaVersionId: 'cv2', text: 'Left out', mustHave: true, ordinal: 4, includedInLock: false },
    { id: 'old', criteriaVersionId: 'cv1', text: 'Old criterion', mustHave: true, ordinal: 1, includedInLock: true },
  ],
  outcomes: [{ applicationId: 'c2', kitId: 'kit2', decision: 'Proceed', reason: null, actorId: 'hm', at: '2026-11-06' }],
  users: { p1: 'Panel 1', p2: 'Panel 2', p3: 'TA Lead 1' },
});

describe('ratingsCandidates', () => {
  it('lists interview candidates by code with scorecards in and outcome', () => {
    const list = ratingsCandidates(data());
    expect(list.map((c) => [c.code, c.submitted, c.expected, c.outcome?.decision ?? null])).toEqual([
      ['C-0001', 2, 3, null],
      ['C-0002', 0, 0, 'Proceed'],
    ]);
  });
});

describe('buildGrid', () => {
  it('uses the kit of the scorecards and its locked criteria, must-haves first', () => {
    const grid = buildGrid(data(), 'c1');
    expect(grid.kit?.id).toBe('kit2');
    expect(grid.rows.map((r) => r.criterion)).toEqual(['Kubernetes', 'Terraform', 'Go']);
  });

  it('shows submitted scorecards and never a pending one', () => {
    const grid = buildGrid(data(), 'c1');
    expect(grid.columns.map((c) => [c.interviewer, c.submitted])).toEqual([
      ['Panel 1', true],
      ['Panel 2', true],
      ['TA Lead 1', false],
    ]);
    expect(grid.rows[0].cells[2]).toBeNull();
    expect(grid.columns[2].overallNotes).toBeNull();
  });

  it('marks ratings two or more levels apart for discussion', () => {
    const grid = buildGrid(data(), 'c1');
    expect(grid.rows.map((r) => r.discuss)).toEqual([true, false, false]);
  });

  it('carries ratings as given, with no total, average or rank', () => {
    const grid = buildGrid(data(), 'c1');
    expect(grid.rows[0].cells.slice(0, 2).map((c) => c?.rating)).toEqual(['4 Exceeds', '2 Partly meets']);
    const keys = JSON.stringify(grid);
    expect(keys).not.toMatch(/total|average|mean|rank|score"/i);
  });

  it('falls back to the newest published kit when a candidate has no scorecards', () => {
    expect(kitFor(data(), 'c2')?.id).toBe('kit2');
  });
});

describe('scorecards on an older kit', () => {
  const withOld = (): RatingsData => {
    const d = data();
    d.scorecards.push({ id: 's4', applicationId: 'c1', kitId: 'kit1', interviewerId: 'p4', submitted: false, dueAt: '2026-11-10', submittedAt: null, overallNotes: null });
    d.users.p4 = 'Panel 4';
    return d;
  };

  it('keeps an in-flight scorecard on an older kit in the grid, flagged with its version', () => {
    const grid = buildGrid(withOld(), 'c1');
    expect(grid.kit?.id).toBe('kit2');
    const old = grid.columns.find((c) => c.interviewer === 'Panel 4');
    expect(old).toMatchObject({ kitVersion: 1, otherKit: true });
    expect(grid.columns.filter((c) => c.otherKit)).toHaveLength(1);
  });

  it('counts it among the expected scorecards', () => {
    expect(ratingsCandidates(withOld()).find((c) => c.id === 'c1')).toMatchObject({ submitted: 2, expected: 4 });
  });

  const submittedOld = (): RatingsData => {
    const d = withOld();
    d.scorecards[3] = { ...d.scorecards[3], submitted: true, submittedAt: '2026-11-06' };
    d.criteria.push({ id: 'k1old', criteriaVersionId: 'cv1', text: 'kubernetes ', mustHave: true, ordinal: 1, includedInLock: true });
    d.items.push(
      { scorecardId: 's4', criterionId: 'k1old', rating: '3 Meets', evidenceHeard: 'Ran prod clusters' },
      { scorecardId: 's4', criterionId: 'old', rating: '2 Partly meets', evidenceHeard: 'Some' },
    );
    return d;
  };

  it('shows a submitted older-kit rating on the same-named criterion of the shown kit', () => {
    const grid = buildGrid(submittedOld(), 'c1');
    const col = grid.columns.findIndex((c) => c.interviewer === 'Panel 4');
    const kube = grid.rows.find((r) => r.criterion === 'Kubernetes')!;
    expect(kube.cells[col]).toEqual({ rating: '3 Meets', evidenceHeard: 'Ran prod clusters' });
  });

  it('adds a row, flagged with its kit, for an older-kit criterion the shown kit does not have', () => {
    const grid = buildGrid(submittedOld(), 'c1');
    const col = grid.columns.findIndex((c) => c.interviewer === 'Panel 4');
    const extra = grid.rows.find((r) => r.criterion === 'Old criterion')!;
    expect(extra).toMatchObject({ onlyOnKit: 1, mustHave: true });
    expect(extra.cells[col]).toEqual({ rating: '2 Partly meets', evidenceHeard: 'Some' });
    expect(extra.cells.filter((c) => c?.rating)).toHaveLength(1);
    expect(grid.rows.filter((r) => r.onlyOnKit === undefined).map((r) => r.criterion)).toEqual(['Kubernetes', 'Terraform', 'Go']);
  });
});

describe('recordOutcome', () => {
  const source = (result = { result: 'ok', message: 'Done.' }) => ({
    loadRatings: async () => data(),
    recordOutcome: vi.fn<RatingsDataSource['recordOutcome']>(async () => result),
  });
  const base = { applicationId: 'c1', kitId: 'kit2', reason: '', actorId: 'hm' };

  it('sends the decision through the flow', async () => {
    const s = source();
    await recordOutcome(s, { ...base, decision: 'Hold', reason: ' wait for budget ' });
    expect(s.recordOutcome).toHaveBeenCalledWith({ applicationId: 'c1', interviewKitId: 'kit2', decision: 'Hold', reason: 'wait for budget', actorId: 'hm' });
  });

  it('needs a decision, and a reason for every outcome', async () => {
    await expect(recordOutcome(source(), { ...base, decision: null })).rejects.toBeInstanceOf(OutcomeRefusedError);
    for (const decision of ['Proceed', 'Hold', 'Close'] as const) {
      await expect(recordOutcome(source(), { ...base, decision, reason: '  ' })).rejects.toThrow('reason');
    }
  });

  it('turns a refusal into an error with its message', async () => {
    const s = source({ result: 'refused', message: 'An outcome is already recorded for this candidate.' });
    await expect(recordOutcome(s, { ...base, decision: 'Proceed', reason: 'Strong panel' })).rejects.toThrow('already recorded');
  });
});

describe('outcomeBlocker', () => {
  it('allows the outcome once a scorecard is submitted on a kit', () => {
    expect(outcomeBlocker(buildGrid(data(), 'c1'))).toBeNull();
  });

  it('explains when there are no scorecards or no kit', () => {
    expect(outcomeBlocker(buildGrid(data(), 'c2'))).toMatch(/No scorecards on interview kit v2/);
    const noKit = { ...data(), kits: [] };
    expect(outcomeBlocker(buildGrid(noKit, 'c2'))).toMatch(/No interview kit yet/);
    const pendingOnly = { ...data(), scorecards: data().scorecards.map((s) => ({ ...s, submitted: false })) };
    expect(outcomeBlocker(buildGrid(pendingOnly, 'c1'))).toMatch(/No scorecard is submitted yet/);
  });
});

describe('agreement and readiness', () => {
  const cell = (rating: '1 Below bar' | '2 Partly meets' | '3 Meets' | '4 Exceeds') => ({ rating, evidenceHeard: null });

  it('compares ratings without adding them up', () => {
    expect(agreement([cell('3 Meets'), cell('3 Meets')])).toBe('agree');
    expect(agreement([cell('3 Meets'), cell('4 Exceeds')])).toBe('within1');
    expect(agreement([cell('2 Partly meets'), cell('4 Exceeds'), null])).toBe('differ');
    expect(agreement([cell('3 Meets'), null])).toBeNull();
  });

  it('is ready only when every scorecard is in and nothing is decided', () => {
    const [c1, c2] = ratingsCandidates(data());
    expect(readiness(c1!)).toBe('waiting');
    expect(readiness(c2!)).toBe('decided');
    expect(readiness({ ...c1!, submitted: 3 })).toBe('ready');
  });
});
