import { describe, expect, it, vi, type Mock } from 'vitest';
import type { HomeData, HomeDataSource, LogRow, RunState } from '../data/types';
import {
  ActionRunningError,
  aiActionStates,
  runStatusAction,
  statusAction,
  describe as describeRow,
  pendingDecisions,
  queueCounts,
  runFinished,
  chainedTo,
  stageIndex,
  StaleRequisitionError,
  startAction,
  timeline,
} from './home';

const log = (over: Partial<LogRow>): LogRow => ({
  id: crypto.randomUUID(),
  kind: 'Transition',
  action: null,
  from: null,
  to: null,
  actorId: null,
  source: null,
  comment: null,
  artifact: null,
  artifactVersion: null,
  applicationId: null,
  occurredAt: null,
  ...over,
});

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1',
    code: 'REQ-1000',
    name: 'Platform Engineer',
    status: 'Screening',
    level: 'Senior',
    location: 'Toronto',
    hiringManagerId: 'hm',
    recruiterId: null,
    ownerId: 'owner',
    openedAt: null,
    requestedAction: null,
    lastRun: null,
    rowVersion: '5',
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: null,
  applications: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: { hm: 'HR Manager 1', owner: 'TA Admin 1' },
  ...over,
});

describe('pendingDecisions', () => {
  it('lists the five kinds of decision the agent lists, with who they wait on', () => {
    const items = pendingDecisions(
      home({
        criteria: { id: 'cv', table: 'ta_criteriaversion', version: 2, status: 'Proposed', decidedAt: null, decidedById: null },
        brief: { id: 'mb', table: 'ta_marketbrief', version: 1, status: 'Proposed', decidedAt: null, decidedById: null },
        kit: { id: 'k', table: 'ta_interviewkit', version: 1, status: 'Proposed', decidedAt: null, decidedById: null },
        applications: [
          { id: 'c2', candidateId: null, code: 'C-0002', queue: 'Mixed' },
          { id: 'c1', candidateId: null, code: 'C-0001', queue: 'Strong evidence' },
          { id: 'c3', candidateId: null, code: 'C-0003', queue: 'Interview' },
          { id: 'c4', candidateId: null, code: 'C-0004', queue: 'Interview' },
          { id: 'c5', candidateId: null, code: 'C-0005', queue: 'Hold' },
        ],
        log: [log({ kind: 'Outcome', applicationId: 'c4', action: 'Proceed' })],
      }),
    );
    expect(items.map((i) => [i.person, i.text])).toEqual([
      ['HR Manager 1', 'Review and lock criteria v2'],
      ['TA Admin 1', 'Acknowledge market brief v1'],
      ['TA Admin 1', 'Move to interview or hold: C-0001, C-0002'],
      ['HR Manager 1', 'Publish interview kit v1'],
      ['HR Manager 1', 'Record the outcome once scorecards are in: C-0003'],
    ]);
    expect(items[0].target).toEqual({ kind: 'criteria' });
    expect(items[1].target).toEqual({ kind: 'market' });
    expect(items[2].target).toEqual({ kind: 'queues' });
    expect(items[3].target).toEqual({ kind: 'kit' });
    expect(items[4].target).toEqual({ kind: 'ratings' });
  });

  it('asks the hiring manager to approve a proposed optimized JD', () => {
    const items = pendingDecisions(home({ jd: { id: 'jd2', table: 'ta_jdversion', version: 2, status: 'Proposed', decidedAt: null, decidedById: null } }));
    expect(items).toEqual([{ role: 'Hiring manager', person: 'HR Manager 1', text: 'Approve optimized JD v2', target: { kind: 'jd' } }]);
  });

  it('is empty when nothing waits', () => {
    expect(
      pendingDecisions(home({ criteria: { id: 'cv', table: 'ta_criteriaversion', version: 1, status: 'Locked', decidedAt: null, decidedById: null } })),
    ).toEqual([]);
  });
});

describe('summary helpers', () => {
  it('places the status on the track', () => {
    expect(stageIndex(null)).toBe(-1);
    expect(stageIndex('Draft')).toBe(0);
    expect(stageIndex('Closed')).toBe(6);
  });

  it('counts candidates per queue, unscreened included', () => {
    const counts = queueCounts(home({ applications: [{ id: "a", candidateId: null, code: "C-1", queue: null }, { id: "b", candidateId: null, code: "C-2", queue: "Mixed" }] }).applications);
    expect(counts.find((c) => c.queue === 'Unscreened')?.count).toBe(1);
    expect(counts.find((c) => c.queue === 'Mixed')?.count).toBe(1);
    expect(counts).toHaveLength(7);
  });
});

