import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { aiActionStates } from './home';
import { firstRoleSection, roleSteps, workflowSteps, type WorkflowStep } from './workflow';

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1019', name: 'Azure Cloud Engineer', status: 'Draft', level: 'Senior', location: 'Toronto',
    hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: '2026-11-20T10:00:00Z', requestedAction: null, lastRun: null, rowVersion: '1',
  },
  jd: { id: 'j0', table: 'ta_jdversion', version: 0, status: null, decidedAt: null, decidedById: null, createdAt: '2026-11-20T16:41:00Z' },
  criteria: null,
  brief: null,
  kit: null,
  applications: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1' },
  ...over,
});
const steps = (h: HomeData) => workflowSteps(h, aiActionStates(h));

describe('workflowSteps', () => {
  it('starts with Define the role (JD, criteria, kit), offers criteria as the one next step; the rest wait for the lock', () => {
    const s = steps(home());
    expect(s.map((x) => [x.stage, x.title, x.state])).toEqual([
      ['Define the role', 'Job description', 'done'],
      ['Define the role', 'Criteria', 'ready'],
      ['Define the role', 'Interview questions', 'blocked'],
      ['Know the market', 'Market brief', 'blocked'],
      ['Screen candidates', 'Screening', 'blocked'],
    ]);
    expect(s[0]!.summary).toMatch(/^Original JD uploaded and being read on /);
    expect(s[0]!.detail).toBe('Locking the criteria starts the rest: the AI builds the interview kit, then rewrites the JD. A person approves each.');
    expect(s[1]).toMatchObject({ action: { kind: 'ai', action: 'Extract criteria' }, primary: true });
    expect(s[2]!.summary).toBe('Built by the AI as soon as the criteria are locked.');
    expect(s[4]!.summary).toBe('Starts once the criteria are locked.');
    expect(s.filter((x) => x.primary)).toHaveLength(1);
  });

  it('puts a draft waiting on a person ahead of any AI run', () => {
    const s = steps(home({ criteria: { id: 'c1', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null } }));
    expect(s[1]).toMatchObject({ state: 'waiting', summary: 'v1 drafted by AI, waiting for the hiring manager to lock.', action: { kind: 'open', label: 'Review and lock' }, primary: true });
  });

  it('says who decided and when, and offers the JD rewrite once criteria are locked', () => {
    const locked = { id: 'c2', table: 'ta_criteriaversion', version: 2, status: 'Locked', decidedAt: '2026-11-08T17:15:00Z', decidedById: 'hm' };
    const s = steps(home({ jd: { id: 'j1', table: 'ta_jdversion', version: 1, status: null, decidedAt: null, decidedById: null }, criteria: locked }));
    expect(s[1]!.summary).toMatch(/^v2 locked by Hiring Manager 1 on /);
    expect(s[0]).toMatchObject({ state: 'ready', action: { kind: 'ai', action: 'Optimize JD' } });
    expect(s[4]!.summary).toBe('No candidates yet. Add them on Candidates, or they arrive from the Inbox.');
  });

  it('shows screening as candidates and queues, with matching while some are unmatched', () => {
    const locked = { id: 'c2', table: 'ta_criteriaversion', version: 2, status: 'Locked', decidedAt: null, decidedById: null };
    const s = steps(
      home({
        status: undefined,
        criteria: locked,
        applications: [
          { id: 'a1', candidateId: null, code: 'C-1', queue: 'Unscreened', since: null },
          { id: 'a2', candidateId: null, code: 'C-2', queue: 'Interview', since: null },
        ],
      } as Partial<HomeData>),
    );
    expect(s[4]).toMatchObject({ state: 'ready', summary: '2 candidates, 1 not matched yet.', action: { kind: 'ai', action: 'Run matching' } });
    expect(s[4]!.queues!.map((q) => q.queue)).toEqual(['Unscreened', 'Interview']);
  });

  it("goes by the JD's kind, not its number: an uploaded JD numbered v2 is still the original, and Optimize JD is offered", () => {
    const locked = { id: 'c1', table: 'ta_criteriaversion', version: 1, status: 'Locked', decidedAt: null, decidedById: null };
    const h = home({ jd: { id: 'j2', table: 'ta_jdversion', version: 2, status: null, decidedAt: null, decidedById: null, kind: 'Original' }, criteria: locked });
    const s = steps(h);
    expect(s[0]).toMatchObject({ state: 'ready', action: { kind: 'ai', action: 'Optimize JD' } });
    expect(s[0]!.summary).toMatch(/^Original JD received/);
    const rewrite = steps(home({ jd: { id: 'j3', table: 'ta_jdversion', version: 3, status: 'Proposed', decidedAt: null, decidedById: null, kind: 'Optimized' }, criteria: locked }));
    expect(rewrite[0]).toMatchObject({ state: 'waiting', action: { kind: 'open', label: 'Review and approve' } });
  });
});

describe('Role tab', () => {
  const step = (tab: WorkflowStep['tab'], state: WorkflowStep['state']): WorkflowStep => ({
    tab, stage: 'Define the role', title: tab, state, summary: '', detail: null, action: null, primary: false,
  });

  it('lists the job description, the criteria and the market brief, in that order, and not the kit', () => {
    const steps = [step('market', 'done'), step('kit', 'ready'), step('criteria', 'done'), step('jd', 'done')];
    expect(roleSteps(steps).map((s) => s.tab)).toEqual(['jd', 'criteria', 'market']);
  });

  it('opens on what waits for a person, then what the AI can start, else the job description', () => {
    expect(firstRoleSection([step('jd', 'done'), step('criteria', 'ready'), step('market', 'waiting')])).toBe('market');
    expect(firstRoleSection([step('jd', 'done'), step('criteria', 'ready'), step('market', 'blocked')])).toBe('criteria');
    expect(firstRoleSection([step('jd', 'done'), step('criteria', 'done'), step('market', 'done')])).toBe('jd');
  });
});
