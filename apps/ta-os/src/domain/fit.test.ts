import { describe, expect, it } from 'vitest';
import type { RequisitionMatch } from '../data/types';
import { currentMatches, parseFitEvidence } from './fit';

const match = (over: Partial<RequisitionMatch>): RequisitionMatch => ({
  id: 'm', requisitionId: 'r1', queue: 'Mixed', reason: null, status: 'Suggested', createdAt: '2026-11-20T10:00:00Z', evidence: [], ...over,
});

describe('fit against open requisitions', () => {
  it("reads the kernel's verified evidence and tolerates rubbish", () => {
    const e = parseFitEvidence('{"items":[{"criterion_id":"k1","criterion":"SQL","must_have":true,"verdict":"partly_met","quote":"Wrote SQL","verified":true}]}');
    expect(e).toEqual([{ criterionId: 'k1', criterion: 'SQL', mustHave: true, verdict: 'Partly met', quote: 'Wrote SQL', verified: true }]);
    expect(parseFitEvidence('nope')).toEqual([]);
    expect(parseFitEvidence(null)).toEqual([]);
  });

  it('keeps the newest match per requisition, drops ones applied to, and puts dismissed last', () => {
    const shown = currentMatches(
      [
        match({ id: 'old', requisitionId: 'r1', createdAt: '2026-11-19T10:00:00Z', queue: 'Unclear' }),
        match({ id: 'new', requisitionId: 'r1', queue: 'Strong evidence' }),
        match({ id: 'gone', requisitionId: 'r2', status: 'Dismissed', queue: 'Strong evidence' }),
        match({ id: 'mixed', requisitionId: 'r3', queue: 'Mixed' }),
        match({ id: 'applied', requisitionId: 'r4' }),
        match({ id: 'added', requisitionId: 'r5', status: 'Added' }),
      ],
      ['r4'],
    );
    expect(shown.map((m) => m.id)).toEqual(['new', 'mixed', 'gone']);
  });
});
