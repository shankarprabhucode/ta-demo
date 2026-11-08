import { describe, expect, it, vi, type Mock } from 'vitest';
import type { BoardData, ApplicationRow, QueueState, TaOsData } from '../data/types';
import { buildBoard, MissingReasonError, moveCandidate, offeredActions, StaleCandidateError } from './board';

const data: BoardData = {
  applications: [
    { id: 'c2', candidateId: null, code: 'C-0002', queue: 'Mixed', currentEvidenceVersionId: 'ev2', rowVersion: '11' },
    { id: 'c1', candidateId: null, code: 'C-0001', queue: 'Mixed', currentEvidenceVersionId: 'ev1', rowVersion: '10' },
    { id: 'c3', candidateId: null, code: 'C-0003', queue: null, currentEvidenceVersionId: null, rowVersion: null },
  ],
  evidenceVersions: [
    { id: 'ev1', name: 'C-0001 evidence v1 (criteria v2)', triageReason: 'No must-have is Unclear' },
    { id: 'ev2', name: 'C-0002 evidence v1 (criteria v2)', triageReason: 'No must-have is Unclear' },
    { id: 'old', name: 'C-0001 evidence v0', triageReason: 'stale' },
  ],
  items: [
    { id: 'i1', evidenceVersionId: 'ev1', criterionId: 'k3', verdict: 'Met', quote: 'q3', quoteVerified: true, rationale: null },
    { id: 'i2', evidenceVersionId: 'ev1', criterionId: 'k1', verdict: 'Partly met', quote: 'q1', quoteVerified: true, rationale: 'r' },
    { id: 'i3', evidenceVersionId: 'ev1', criterionId: 'k2', verdict: 'Unclear', quote: 'q2', quoteVerified: false, rationale: null },
    { id: 'i4', evidenceVersionId: 'old', criterionId: 'k1', verdict: 'Met', quote: 'x', quoteVerified: true, rationale: null },
  ],
  criteria: [
    { id: 'k1', text: 'Kubernetes', mustHave: true, ordinal: 2 },
    { id: 'k2', text: 'Terraform', mustHave: true, ordinal: 1 },
    { id: 'k3', text: 'Go', mustHave: false, ordinal: 3 },
  ],
};

describe('buildBoard', () => {
  it('puts candidates without a queue under Unscreened and sorts by code', () => {
    const board = buildBoard(data);
    expect(board.Mixed.map((c) => c.code)).toEqual(['C-0001', 'C-0002']);
    expect(board.Unscreened.map((c) => c.code)).toEqual(['C-0003']);
    expect(board['Strong evidence']).toEqual([]);
  });

  it('uses only the current evidence version, must-haves first in criterion order', () => {
    const c1 = buildBoard(data).Mixed[0];
    expect(c1.evidenceVersionName).toBe('C-0001 evidence v1 (criteria v2)');
    expect(c1.evidence.map((e) => e.criterion)).toEqual(['Terraform', 'Kubernetes', 'Go']);
    expect(c1.evidence[0]).toMatchObject({ mustHave: true, verdict: 'Unclear', quoteVerified: false });
  });
});

describe('offeredActions', () => {
  it('offers nothing before triage', () => {
    expect(offeredActions('Unscreened')).toEqual([]);
    expect(offeredActions(null)).toEqual([]);
  });

  it('offers return to review only from Hold', () => {
    expect(offeredActions('Hold')).toContain('ReturnToReview');
    expect(offeredActions('Mixed')).not.toContain('ReturnToReview');
  });
});

function fakeData(state: QueueState): { readQueue: TaOsData['readQueue']; transition: Mock<TaOsData['transition']> } {
  return {
    readQueue: async () => state,
    transition: vi.fn<TaOsData['transition']>(async () => ({ from: 'Mixed', to: 'Interview' })),
  };
}

const candidate: ApplicationRow = data.applications[1];

describe('moveCandidate', () => {
  it('calls the kernel with the actor and a correlation id', async () => {
    const fake = fakeData({ queue: 'Mixed', rowVersion: '10' });
    await moveCandidate(fake, candidate, 'MoveToInterview', { actorId: 'u1', newId: () => 'corr-1' });
    expect(fake.transition).toHaveBeenCalledWith({
      applicationId: 'c1',
      action: 'MoveToInterview',
      actorId: 'u1',
      comment: null,
      correlationId: 'corr-1',
    });
  });

  it('refuses when the queue changed since the screen loaded', async () => {
    const fake = fakeData({ queue: 'Interview', rowVersion: '10' });
    await expect(moveCandidate(fake, candidate, 'MoveToInterview', { actorId: 'u1' })).rejects.toBeInstanceOf(StaleCandidateError);
    expect(fake.transition).not.toHaveBeenCalled();
  });

  it('refuses when the row version changed', async () => {
    const fake = fakeData({ queue: 'Mixed', rowVersion: '12' });
    await expect(moveCandidate(fake, candidate, 'PutOnHold', { actorId: 'u1', comment: 'later' })).rejects.toBeInstanceOf(StaleCandidateError);
  });

  it('compares the queue only when a row version is missing', async () => {
    const fake = fakeData({ queue: 'Mixed', rowVersion: null });
    await moveCandidate(fake, candidate, 'MoveToInterview', { actorId: 'u1' });
    expect(fake.transition).toHaveBeenCalledOnce();
  });

  it('needs a reason to put on hold', async () => {
    const fake = fakeData({ queue: 'Mixed', rowVersion: '10' });
    await expect(moveCandidate(fake, candidate, 'PutOnHold', { actorId: 'u1', comment: '  ' })).rejects.toBeInstanceOf(MissingReasonError);
    expect(fake.transition).not.toHaveBeenCalled();
  });
});
