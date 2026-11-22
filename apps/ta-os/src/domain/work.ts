import type { HomeData, Queue } from '../data/types';
import { codeList, daysSince, formatDay, formatDue, plural } from './format';
import type { PendingTarget } from './home';
import { stageOf, type Stage } from './stages';
import { hasRole, teamIds } from './team';

/** Every decision a person owes, by type. Keep in step with flow_pending in provision/10_agent.py. */
export type DecisionType = 'ApproveJD' | 'LockCriteria' | 'AcknowledgeBrief' | 'MoveScreened' | 'PublishKit' | 'RecordOutcome';

/** Days a decision may wait before it is overdue. Due soon on its last day. Decisions carry no due date, so this is the rule. */
export const SLA_DAYS: Record<DecisionType, number> = {
  ApproveJD: 2,
  LockCriteria: 2,
  AcknowledgeBrief: 2,
  MoveScreened: 2,
  PublishKit: 2,
  RecordOutcome: 3,
};

export type SlaKind = 'onTime' | 'dueSoon' | 'overdue';
export interface Sla {
  kind: SlaKind;
  text: string;
}

/** Neutral with its age until the last day, then "Due today", then "Overdue · n days". Age alone is not a signal. */
export function sla(ageDays: number | null, limit: number): Sla {
  if (ageDays === null) return { kind: 'onTime', text: 'New' };
  if (ageDays > limit) return { kind: 'overdue', text: `Overdue · ${plural(ageDays - limit, 'day')}` };
  if (ageDays === limit) return { kind: 'dueSoon', text: 'Due today' };
  return { kind: 'onTime', text: ageDays === 0 ? 'Today' : plural(ageDays, 'day') };
}

export type Role = 'Hiring manager' | 'Recruiter';

export interface Decision {
  reqId: string;
  /** "REQ-1000 Senior data engineer". */
  reqLabel: string;
  stage: Stage;
  type: DecisionType;
  /** Verb and object: what the person will do. */
  title: string;
  /** Which candidates or version, and anything worth knowing before opening it. */
  scope: string;
  /** What it waits on first; a blocked decision cannot be made yet. */
  blocker: string | null;
  target: PendingTarget;
  /** The verb on the button when the viewer can act. */
  verb: string;
  role: Role;
  /** The primary person in the role: their card, their reminder. */
  assigneeId: string | null;
  assignee: string;
  /** Others on the hiring team in the role (ADR 0006): it is theirs to act on in the app too. */
  teamIds: string[];
  ageDays: number | null;
  sla: Sla;
}

/** Screened and waiting for a recruiter to move them to Interview or Hold. */
export const SCREENED: readonly Queue[] = ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'];

