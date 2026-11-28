import { QUEUES, type HomeData } from '../data/types';
import { plural, readableTimes } from './format';
import type { PendingTarget } from './home';
import { stageOf } from './stages';
import { myScope } from './tasks';
import { decisions, splitWork, type Decision } from './work';

/**
 * The simulated assistant (ADR 0018): a stand-in for the TA OS assistant in Teams where that one cannot be published
 * yet. It answers three of the assistant's questions from the case file by the fixed rules below; no model writes an
 * answer, and it never answers a labour-market question. Set this to false once the assistant is in Teams: the page
 * and its top bar entry go.
 */
export const SIMULATED_ASSISTANT = true;

export type Intent =
  | { kind: 'pending'; code: string | null }
  | { kind: 'summary'; code: string | null }
  | { kind: 'new' }
  | { kind: 'market'; code: string | null }
  | { kind: 'unknown' };

/** The questions offered as buttons; each is answered from the case file. */
export const SUGGESTIONS = ['What is pending for me?', 'Show the open requisitions', 'Start a new requisition'] as const;

const MARKET = /\b(market|salary|salaries|pay|paid|earns?|compensation|talent|supply|demand|labou?r)\b/;
const NEW = /\b(new|start|open|create|raise)\b.*\b(requisition|req|role)\b/;
const PENDING = /\b(pending|waiting|decisions?|owe|to do|todo|my plate)\b/;
const SUMMARY = /\b(status|summary|summarise|summarize|requisitions?|where is|how is)\b/;

/** What a typed question asks for. Fixed rules, most specific first; anything else is unknown, never a guess. */
export function intentOf(text: string): Intent {
  const t = text.trim().toLowerCase();
  const m = /\breq[-\s]?(\d+)\b/.exec(t);
  const code = m ? `REQ-${m[1]}` : null;
  if (MARKET.test(t)) return { kind: 'market', code };
  if (PENDING.test(t)) return { kind: 'pending', code };
  if (!code && NEW.test(t)) return { kind: 'new' };
  if (code || SUMMARY.test(t)) return { kind: 'summary', code };
  return { kind: 'unknown' };
}

export interface ReplyLink {
  label: string;
  reqId: string;
  /** The page of the requisition to open; its Brief when absent. */
  target?: PendingTarget;
}

export interface Reply {
  title?: string;
  lines: string[];
  links: ReplyLink[];
  /** Offers the New requisition form. */
  action?: 'newRequisition';
  /** False when the answer is that only the assistant in Teams can do it. */
  live: boolean;
}

export interface AssistantContext {
  homes: HomeData[];
  viewerId: string | null;
  now: Date;
}

const label = (h: HomeData) => `${h.requisition.code} ${h.requisition.name}`;
const openLink = (h: HomeData): ReplyLink => ({ label: `Open ${h.requisition.code}`, reqId: h.requisition.id });
const due = (d: Decision) => (d.sla.kind === 'onTime' && d.sla.text !== 'New' && d.sla.text !== 'Today' ? `Waiting ${d.sla.text}` : d.sla.text);
const waitsOn = (d: Decision) => (d.blocker ? ` (waits on: ${d.blocker})` : '');

function notFound(code: string, open: HomeData[]): Reply {
  return {
    title: `I could not find ${code}`,
    lines: [open.length ? `Open requisitions: ${open.map((h) => h.requisition.code).join(', ')}` : 'There are no open requisitions.'],
    links: [],
    live: true,
  };
}

