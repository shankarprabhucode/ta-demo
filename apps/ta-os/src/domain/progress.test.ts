import { describe, expect, it } from 'vitest';
import type { ArtifactVersion, HomeData } from '../data/types';
import { lastRunSummary, progressOf } from './progress';

// Midday, so the local date is the same in every time zone the tests run in.
const now = new Date('2026-11-25T12:00:00Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
const version = (over: Partial<ArtifactVersion> = {}): ArtifactVersion => ({ id: 'v1', table: 't', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: ago(1), ...over });

const home = (over: { requestedAction?: string | null; lastRun?: string | null; jd?: ArtifactVersion | null; criteria?: ArtifactVersion | null; brief?: ArtifactVersion | null } = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Draft', level: 'C2', location: 'Toronto', hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: ago(5),
    requestedAction: over.requestedAction ?? null, lastRun: over.lastRun ?? null, rowVersion: '1',
  },
  jd: over.jd === undefined ? version({ status: null }) : over.jd,
  criteria: over.criteria ?? null,
  brief: over.brief ?? null,
  kit: null,
  applications: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: {},
});
const states = (h: HomeData) => progressOf(h, now).steps.map((s) => s.status);

describe('Where a requisition is between the job description and the first decisions', () => {
  it('reads an uploaded file first', () => {
    const p = progressOf(home({ jd: version({ version: 0, status: null }) }), now);
    expect(p.overall).toBe('processing');
    expect(p.headline).toBe('Reading the job description file');
    expect(states(home({ jd: version({ version: 0, status: null }) }))).toEqual(['running', 'waiting', 'waiting', 'waiting']);
  });

  it('counts a job description just saved as starting, and one left alone as waiting for a person', () => {
    expect(progressOf(home(), now)).toMatchObject({ overall: 'processing', headline: 'Starting to extract criteria' });
    expect(progressOf(home({ jd: version({ status: null, createdAt: ago(30) }) }), now).overall).toBe('idle');
  });

  it('follows each step as its flow runs', () => {
    expect(states(home({ requestedAction: 'Extract criteria' }))).toEqual(['done', 'running', 'waiting', 'waiting']);
    expect(states(home({ requestedAction: 'Fetch market data', criteria: version() }))).toEqual(['done', 'done', 'running', 'waiting']);
    expect(states(home({ requestedAction: 'Build market brief', criteria: version() }))).toEqual(['done', 'done', 'done', 'running']);
    expect(progressOf(home({ requestedAction: 'Build market brief', criteria: version() }), now).headline).toBe('Checking each figure against its source and writing the brief');
  });

  it('waits for the assistant after research was asked for, then says it did not answer', () => {
    const asked = (minutes: number) => home({ criteria: version(), lastRun: `Fetch market data: asked the TA OS assistant for web research; the market brief is built when it answers at ${ago(minutes)}` });
    expect(progressOf(asked(2), now)).toMatchObject({ overall: 'processing', headline: 'The assistant is researching the market on the web' });
    const late = progressOf(asked(25), now);
    expect(late.overall).toBe('attention');
    expect(late.steps[2]).toMatchObject({ status: 'attention', note: 'No answer from the assistant yet. Ask it in Teams: Fetch market data for REQ-1000' });
    // The criteria are ready all the same.
    expect(late.steps[1]!.status).toBe('done');
  });

  it('is ready for review once the drafts are in, and idle once they are decided', () => {
    const ready = progressOf(home({ criteria: version(), brief: version(), lastRun: `Build market brief: brief v1 at ${ago(1)}` }), now);
    expect(ready).toMatchObject({ overall: 'ready', headline: 'Ready for review' });
    expect(ready.steps.every((s) => s.status === 'done')).toBe(true);
    const decided = progressOf(home({ criteria: version({ status: 'Locked' }), brief: version({ status: 'Acknowledged' }) }), now);
    expect(decided.overall).toBe('idle');
  });

  it('shows a failed step with what the flow said, and leaves the others as they are', () => {
    const failed = progressOf(home({ lastRun: `Extract criteria FAILED at ${ago(1)}: Run_prompt: no credits` }), now);
    expect(failed.overall).toBe('attention');
    expect(failed.steps[1]).toMatchObject({ status: 'attention', note: 'Run_prompt: no credits' });
    const noFigures = progressOf(home({ criteria: version(), lastRun: `Build market brief FAILED at ${ago(1)}: nothing verified` }), now);
    expect(noFigures.steps.map((s) => s.status)).toEqual(['done', 'done', 'done', 'attention']);
  });

  it('follows a refetch on a requisition that already has a brief', () => {
    const again = home({ criteria: version({ status: 'Locked' }), brief: version({ status: 'Acknowledged', createdAt: ago(600) }), requestedAction: 'Fetch market data' });
    expect(states(again)).toEqual(['done', 'done', 'running', 'waiting']);
  });

  it('follows the JD rewrite after a lock, and names any other AI action that is running', () => {
    const rewriting = progressOf(home({ criteria: version({ status: 'Locked' }), requestedAction: 'Optimize JD' }), now);
    expect(rewriting).toMatchObject({ overall: 'processing', headline: 'Rewriting the job description from the locked criteria' });
    expect(rewriting.steps.map((s) => s.status)).toEqual(['running', 'done', 'waiting', 'waiting']);
    expect(progressOf(home({ criteria: version({ status: 'Locked' }), brief: version({ status: 'Acknowledged' }), requestedAction: 'Run matching' }), now)).toMatchObject({ overall: 'processing', headline: 'Run matching is running' });
  });

  it('has nothing to do without a job description', () => {
    expect(progressOf(home({ jd: null }), now)).toMatchObject({ overall: 'idle' });
  });
});

describe('The last AI run in words', () => {
  it('names the action and what it said', () => {
    expect(lastRunSummary('Run matching: matched 1 application against criteria v1 at 2026-11-26T19:04:00Z')).toEqual({ action: 'Run matching', text: 'Matched 1 application against criteria v1 at 2026-11-26T19:04:00Z', failed: false });
  });

  it('says a failure with its reason, and nothing when nothing ran', () => {
    expect(lastRunSummary('Extract criteria FAILED at 2026-11-26T19:04:00Z: Run_prompt: no credits')).toEqual({ action: 'Extract criteria', text: 'Run_prompt: no credits', failed: true });
    expect(lastRunSummary(null)).toBeNull();
    expect(lastRunSummary('  ')).toBeNull();
  });
});
