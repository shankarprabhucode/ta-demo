import { describe, expect, it } from 'vitest';
import { STATUSES } from '../data/types';
import { STAGES, stageOf } from './stages';

describe('stages', () => {
  it('maps every stored status onto the six stages', () => {
    expect(STATUSES.map(stageOf)).toEqual(['Draft', 'Criteria', 'Criteria', 'Screening', 'Interviewing', 'Decision', 'Closed']);
    expect(new Set(STATUSES.map(stageOf))).toEqual(new Set(STAGES));
    expect(stageOf(null)).toBe('Draft');
  });
});