describe('timeline', () => {
  const rows = [
    log({ id: 'a', kind: 'Transition', occurredAt: '2026-11-01T10:00:00Z', action: 'Open', to: 'Draft' }),
    log({ id: 'b', kind: 'Error', occurredAt: '2026-11-03T10:00:00Z', action: 'Run matching' }),
    log({ id: 'c', kind: 'Decision', occurredAt: '2026-11-02T10:00:00Z', action: 'LockCriteria', artifact: 'Criteria version', artifactVersion: 2 }),
  ];

  it('is newest first and filters by kind', () => {
    expect(timeline(rows).map((r) => r.id)).toEqual(['b', 'c', 'a']);
    expect(timeline(rows, new Set(['Error'])).map((r) => r.id)).toEqual(['b']);
    expect(timeline(rows, new Set()).map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('describes a row by its move or its artifact', () => {
    expect(describeRow(rows[0])).toBe('Open: none → Draft');
    expect(describeRow(rows[2])).toBe('LockCriteria: Criteria version v2');
    expect(describeRow(rows[1])).toBe('Run matching');
  });
});

describe('startAction', () => {
  const source = (now: RunState): HomeDataSource & { requestAction: Mock<HomeDataSource['requestAction']> } => ({
    loadHome: async () => home(),
    loadAllRequisitions: async () => [],
    readRun: async () => now,
    requestAction: vi.fn<HomeDataSource['requestAction']>(async () => {}),
    clearAction: async () => {},
    requisitionTransition: async () => ({ from: '', to: '' }),
  });
  const seen: RunState = { requestedAction: null, lastRun: 'old', rowVersion: '5' };

  it('presses the button when nothing runs and nothing changed', async () => {
    const data = source(seen);
    const started = await startAction(data, 'r1', seen, 'Run matching');
    expect(data.requestAction).toHaveBeenCalledWith('r1', 'Run matching');
    expect(started.requestedAction).toBe('Run matching');
  });

  it('refuses while another action runs', async () => {
    const data = source({ ...seen, requestedAction: 'Extract criteria', rowVersion: '6' });
    await expect(startAction(data, 'r1', seen, 'Run matching')).rejects.toBeInstanceOf(ActionRunningError);
    expect(data.requestAction).not.toHaveBeenCalled();
  });

  it('refuses when the requisition changed since the page loaded', async () => {
    const data = source({ ...seen, rowVersion: '7' });
    await expect(startAction(data, 'r1', seen, 'Run matching')).rejects.toBeInstanceOf(StaleRequisitionError);
  });

  it('knows a run is over when Requested action is cleared', () => {
    const started: RunState = { requestedAction: 'Run matching', lastRun: 'old', rowVersion: '5' };
    expect(runFinished(started, { requestedAction: 'Run matching', lastRun: 'old', rowVersion: '6' })).toBe(false);
    expect(runFinished(started, { requestedAction: null, lastRun: 'Matched 8 candidates', rowVersion: '7' })).toBe(true);
  });

  it('follows the next step when a run presses it (the kit presses Optimize JD)', () => {
    const started: RunState = { requestedAction: 'Build interview kit', lastRun: 'old', rowVersion: '5' };
    expect(chainedTo(started, { requestedAction: 'Optimize JD', lastRun: 'Build interview kit: kit v1', rowVersion: '6' })).toBe('Optimize JD');
    expect(chainedTo(started, { requestedAction: 'Build interview kit', lastRun: 'old', rowVersion: '6' })).toBeNull();
    expect(chainedTo(started, { requestedAction: null, lastRun: 'done', rowVersion: '6' })).toBeNull();
  });
});

describe('statusAction', () => {
  const interviewing = (scorecards: HomeData['scorecards']) =>
    home({ requisition: { ...home().requisition, status: 'Interviewing' }, scorecards });

  it('offers Decision pending only once every scorecard is submitted', () => {
    expect(statusAction(interviewing({ submitted: 0, pending: 0 }))).toMatchObject({ enabled: false, note: expect.stringContaining('No interviews yet') });
    expect(statusAction(interviewing({ submitted: 2, pending: 1 }))).toMatchObject({ enabled: false, note: '1 scorecard is still pending.' });
    expect(statusAction(interviewing({ submitted: 3, pending: 0 }))).toMatchObject({ action: 'AllScorecardsIn', enabled: true });
    // With interviews (ADR 0011), all feedback in is the step; cancelled ones do not count.
    const iv = (status: 'Scheduled' | 'Feedback submitted' | 'Cancelled') => ({
      id: status, requisitionId: 'r1', applicationId: 'a', levelId: 'l', interviewerId: 'p', scheduledAt: null, status,
      kitId: 'k', rating: null, recommendation: null, feedback: null, submittedAt: null, rowVersion: null,
    });
    expect(statusAction(interviewing({ submitted: 0, pending: 0 }), [iv('Feedback submitted'), iv('Scheduled')])).toMatchObject({
      action: 'AllFeedbackIn', enabled: false, note: '1 interview is still waiting for feedback.',
    });
    expect(statusAction(interviewing({ submitted: 0, pending: 0 }), [iv('Feedback submitted'), iv('Cancelled')])).toMatchObject({ action: 'AllFeedbackIn', enabled: true });
  });

  it('offers Close in Decision pending and names candidates without an outcome', () => {
    const h = home({
      requisition: { ...home().requisition, status: 'Decision pending' },
      applications: [
        { id: 'c1', candidateId: null, code: 'C-0001', queue: 'Interview' },
        { id: 'c2', candidateId: null, code: 'C-0002', queue: 'Interview' },
      ],
      log: [log({ kind: 'Outcome', applicationId: 'c1', action: 'Proceed' })],
    });
    expect(statusAction(h)).toMatchObject({ action: 'CloseRequisition', enabled: true, note: 'No outcome recorded yet for C-0002.' });
  });

  it('offers nothing in other statuses', () => {
    expect(statusAction(home())).toBeNull();
    expect(statusAction(home({ requisition: { ...home().requisition, status: 'Closed' } }))).toBeNull();
  });

  it('refuses a stale page and asks the kernel otherwise', async () => {
    const transition = vi.fn<HomeDataSource['requisitionTransition']>(async () => ({ from: 'Interviewing', to: 'Decision pending' }));
    const data = (rowVersion: string): HomeDataSource => ({
      loadHome: async () => home(),
      loadAllRequisitions: async () => [],
      readRun: async () => ({ requestedAction: null, lastRun: null, rowVersion }),
      requestAction: async () => {},
      clearAction: async () => {},
      requisitionTransition: transition,
    });
    const seen: RunState = { requestedAction: null, lastRun: null, rowVersion: '5' };
    await expect(runStatusAction(data('6'), 'r1', seen, 'AllScorecardsIn', 'u1', '')).rejects.toBeInstanceOf(StaleRequisitionError);
    await runStatusAction(data('5'), 'r1', seen, 'AllScorecardsIn', 'u1', ' all in ');
    expect(transition).toHaveBeenCalledWith('r1', 'AllScorecardsIn', 'u1', 'all in');
  });
});

describe('aiActionStates', () => {
  const locked = { id: 'cv', table: 'ta_criteriaversion', version: 11, status: 'Locked', decidedAt: null, decidedById: null };
  const states = (over: Partial<HomeData>) => Object.fromEntries(aiActionStates(home(over)).map((s) => [s.action, s]));

  it('offers only extraction before there are criteria, as the primary', () => {
    const s = states({ criteria: null });
    expect(s['Extract criteria']).toMatchObject({ available: true, primary: true });
    expect(s['Run matching']).toMatchObject({ available: false, context: 'Not available · needs locked criteria.' });
  });

  it('greys out what is done, with the reason, and never makes it primary', () => {
    const s = states({
      criteria: locked,
      jd: { id: 'j', table: 'ta_jdversion', version: 2, status: 'Approved', decidedAt: null, decidedById: null },
      kit: { id: 'k', table: 'ta_interviewkit', version: 5, status: 'Proposed', decidedAt: null, decidedById: null },
      applications: [{ id: 'a', candidateId: null, code: 'C-1', queue: 'Unclear' }],
    });
    expect(s['Extract criteria']!.context).toBe('Not available · criteria v11 are locked.');
    expect(s['Optimize JD']).toMatchObject({ available: false, context: 'Not available · already approved (JD v2).' });
    expect(s['Build interview kit']).toMatchObject({ available: false, primary: false });
    expect(Object.values(s).filter((x) => x.primary)).toHaveLength(1);
  });

  it('stops every action at Decision', () => {
    expect(aiActionStates(home({ requisition: { ...home().requisition, status: 'Decision pending' } })).every((s) => !s.available && !s.primary)).toBe(true);
  });
});