function pending(code: string | null, { homes, viewerId, now }: AssistantContext): Reply {
  const { open, scope } = myScope(homes, viewerId);
  if (code) {
    const h = homes.find((x) => x.requisition.code.toLowerCase() === code.toLowerCase());
    if (!h) return notFound(code.toUpperCase(), open);
    const all = decisions(h, now);
    const head = `${h.requisition.code} · ${h.requisition.name}`;
    return {
      title: all.length ? `${head}: ${plural(all.length, 'decision')} pending` : `${head}: nothing is waiting for a person`,
      lines: all.map((d) => `${d.assignee}: ${d.title}${waitsOn(d)} · ${due(d)}`),
      links: [openLink(h)],
      live: true,
    };
  }
  const work = splitWork(
    scope.flatMap((h) => decisions(h, now)),
    viewerId,
  );
  const others = work.waiting.flatMap((g) => g.decisions);
  const lines = work.actNow.map((d) => `${d.reqLabel}: ${d.title} · ${due(d)}`);
  if (others.length > 0) lines.push('Waiting on others:', ...others.map((d) => `${d.assignee}: ${d.title}${waitsOn(d)} · ${d.reqLabel}`));
  const ids = [...new Set([...work.actNow, ...others].map((d) => d.reqId))];
  return {
    title: work.actNow.length ? `Waiting on you: ${plural(work.actNow.length, 'decision')}` : 'Nothing is waiting on you',
    lines,
    links: ids.flatMap((id) => scope.filter((h) => h.requisition.id === id).map(openLink)),
    live: true,
  };
}

function summary(code: string | null, { homes, viewerId }: AssistantContext): Reply {
  const { open } = myScope(homes, viewerId);
  if (!code) {
    return {
      title: open.length ? plural(open.length, 'open requisition') : 'There are no open requisitions',
      lines: open.map((h) => `${label(h)} · ${stageOf(h.requisition.status)} · ${plural(h.applications.length, 'candidate')}`),
      links: open.map(openLink),
      live: true,
    };
  }
  const h = homes.find((x) => x.requisition.code.toLowerCase() === code.toLowerCase());
  if (!h) return notFound(code.toUpperCase(), open);
  const r = h.requisition;
  const person = (id: string | null) => (id && h.users[id]) || 'not set';
  const version = (name: string, v: HomeData['criteria']) => `${name}: ${v ? `v${v.version} ${v.status ?? ''}`.trim() : 'none yet'}`;
  // Candidates by queue, in the queues' own order: where each one is, never how they compare.
  const byQueue = QUEUES.map((q) => ({ q, codes: h.applications.filter((a) => a.queue === q).map((a) => a.code).sort() }))
    .filter((x) => x.codes.length > 0)
    .map((x) => `${x.q}: ${x.codes.join(', ')}`);
  return {
    title: `${r.code} · ${r.name}`,
    lines: [
      `Status: ${r.status ?? 'none'}`,
      `Hiring manager: ${person(r.hiringManagerId)} · Recruiter: ${person(r.recruiterId)}`,
      version('Criteria', h.criteria),
      version('Market brief', h.brief),
      `Candidates (${h.applications.length}):`,
      ...byQueue,
      `Last run: ${r.lastRun ? readableTimes(r.lastRun) : 'nothing yet'}`,
    ],
    links: [openLink(h)],
    live: true,
  };
}

function market(code: string | null, { homes }: AssistantContext): Reply {
  const h = code ? homes.find((x) => x.requisition.code.toLowerCase() === code.toLowerCase()) : undefined;
  const lines = [
    'Market research needs the TA OS assistant in Teams: it searches the web, and TA OS checks every figure against its source before it reaches the brief.',
    'That assistant is not published in this environment yet, so I cannot fetch or quote market data here.',
  ];
  if (h?.brief) lines.push(`${h.requisition.code} has market brief v${h.brief.version} (${h.brief.status ?? 'no status'}) from earlier research.`);
  return { title: 'This needs the Teams assistant', lines, links: h?.brief ? [{ label: 'Open market research', reqId: h.requisition.id, target: { kind: 'market' } }] : [], live: false };
}

/** The reply to one question, from the case file as it is now. */
export function answer(intent: Intent, context: AssistantContext): Reply {
  switch (intent.kind) {
    case 'pending':
      return pending(intent.code, context);
    case 'summary':
      return summary(intent.code, context);
    case 'new':
      return { title: 'New requisition', lines: ['The form takes the title, grade, location, people and the job description. Extract criteria starts once it is saved.'], links: [], action: 'newRequisition', live: true };
    case 'market':
      return market(intent.code, context);
    default:
      return {
        title: 'I can answer three things here',
        lines: ['What is pending, for you or on one requisition ("pending on REQ-1000").', 'The status of a requisition ("status of REQ-1000"), or the list of open ones.', 'Starting a new requisition.'],
        links: [],
        live: false,
      };
  }
}