/** Interview candidates with no outcome yet. */
export function awaitingOutcome(home: HomeData): HomeData['applications'] {
  const decided = new Set(home.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
  return home.applications.filter((c) => c.queue === 'Interview' && !decided.has(c.id));
}

/** Scorecards for a candidate, and whether every one is in. */
export function scorecardsFor(home: HomeData, applicationId: string) {
  const cards = home.cards.filter((c) => c.applicationId === applicationId);
  // Interviews (ADR 0011) count like scorecards: every one not cancelled needs its feedback.
  const interviews = (home.interviews ?? []).filter((v) => v.applicationId === applicationId && v.status !== 'Cancelled');
  const total = cards.length + interviews.length;
  return { cards, ready: total > 0 && cards.every((c) => c.submitted) && interviews.every((v) => v.status === 'Feedback submitted') };
}

/** The newest published kit version, which every in-flight scorecard should be on. */
export function publishedKitVersion(home: HomeData): number | null {
  return home.kit?.status === 'Published' ? home.kit.version : null;
}

/** Everything waiting on a person for one requisition, oldest first. */
export function decisions(home: HomeData, now: Date): Decision[] {
  const r = home.requisition;
  const name = (id: string | null) => (id && home.users[id]) || null;
  const hm = {
    id: r.hiringManagerId ?? r.ownerId,
    name: name(r.hiringManagerId) ?? name(r.ownerId) ?? 'The hiring manager',
    role: 'Hiring manager' as const,
    teamIds: teamIds(home, 'Hiring manager'),
  };
  const rec = { id: r.recruiterId ?? r.ownerId, name: name(r.recruiterId) ?? name(r.ownerId) ?? 'The recruiter', role: 'Recruiter' as const, teamIds: teamIds(home, 'Recruiter') };
  const base = { reqId: r.id, reqLabel: `${r.code} ${r.name}`, stage: stageOf(r.status) };
  const out: Decision[] = [];
  const push = (
    type: DecisionType,
    who: typeof hm | typeof rec,
    d: { title: string; scope: string; target: PendingTarget; verb: string; since: (string | null | undefined)[]; blocker?: string | null },
  ) => {
    const ages = d.since.map((s) => daysSince(s, now)).filter((x): x is number => x !== null);
    const ageDays = ages.length ? Math.max(...ages) : null;
    out.push({
      ...base,
      type,
      title: d.title,
      scope: d.scope,
      blocker: d.blocker ?? null,
      target: d.target,
      verb: d.verb,
      role: who.role,
      assigneeId: who.id,
      assignee: who.name,
      teamIds: who.teamIds,
      ageDays,
      sla: sla(ageDays, SLA_DAYS[type]),
    });
  };
  const drafted = (at: string | null | undefined) => (at ? `AI draft ${formatDay(at)}` : 'AI draft');

  if (home.jd?.status === 'Proposed') {
    push('ApproveJD', hm, {
      title: `Approve JD v${home.jd.version}`,
      scope: `${drafted(home.jd.createdAt)} · approving makes it the posting text`,
      target: { kind: 'jd' },
      verb: 'Review JD',
      since: [home.jd.createdAt],
    });
  }
  if (home.criteria?.status === 'Proposed') {
    push('LockCriteria', hm, {
      title: `Lock criteria v${home.criteria.version}`,
      scope: `${drafted(home.criteria.createdAt)} · screening waits for the lock`,
      target: { kind: 'criteria' },
      verb: 'Review criteria',
      since: [home.criteria.createdAt],
    });
  }
  if (home.brief?.status === 'Proposed') {
    push('AcknowledgeBrief', rec, {
      title: `Acknowledge market brief v${home.brief.version}`,
      scope: `${drafted(home.brief.createdAt)} · advisory only, decides nothing about candidates`,
      target: { kind: 'market' },
      verb: 'Review brief',
      since: [home.brief.createdAt],
    });
  }
  const screened = home.applications.filter((c) => c.queue && SCREENED.includes(c.queue));
  if (screened.length > 0) {
    const byQueue = SCREENED.map((q) => ({ q, n: screened.filter((c) => c.queue === q).length }))
      .filter((x) => x.n > 0)
      .map((x) => `${x.n} ${x.q}`)
      .join(', ');
    push('MoveScreened', rec, {
      title: `Move ${plural(screened.length, 'screened candidate')} to Interview or Hold`,
      scope: `${codeList(screened.map((c) => c.code))} · ${byQueue}`,
      target: { kind: 'queues' },
      verb: 'Open screening',
      since: screened.map((c) => c.since),
    });
  }
  if (home.kit?.status === 'Proposed') {
    push('PublishKit', hm, {
      title: `Publish interview kit v${home.kit.version}`,
      scope: `${drafted(home.kit.createdAt)} · interviewers get it once published`,
      target: { kind: 'kit' },
      verb: 'Review kit',
      since: [home.kit.createdAt],
    });
  }

  const awaiting = awaitingOutcome(home);
  const ready = awaiting.filter((c) => scorecardsFor(home, c.id).ready);
  const blocked = awaiting.filter((c) => !scorecardsFor(home, c.id).ready);
  if (ready.length > 0) {
    push('RecordOutcome', hm, {
      title: `Record outcome for ${codeList(ready.map((c) => c.code))}`,
      scope: `All feedback is in for ${ready.length === 1 ? 'this candidate' : 'these candidates'}`,
      target: { kind: 'ratings' },
      verb: 'Open interviews',
      since: ready.map((c) => c.since),
    });
  }
  if (blocked.length > 0) {
    push('RecordOutcome', hm, {
      title: `Record outcome for ${codeList(blocked.map((c) => c.code))}`,
      scope: ready.length > 0 ? `${codeList(ready.map((c) => c.code))} already has all feedback in` : 'Unlocks once the feedback is in',
      blocker: outcomeBlocker(home, blocked.map((c) => c.id)),
      target: { kind: 'ratings' },
      verb: 'Open interviews',
      since: blocked.map((c) => c.since),
    });
  }
  return out.sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1));
}

