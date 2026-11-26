import { describe, expect, it } from 'vitest';
import type { WatchlistFlag } from '../data/types';
import type { ApplicationLine } from './candidates';
import { columnOf, outcomeWord, pipeline, shortCriterion, watchlistChip } from './pipeline';

const line = (over: Partial<ApplicationLine>): ApplicationLine => ({ id: 'a', candidateId: 'p', code: 'C-0001', queue: 'Unscreened', since: '2026-11-08T00:00:00Z', cards: [], outcome: null, latest: null, recruiterId: null, ...over });
const flag = (over: Partial<WatchlistFlag>): WatchlistFlag => ({ status: 'Clear', hits: [], entries: 3, checkedAt: null, decision: null, reason: null, decidedBy: null, decidedAt: null, ...over });
const now = new Date('2026-11-25T12:00:00Z');

describe('pipeline columns', () => {
  it('groups the queues into four columns; an outcome wins, and Hold stays with the recruiter', () => {
    expect(columnOf(null, false)).toBe('New');
    expect(columnOf('Unscreened', false)).toBe('New');
    for (const q of ['Strong evidence', 'Mixed', 'Unclear', 'Needs review', 'Hold'] as const) expect(columnOf(q, false)).toBe('Recruiter screen');
    expect(columnOf('Interview', false)).toBe('Interview');
    expect(columnOf('Interview', true)).toBe('Outcome');
  });

  it('says the watchlist check in words, and Close as Do not proceed', () => {
    expect(watchlistChip(null)?.text).toBe('Watchlist not checked');
    expect(watchlistChip(flag({}))).toEqual({ kind: 'met', text: 'Watchlist clear' });
    expect(watchlistChip(flag({ status: 'Match' }))).toEqual({ kind: 'notMet', text: 'Watchlist match' });
    expect(watchlistChip(flag({ status: 'Match', decision: 'Cleared' }))?.text).toBe('Match cleared');
    expect(watchlistChip(flag({ status: 'Possible match', decision: 'Confirmed' }))?.text).toBe('Match confirmed');
    expect(outcomeWord('Close')).toBe('Do not proceed');
    expect(outcomeWord('Proceed')).toBe('Proceed');
    expect(shortCriterion('Experience with dimensional modelling and dbt in a warehouse.')).toBe('Experience with dimensional modelling…');
  });
});

describe('pipeline cards', () => {
  const ev = (verdict: string, criterion = 'Runs production Kubernetes clusters') => ({ criterion, mustHave: true, verdict });
  const board = pipeline({
    lines: [
      line({ id: 'new', code: 'C-0009' }),
      line({ id: 'hit', code: 'C-0002', candidateId: 'h' }),
      line({ id: 'scr', code: 'C-0003', queue: 'Unclear' }),
      line({ id: 'hold', code: 'C-0004', queue: 'Hold' }),
      line({ id: 'int', code: 'C-0005', queue: 'Interview' }),
      line({ id: 'fed', code: 'C-0006', queue: 'Interview' }),
      line({ id: 'out', code: 'C-0007', queue: 'Interview', outcome: { action: 'Close', by: 'HR Manager 1', at: '2026-11-21T12:00:00Z', reason: 'r' } }),
    ],
    evidence: { scr: [ev('Met'), ev('Partly met'), ev('Unclear', 'Infrastructure as code with Terraform'), { criterion: 'Go', mustHave: false, verdict: 'Met' }], hold: [ev('Met')] },
    mustHaves: 3,
    flags: { p: flag({}), h: flag({ status: 'Match' }) },
    interviews: [
      { applicationId: 'fed', status: 'Feedback submitted' },
      { applicationId: 'fed', status: 'Cancelled' },
    ],
    now,
  });

  it('puts every application in its column, by candidate ID', () => {
    expect(board.New.map((c) => c.code)).toEqual(['C-0002', 'C-0009']);
    expect(board['Recruiter screen'].map((c) => c.code)).toEqual(['C-0003', 'C-0004']);
    expect(board.Interview.map((c) => c.code)).toEqual(['C-0005', 'C-0006']);
    expect(board.Outcome.map((c) => c.code)).toEqual(['C-0007']);
  });

  it('shows the must-haves as bars and in words, and one action per card', () => {
    const [hit, fresh] = board.New;
    expect(fresh).toMatchObject({ bars: ['notRun', 'notRun', 'notRun'], summary: 'AI match has not run yet', sub: '17 days waiting', action: null });
    // A watchlist match waits for a person before anything else.
    expect(hit!.action).toEqual({ kind: 'watchlist', label: 'Review match', primary: true });
    const [screen, hold] = board['Recruiter screen'];
    expect(screen).toMatchObject({ bars: ['met', 'partly', 'unclear'], summary: '1 met · 1 partly · 1 unclear', sub: 'Unclear on Infrastructure as code with… · 17 days', action: { kind: 'screen', label: 'Screen', primary: true } });
    expect(hold).toMatchObject({ sub: 'On hold · 17 days', action: { kind: 'screen', label: 'Review', primary: false } });
    const [toSchedule, fedBack] = board.Interview;
    expect(toSchedule).toMatchObject({ summary: 'No interview scheduled', action: { kind: 'schedule', label: 'Schedule interview', primary: true } });
    expect(fedBack).toMatchObject({ summary: '1 of 1 scorecard in', action: { kind: 'outcome', label: 'Record outcome', primary: false } });
    expect(board.Outcome[0]).toMatchObject({ summary: 'Do not proceed', sub: 'HR Manager 1 · Nov 21', action: null });
  });
});
