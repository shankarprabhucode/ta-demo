import { describe, expect, it } from 'vitest';
import type { BoardData } from '../data/types';
import { buildBoard } from './board';
import { assessment, bulkTargets, matrix, shortLabel } from './screening';

const data: BoardData = {
  applications: [
    { id: 'c2', candidateId: null, code: 'C-2', queue: 'Unclear', currentEvidenceVersionId: 'e2', rowVersion: '1' },
    { id: 'c1', candidateId: null, code: 'C-1', queue: 'Interview', currentEvidenceVersionId: 'e1', rowVersion: '1' },
    { id: 'c3', candidateId: null, code: 'C-3', queue: 'Mixed', currentEvidenceVersionId: 'e3', rowVersion: '1' },
  ],
  evidenceVersions: [
    { id: 'e1', name: 'v1', triageReason: null },
    { id: 'e2', name: 'v1', triageReason: 'At least one must-have is Unclear' },
    { id: 'e3', name: 'v1', triageReason: null },
  ],
  criteria: [
    { id: 'k1', text: 'Four or more years building production Spark pipelines', mustHave: true, ordinal: 1 },
    { id: 'k2', text: 'Python + CI', mustHave: true, ordinal: 2 },
    { id: 'k3', text: 'Mentoring', mustHave: false, ordinal: 3 },
  ],
  items: [
    { id: 'i1', evidenceVersionId: 'e1', criterionId: 'k1', verdict: 'Met', quote: 'q', quoteVerified: true, rationale: null },
    { id: 'i2', evidenceVersionId: 'e1', criterionId: 'k2', verdict: 'Met', quote: 'q', quoteVerified: true, rationale: null },
    { id: 'i3', evidenceVersionId: 'e2', criterionId: 'k1', verdict: 'Unclear', quote: null, quoteVerified: false, rationale: 'Dates missing' },
    { id: 'i4', evidenceVersionId: 'e2', criterionId: 'k2', verdict: 'Met', quote: 'q', quoteVerified: true, rationale: null },
    { id: 'i5', evidenceVersionId: 'e3', criterionId: 'k1', verdict: 'Partly met', quote: 'q', quoteVerified: true, rationale: null },
    { id: 'i6', evidenceVersionId: 'e3', criterionId: 'k3', verdict: 'Unclear', quote: null, quoteVerified: false, rationale: null },
  ],
};

describe('screening matrix', () => {
  it('shortens long criteria for column heads', () => {
    expect(shortLabel('Four or more years building production Spark pipelines')).toBe('Four or more…');
    expect(shortLabel('Python + CI')).toBe('Python + CI');
  });

  it('has one column per must-have and groups decisions first, by code inside a group', () => {
    const m = matrix(buildBoard(data), null, {}, 'All', 'Needs my decision first');
    expect(m.columns.map((c) => c.full)).toEqual(['Four or more years building production Spark pipelines', 'Python + CI']);
    expect(m.groups.map((g) => [g.queue, g.decide, g.rows.map((r) => r.candidate.code)])).toEqual([
      ['Mixed', true, ['C-3']],
      ['Unclear', true, ['C-2']],
      ['Interview', false, ['C-1']],
    ]);
    expect(m.groups[1]!.rows[0]!.cells.map((c) => c?.verdict)).toEqual(['Unclear', 'Met']);
  });

  it('names what is unclear instead of scoring', () => {
    const board = buildBoard(data);
    const m = matrix(board, null, {}, 'All', 'Needs my decision first');
    expect(assessment(board.Unclear[0]!.evidence, m.columns)).toBe('Unclear on Four or more…');
    expect(assessment(board.Mixed[0]!.evidence, m.columns)).toBe('Partly on Four or more…');
    expect(assessment(board.Interview[0]!.evidence, m.columns)).toBe('Every must-have met');
  });

  it('filters by queue and sorts by code only', () => {
    expect(matrix(buildBoard(data), null, {}, 'Unclear', 'Needs my decision first').groups.flatMap((g) => g.rows.map((r) => r.candidate.code))).toEqual(['C-2']);
    expect(matrix(buildBoard(data), null, {}, 'All', 'Candidate ID').groups[0]!.rows.map((r) => r.candidate.code)).toEqual(['C-1', 'C-2', 'C-3']);
  });

  it('acts in bulk only on selected candidates that offer the action', () => {
    const rows = matrix(buildBoard(data), null, {}, 'All', 'Candidate ID').groups[0]!.rows;
    expect(bulkTargets(rows, new Set(['c1', 'c2', 'c3']), 'MoveToInterview').map((r) => r.candidate.code)).toEqual(['C-2', 'C-3']);
  });
});
