import type { DataPointRow, HomeData } from '../data/types';
import type { JdEdit } from './jd';
import { gradeLabel } from './requisitions';
import { decisions, SCREENED, type Decision } from './work';

/**
 * The requisition brief as the design shows it: the job description, the criteria and the market research, each
 * drafted by the AI and counted only when a person has approved, locked or acknowledged it. The requisition's stage is
 * unchanged underneath; the list shows this status instead of the stage.
 */

export type BriefStatus = 'Complete' | 'Criteria to lock' | 'JD to approve' | 'Research to acknowledge' | 'In progress' | 'Not started';

export function briefStatus(home: Pick<HomeData, 'jd' | 'criteria' | 'brief'>): BriefStatus {
  const { jd, criteria, brief } = home;
  if (!jd && !criteria && !brief) return 'Not started';
  // What waits on a person, in the order the steps are worked: the lock starts the JD rewrite.
  if (criteria?.status === 'Proposed') return 'Criteria to lock';
  if (jd?.status === 'Proposed') return 'JD to approve';
  if (brief?.status === 'Proposed') return 'Research to acknowledge';
  if (jd?.status === 'Approved' && criteria?.status === 'Locked' && brief?.status === 'Acknowledged') return 'Complete';
  return 'In progress';
}

/** The chip for a brief status: green when complete, amber when a person has to act, neutral otherwise. */
export function briefChip(status: BriefStatus): 'met' | 'partly' | 'neutral' {
  return status === 'Complete' ? 'met' : status === 'In progress' || status === 'Not started' ? 'neutral' : 'partly';
}

