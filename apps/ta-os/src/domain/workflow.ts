import type { AiAction, ArtifactVersion, HomeData, Queue } from '../data/types';
import { formatDay, plural } from './format';
import { isRewrite, queueCounts, type AiActionState } from './home';

/** Where a step's page is. */
export type StepTab = 'jd' | 'criteria' | 'market' | 'queues' | 'kit';

/**
 * done: decided by a person (or, for screening, every candidate matched); waiting: an AI draft waits for a person's
 * decision; ready: the AI can start it now; blocked: it cannot start yet, and `summary` says why.
 */
export type StepState = 'done' | 'waiting' | 'ready' | 'blocked';

export type StepAction = { kind: 'ai'; action: AiAction; label: string } | { kind: 'open'; label: string };

/** Define the role is one process: the JD and the criteria drawn from it, in that order. */
export type Stage = 'Define the role' | 'Know the market' | 'Screen candidates';
const STAGE: Record<StepTab, Stage> = { jd: 'Define the role', criteria: 'Define the role', kit: 'Define the role', market: 'Know the market', queues: 'Screen candidates' };

export interface WorkflowStep {
  tab: StepTab;
  stage: Stage;
  title: string;
  state: StepState;
  /** What has happened, in one sentence a recruiter would say. */
  summary: string;
  /** A second line when it matters: what the lock left out, an older kit, the queues. */
  detail: string | null;
  queues?: { queue: Queue; count: number }[];
  /** The one thing to do next on this step, if any. */
  action: StepAction | null;
  /** The page's one primary action. */
  primary: boolean;
}

const by = (home: HomeData, a: ArtifactVersion) =>
  [a.decidedById && home.users[a.decidedById] ? `by ${home.users[a.decidedById]}` : null, a.decidedAt ? `on ${formatDay(a.decidedAt)}` : null].filter(Boolean).join(' ');
const drafted = (a: ArtifactVersion) => `v${a.version} drafted by AI${a.createdAt ? ` on ${formatDay(a.createdAt)}` : ''}`;
const why = (s: AiActionState | undefined) => (s ? s.context.replace(/^Not available · /, '').replace(/^./, (c) => c.toUpperCase()) : '');

/**
 * The hiring workflow as a recruiter walks it (ADR 0004, ADR 0010): Define the role (the job description and the
 * criteria drawn from it: the lock starts the JD rewrite), then the market brief and screening. Each step says where it stands and the one thing to do next: an AI action that drafts, or
 * the person's review that decides. Nothing goes live without that decision.
 */
