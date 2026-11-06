import type { BoardData, QueueState, Requisition, TaOsData, TransitionRequest, TransitionResult } from './types';

/**
 * In-memory data for `npm run dev` outside Power Apps and for component tests. Synthetic only (CLAUDE.md rule 1).
 * Moves are accepted without the kernel's rules; the real app always goes through ta_Transition.
 */
export function createFakeData(): TaOsData {
  const requisitions: Requisition[] = [{ id: 'r1', code: 'REQ-0001', name: 'Platform Engineer (synthetic)', status: 'Screening' }];
  const board: BoardData = {
    candidates: [
      { id: 'c1', code: 'C-0001', queue: 'Strong evidence', currentEvidenceVersionId: 'e1', rowVersion: '1' },
      { id: 'c2', code: 'C-0002', queue: 'Mixed', currentEvidenceVersionId: 'e2', rowVersion: '1' },
      { id: 'c3', code: 'C-0003', queue: 'Unclear', currentEvidenceVersionId: 'e3', rowVersion: '1' },
      { id: 'c4', code: 'C-0004', queue: 'Unscreened', currentEvidenceVersionId: null, rowVersion: '1' },
    ],
    evidenceVersions: [
      { id: 'e1', name: 'C-0001 evidence v1 (criteria v1)', triageReason: 'Every must-have is Met' },
      { id: 'e2', name: 'C-0002 evidence v1 (criteria v1)', triageReason: 'No must-have is Unclear, at least one is Partly met' },
      { id: 'e3', name: 'C-0003 evidence v1 (criteria v1)', triageReason: 'At least one must-have is Unclear' },
    ],
    criteria: [
      { id: 'k1', text: 'Runs production Kubernetes clusters', mustHave: true, ordinal: 1 },
      { id: 'k2', text: 'Infrastructure as code with Terraform', mustHave: true, ordinal: 2 },
      { id: 'k3', text: 'Writes services in Go', mustHave: false, ordinal: 3 },
    ],
    items: [
      { id: 'i1', evidenceVersionId: 'e1', criterionId: 'k1', verdict: 'Met', quote: 'Operated 12 production Kubernetes clusters', quoteVerified: true, rationale: null },
      { id: 'i2', evidenceVersionId: 'e1', criterionId: 'k2', verdict: 'Met', quote: 'Wrote Terraform modules for all environments', quoteVerified: true, rationale: null },
      { id: 'i3', evidenceVersionId: 'e2', criterionId: 'k1', verdict: 'Met', quote: 'Ran Kubernetes in production for [ORG_1]', quoteVerified: true, rationale: null },
      { id: 'i4', evidenceVersionId: 'e2', criterionId: 'k2', verdict: 'Partly met', quote: 'Some Terraform', quoteVerified: true, rationale: 'Mentions Terraform without scope' },
      { id: 'i5', evidenceVersionId: 'e3', criterionId: 'k1', verdict: 'Unclear', quote: 'Kubernetes expert since 2010', quoteVerified: false, rationale: null },
      { id: 'i6', evidenceVersionId: 'e3', criterionId: 'k3', verdict: 'Met', quote: 'Go microservices', quoteVerified: true, rationale: null },
    ],
  };

  return {
    currentUserId: async () => null,
    listRequisitions: async () => requisitions,
    loadBoard: async () => structuredClone(board),
    readQueue: async (id): Promise<QueueState> => {
      const c = board.candidates.find((x) => x.id === id);
      return { queue: c?.queue ?? null, rowVersion: c?.rowVersion ?? null };
    },
    transition: async (req: TransitionRequest): Promise<TransitionResult> => {
      const c = board.candidates.find((x) => x.id === req.candidateId);
      if (!c) throw new Error('Candidate not found');
      const from = c.queue ?? 'Unscreened';
      c.queue = req.action === 'MoveToInterview' ? 'Interview' : req.action === 'PutOnHold' ? 'Hold' : 'Needs review';
      c.rowVersion = String(Number(c.rowVersion ?? '0') + 1);
      return { from, to: c.queue };
    },
  };
}