/** "2 new · 3 to screen · 5 in interview": the pipeline's columns as counts; null when nobody has applied. */
export function candidateSummary(home: Pick<HomeData, 'applications' | 'log'>): string | null {
  const decided = new Set(home.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
  const open = home.applications.filter((a) => !decided.has(a.id));
  const count = (test: (a: HomeData['applications'][number]) => boolean) => open.filter(test).length;
  const parts: [number, string][] = [
    [count((a) => !a.queue || a.queue === 'Unscreened'), 'new'],
    [count((a) => !!a.queue && SCREENED.includes(a.queue)), 'to screen'],
    [count((a) => a.queue === 'Interview'), 'in interview'],
    [count((a) => a.queue === 'Hold'), 'on hold'],
    [home.applications.length - open.length, 'with an outcome'],
  ];
  const text = parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`);
  return text.length ? text.join(' · ') : null;
}

export interface BriefListRow {
  id: string;
  code: string;
  name: string;
  /** "REQ-1000 · Senior · Toronto". */
  meta: string;
  closed: boolean;
  brief: BriefStatus;
  candidates: string | null;
  /** The one thing that happens next, and who has it; null when nothing waits. */
  next: { title: string; owner: string; mine: boolean } | null;
  /** The viewer is its hiring manager or recruiter, or on its hiring team. */
  mine: boolean;
  openedAt: string | null;
}

const has = (d: Decision, viewerId: string | null) => !!viewerId && (d.assigneeId === viewerId || d.teamIds.includes(viewerId));

/** One row per requisition for the list: brief status, candidates, the next step and its owner. Newest first. */
export function briefRows(homes: HomeData[], viewerId: string | null, now: Date): BriefListRow[] {
  return homes
    .map((h) => {
      const r = h.requisition;
      const all = decisions(h, now);
      // What can be done now comes before what is blocked; the viewer's own before others'.
      const rank = (d: Decision) => (d.blocker ? 2 : has(d, viewerId) ? 0 : 1);
      const d = [...all].sort((a, b) => rank(a) - rank(b))[0] ?? null;
      const more = d ? d.teamIds.filter((id) => id !== d.assigneeId).length : 0;
      const who = d ? (d.assigneeId === viewerId ? 'You' : d.assignee) : '';
      const team = [r.hiringManagerId, r.recruiterId, ...(h.team ?? []).map((m) => m.userId)];
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        meta: [r.code, r.atsId ? `ATS ${r.atsId}` : null, gradeLabel(r.level), r.location].filter(Boolean).join(' · '),
        closed: r.status === 'Closed',
        brief: briefStatus(h),
        candidates: candidateSummary(h),
        next: d ? { title: d.blocker ? `${d.title} (waiting: ${d.blocker})` : d.title, owner: more > 0 ? `${who} + ${more} more` : who, mine: has(d, viewerId) && !d.blocker } : null,
        mine: !!viewerId && team.includes(viewerId),
        openedAt: r.openedAt,
      };
    })
    .sort((a, b) => b.code.localeCompare(a.code, undefined, { numeric: true }));
}

export type BriefListFilter = 'Open' | 'Waiting on me' | 'Closed';

export function filterBriefRows(rows: BriefListRow[], show: BriefListFilter, search: string, mineOnly: boolean): BriefListRow[] {
  const q = search.trim().toLowerCase();
  return rows
    .filter((r) => (show === 'Closed' ? r.closed : show === 'Waiting on me' ? !r.closed && !!r.next?.mine : !r.closed))
    .filter((r) => !mineOnly || r.mine)
    .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q));
}

// The Brief page's three cards.

/** What the AI changed in a rewrite, as a few counted words: "4 compliance", "2 removed". Chip kinds carry the tone. */
export function editCounts(edits: JdEdit[]): { text: string; kind: 'compliance' | 'scope' | 'clarity' | 'notMet' | 'partly' }[] {
  const n = (test: (e: JdEdit) => boolean) => edits.filter(test).length;
  const all: [number, string, 'compliance' | 'scope' | 'clarity' | 'notMet' | 'partly'][] = [
    [n((e) => e.kind === 'note' && e.tag === 'Compliance'), 'compliance', 'compliance'],
    [n((e) => e.kind === 'note' && e.tag === 'Scope'), 'scope', 'scope'],
    [n((e) => e.kind === 'note' && e.tag === 'Clarity'), 'clarity', 'clarity'],
    [n((e) => e.kind === 'removed'), 'removed', 'notMet'],
    [n((e) => e.kind === 'rewritten'), 'rewritten', 'partly'],
  ];
  return all.filter(([count]) => count > 0).map(([count, word, kind]) => ({ text: `${count} ${word}`, kind }));
}

/** A market figure's label: the current app's "Scarcity" is the share of job postings that mention the skill. */
export function figureLabel(metric: string | null): string {
  return metric === 'Scarcity' ? 'In postings' : (metric ?? 'Figure');
}

const PAY = ['Average pay', 'Median pay', 'Pay range low', 'Pay range high', 'Pay p25', 'Pay p75'];

export interface MarketHighlights {
  /** At most two headline figures: pay, then open roles. */
  tiles: { label: string; value: string; source: string }[];
  /** How often each skill is asked for, as a share of postings, largest first. */
  skills: { name: string; percent: number; text: string }[];
  /** The skills shown are the requisition's must-haves (true) or every skill the research has (false). */
  mustHaveSkills: boolean;
}

/** The market card: a pay figure, open roles, and the share of postings that mention each skill. Figures only. */
export function marketHighlights(points: DataPointRow[], mustHaves: string[], format: (p: DataPointRow) => string, day: (iso: string | null) => string): MarketHighlights {
  const source = (p: DataPointRow) => [p.sourceName, p.asOf ? day(p.asOf) : null].filter(Boolean).join(' · ');
  const pay = PAY.map((m) => points.find((p) => p.metric === m && p.value !== null)).find(Boolean);
  const roles = points.find((p) => p.metric === 'Open roles' && p.value !== null);
  const tiles = [
    pay ? { label: pay.metric!, value: format(pay), source: source(pay) } : null,
    roles ? { label: roles.location ? `Open roles, ${roles.location}` : 'Open roles', value: format(roles), source: source(roles) } : null,
  ].filter((t): t is MarketHighlights['tiles'][number] => !!t);
  const postings = points
    .filter((p) => p.metric === 'Scarcity' && p.value !== null && !!p.skill)
    .map((p) => ({ name: p.skill!, percent: Math.max(0, Math.min(100, p.value!)), text: format(p) }))
    .sort((a, b) => b.percent - a.percent);
  const wanted = mustHaves.map((m) => m.toLowerCase());
  const mine = postings.filter((s) => wanted.some((m) => m.includes(s.name.toLowerCase())));
  return { tiles, skills: (mine.length ? mine : postings).slice(0, 6), mustHaveSkills: mine.length > 0 };
}