export function workflowSteps(home: HomeData, ai: AiActionState[], leftOut: string[] = []): WorkflowStep[] {
  const { jd, criteria, brief, applications } = home;
  const state = (action: AiAction) => ai.find((a) => a.action === action);
  const aiStep = (action: AiAction, label: string): StepAction | null => (state(action)?.available ? { kind: 'ai', action, label } : null);
  const locked = criteria?.status === 'Locked';
  const steps: Omit<WorkflowStep, 'primary' | 'stage'>[] = [];

  // 1. Job description: the intake JD (v0 while its file is read, v1 after), then the AI rewrite from locked criteria.
  if (!jd) {
    steps.push({ tab: 'jd', title: 'Job description', state: 'blocked', summary: 'No job description yet. Add one; the criteria are drawn from it.', detail: null, action: { kind: 'open', label: 'Add JD' } });
  } else if (!isRewrite(jd)) {
    const optimize = aiStep('Optimize JD', 'Optimize JD');
    steps.push({
      tab: 'jd',
      title: 'Job description',
      state: optimize ? 'ready' : 'done',
      summary: `Original JD ${jd.version === 0 ? 'uploaded and being read' : jd.status === 'Approved' ? 'approved' : 'received'}${jd.createdAt ? ` on ${formatDay(jd.createdAt)}` : ''}.`,
      detail: optimize
        ? 'The AI can rewrite it from the locked criteria for a person to approve.'
        : locked
          ? null
          : 'Locking the criteria starts the JD rewrite. A person approves it.',
      action: optimize ?? { kind: 'open', label: 'View JD' },
    });
  } else if (jd.status === 'Approved') {
    steps.push({ tab: 'jd', title: 'Job description', state: 'done', summary: `v${jd.version} approved ${by(home, jd)}. It is the posting text.`, detail: null, action: { kind: 'open', label: 'View JD' } });
  } else {
    steps.push({ tab: 'jd', title: 'Job description', state: 'waiting', summary: `${drafted(jd)}, waiting for approval.`, detail: null, action: { kind: 'open', label: 'Review and approve' } });
  }

  // 2. Criteria, drawn from the JD and locked by the hiring manager.
  if (!criteria) {
    const extract = aiStep('Extract criteria', 'Extract criteria');
    steps.push({
      tab: 'criteria',
      title: 'Criteria',
      state: extract ? 'ready' : 'blocked',
      summary: extract ? 'Not started. The AI reads the JD and drafts testable criteria.' : why(state('Extract criteria')),
      detail: null,
      action: extract,
    });
  } else if (locked) {
    steps.push({
      tab: 'criteria',
      title: 'Criteria',
      state: 'done',
      // Locked with nobody named is the extraction flow's own lock (ADR 0020).
      summary: `v${criteria.version} locked ${criteria.decidedById ? by(home, criteria) : `automatically${criteria.decidedAt ? ` on ${formatDay(criteria.decidedAt)}` : ''}`}.`,
      detail: leftOut.length ? `${plural(leftOut.length, 'criterion', 'criteria')} left out of the lock: ${leftOut.map((t) => `"${t}"`).join(', ')}` : null,
      action: { kind: 'open', label: 'View criteria' },
    });
  } else {
    steps.push({ tab: 'criteria', title: 'Criteria', state: 'waiting', summary: `${drafted(criteria)}, waiting for the hiring manager to lock.`, detail: null, action: { kind: 'open', label: 'Review and lock' } });
  }

  // No interview kit step: interviewers give a recommendation and feedback, without a kit (ADR 0015).

  // 4. Market brief: advisory, acknowledged rather than approved.
  if (!brief) {
    const build = aiStep('Build market brief', 'Build market brief');
    steps.push({
      tab: 'market',
      title: 'Market research',
      state: build ? 'ready' : 'blocked',
      summary: build ? 'Not started. The AI researches pay and availability from the role, location and criterion names only.' : why(state('Build market brief')),
      detail: null,
      action: build,
    });
  } else if (brief.status === 'Proposed') {
    steps.push({ tab: 'market', title: 'Market research', state: 'waiting', summary: `${drafted(brief)}, waiting to be acknowledged.`, detail: null, action: { kind: 'open', label: 'Review research' } });
  } else {
    steps.push({
      tab: 'market',
      title: 'Market research',
      state: 'done',
      summary: `v${brief.version} ${(brief.status ?? 'acknowledged').toLowerCase()} ${by(home, brief)}. Advisory only.`,
      detail: null,
      action: aiStep('Build market brief', 'Refresh') ?? { kind: 'open', label: 'View research' },
    });
  }

  // 5. Screening: the AI sorts candidates into queues; people move them.
  const unmatched = applications.filter((c) => !c.queue || c.queue === 'Unscreened').length;
  const queues = queueCounts(applications).filter((q) => q.count > 0);
  if (!locked) {
    steps.push({ tab: 'queues', title: 'Screening', state: 'blocked', summary: 'Starts once the criteria are locked.', detail: null, action: null });
  } else if (applications.length === 0) {
    steps.push({ tab: 'queues', title: 'Screening', state: 'blocked', summary: 'No candidates yet. Add them on Candidates, or they arrive from the Inbox.', detail: null, action: null });
  } else {
    const match = unmatched > 0 ? aiStep('Run matching', 'Run matching') : null;
    steps.push({
      tab: 'queues',
      title: 'Screening',
      state: match ? 'ready' : 'done',
      summary: `${plural(applications.length, 'candidate')}${unmatched > 0 ? `, ${unmatched} not matched yet` : ', all matched'}.`,
      detail: null,
      queues,
      action: match ?? { kind: 'open', label: 'Open screening' },
    });
  }

  // One primary: the first decision waiting on a person, else the AI action most worth running.
  const wanted = ai.find((a) => a.primary)?.action;
  const first = steps.findIndex((s) => s.state === 'waiting');
  const primaryAt = first >= 0 ? first : steps.findIndex((s) => s.action?.kind === 'ai' && s.action.action === wanted);
  return steps.map((s, i) => ({ ...s, stage: STAGE[s.tab], primary: i === primaryAt }));
}

/** How a step's state reads, on Overview and the Role tab. */
export const STEP_STATE: Record<StepState, { chip: 'met' | 'partly' | 'stage' | 'neutral'; text: string }> = {
  done: { chip: 'met', text: 'Done' },
  waiting: { chip: 'partly', text: 'Needs your review' },
  ready: { chip: 'stage', text: 'Ready for AI' },
  blocked: { chip: 'neutral', text: 'Not yet' },
};

/** The Role tab's sections: the job description, the criteria and the market brief, in that order. */
export type RoleSection = 'jd' | 'criteria' | 'market';
export const ROLE_SECTIONS: readonly RoleSection[] = ['jd', 'criteria', 'market'];

/** The workflow steps the Role tab lists, one per section, in order. */
export function roleSteps(steps: WorkflowStep[]): (WorkflowStep & { tab: RoleSection })[] {
  return ROLE_SECTIONS.map((t) => steps.find((s) => s.tab === t)).filter((s): s is WorkflowStep & { tab: RoleSection } => !!s);
}

/** Where the Role tab opens: the first section waiting on a person, else the first the AI can start, else the JD. */
export function firstRoleSection(steps: WorkflowStep[]): RoleSection {
  const role = roleSteps(steps);
  return (role.find((s) => s.state === 'waiting') ?? role.find((s) => s.state === 'ready'))?.tab ?? 'jd';
}