/** "5 scorecards still pending from Panel 1 · earliest due Mon, Nov 10 · 1 interviewer still on kit v4". */
export function outcomeBlocker(home: HomeData, candidateIds: string[]): string {
  const cards = home.cards.filter((c) => c.applicationId && candidateIds.includes(c.applicationId));
  const pending = cards.filter((c) => !c.submitted);
  const without = candidateIds.filter((id) => !cards.some((c) => c.applicationId === id));
  const parts: string[] = [];
  if (pending.length > 0) {
    const who = [...new Set(pending.map((c) => (c.interviewerId && home.users[c.interviewerId]) || 'an interviewer'))];
    parts.push(`${plural(pending.length, 'scorecard')} still pending from ${who.join(', ')}`);
    const due = pending.map((c) => c.dueAt).filter((d): d is string => !!d).sort()[0];
    if (due) parts.push(`earliest due ${formatDue(due)}`);
  }
  const waiting = (home.interviews ?? []).filter((v) => candidateIds.includes(v.applicationId) && v.status === 'Scheduled');
  if (waiting.length > 0) {
    const who = [...new Set(waiting.map((v) => (v.interviewerId && home.users[v.interviewerId]) || 'an interviewer'))];
    parts.push(`${plural(waiting.length, 'interview')} waiting for feedback from ${who.join(', ')}`);
  }
  const planned = new Set((home.interviews ?? []).filter((v) => v.status !== 'Cancelled').map((v) => v.applicationId));
  const noOne = without.filter((id) => !planned.has(id));
  if (noOne.length > 0) parts.push(`${plural(noOne.length, 'candidate')} without an interviewer`);
  const kit = publishedKitVersion(home);
  const older = kit === null ? [] : pending.filter((c) => c.kitVersion !== null && c.kitVersion < kit);
  if (older.length > 0) parts.push(`${plural(older.length, 'interviewer')} still on kit v${older[0]!.kitVersion}`);
  return parts.join(' · ') || 'Waiting on feedback';
}

export interface WaitingGroup {
  reqId: string;
  reqLabel: string;
  stage: Stage;
  decisions: Decision[];
  /** The oldest decision's age and SLA. */
  sla: Sla;
  ageDays: number | null;
}

export interface Work {
  /** Decisions only the viewer can make now, oldest first. */
  actNow: Decision[];
  /** Everything else, by requisition, oldest group first. */
  waiting: WaitingGroup[];
}

/** Splits decisions into what the viewer can act on now and what waits on someone else or on something else. */
export function splitWork(all: Decision[], viewerId: string | null): Work {
  const actNow = all.filter((d) => !d.blocker && !!viewerId && (d.assigneeId === viewerId || d.teamIds.includes(viewerId))).sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1));
  const groups = new Map<string, WaitingGroup>();
  for (const d of all.filter((x) => !actNow.includes(x))) {
    const g = groups.get(d.reqId) ?? { reqId: d.reqId, reqLabel: d.reqLabel, stage: d.stage, decisions: [], sla: d.sla, ageDays: d.ageDays };
    g.decisions.push(d);
    if ((d.ageDays ?? -1) > (g.ageDays ?? -1)) Object.assign(g, { ageDays: d.ageDays, sla: d.sla });
    groups.set(d.reqId, g);
  }
  return { actNow, waiting: [...groups.values()].sort((a, b) => (b.ageDays ?? -1) - (a.ageDays ?? -1)) };
}

/** The viewer's roles on one requisition. Labels for the screen, not permissions (CLAUDE.md: access control is phase 2). */
export function rolesOn(home: HomeData, viewerId: string | null): { hiringManager: boolean; recruiter: boolean; interviewer: boolean } {
  return {
    hiringManager: hasRole(home, viewerId, 'Hiring manager'),
    recruiter: hasRole(home, viewerId, 'Recruiter'),
    interviewer: !!viewerId && home.cards.some((c) => c.interviewerId === viewerId),
  };
}

/** "Hiring manager · Recruiter" across every open requisition, for "Viewing as". */
export function roleLabel(homes: HomeData[], viewerId: string | null): string {
  const roles = homes.map((h) => rolesOn(h, viewerId));
  const out = [
    roles.some((r) => r.recruiter) && 'Recruiter',
    roles.some((r) => r.hiringManager) && 'Hiring manager',
    roles.some((r) => r.interviewer) && 'Interviewer',
  ].filter(Boolean);
  return out.length ? out.join(' · ') : 'Viewer';
}
