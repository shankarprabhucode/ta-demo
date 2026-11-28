import { QUEUES, type HomeData } from '../data/types';
import { plural, readableTimes } from './format';
import type { PendingTarget } from './home';
import { stageOf } from './stages';
import { myScope } from './tasks';
import { decisions, splitWork, type Decision } from './work';

/**
 * The in-app assistant (ADR 0018): a chat in the app that stands in for the TA OS assistant in Teams where that one
 * cannot be published yet. An AI Builder prompt writes each answer from the case file facts built here (factsFor);
 * when the prompt cannot run, the fixed rules below (intentOf, answer) answer three of the questions without it. It
 * reads only, and it never answers a labour-market question. Set this to false once the assistant is in Teams: the
 * chat button and its panel go.
 */
export const IN_APP_ASSISTANT = true;

/** The AI Builder prompt the answers come from; shown on each AI answer. */
export const ASSISTANT_PROMPT = 'TA Assistant answer v1';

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
  /** Who wrote it: the AI Builder prompt, or the fixed rules when the prompt could not run. */
  source?: 'ai' | 'rules';
  /** An AI answer's text as the prompt wrote it, people still as tokens: what goes back as history. */
  sent?: string;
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

// The AI answer.

/** What the prompt is given, and what turns its answer back into names and links. */
export interface Facts {
  /** The `facts_json` input: open requisitions with people as tokens and candidates as codes. */
  json: string;
  /** Token to display name: "[P1]" is the viewer when there is one. */
  people: Map<string, string>;
  /** Requisition code to id, for the links. */
  reqIds: Map<string, string>;
  /** Replaces the names of the people in the facts with their tokens, in a question or an earlier turn. */
  mask: (text: string) => string;
}

/** Requisitions sent to the prompt: the open ones, newest first when there are more. */
const FACTS_LIMIT = 30;
const HISTORY_TURNS = 6;

/**
 * The case file as the prompt reads it. People are tokens ([P1]), never names: the names are put back in the app.
 * Candidates are codes under their queue. Nothing here scores, rates or ranks, and no resume text is included.
 */
export function factsFor({ homes, viewerId, now }: AssistantContext): Facts {
  const open = myScope(homes, viewerId).open.slice(0, FACTS_LIMIT);
  const tokens = new Map<string, string>();
  const people = new Map<string, string>();
  const token = (id: string | null | undefined, name?: string | null): string => {
    if (!id) return 'not set';
    let t = tokens.get(id);
    if (!t) {
      t = `[P${tokens.size + 1}]`;
      tokens.set(id, t);
      people.set(t, name || 'someone');
    } else if (name && people.get(t) === 'someone') people.set(t, name);
    return t;
  };
  const nameOf = (id: string) => open.map((h) => h.users[id]).find(Boolean) ?? null;
  if (viewerId) token(viewerId, nameOf(viewerId));
  for (const h of open) for (const [id, name] of Object.entries(h.users)) token(id, name);
  // A name inside free text (what an outcome waits on, the last run) becomes its token too; longest names first.
  const byLength = [...tokens].map(([id, t]) => ({ name: people.get(t)!, t, id })).filter((p) => p.name !== 'someone').sort((a, b) => b.name.length - a.name.length);
  const mask = (text: string) => byLength.reduce((out, p) => out.split(p.name).join(p.t), text);
  const version = (v: HomeData['criteria']) => (v ? `v${v.version} ${v.status ?? ''}`.trim() : 'none yet');
  const requisitions = open.map((h) => {
    const r = h.requisition;
    return {
      code: r.code,
      title: r.name,
      status: r.status ?? 'none',
      stage: stageOf(r.status),
      grade: r.level ?? '',
      location: r.location ?? '',
      hiring_manager: token(r.hiringManagerId),
      recruiter: token(r.recruiterId),
      job_description: version(h.jd),
      criteria: version(h.criteria),
      market_brief: version(h.brief),
      candidates: Object.fromEntries(QUEUES.map((q) => [q, h.applications.filter((a) => a.queue === q).map((a) => a.code).sort()] as const).filter(([, codes]) => codes.length > 0)),
      pending: decisions(h, now).map((d) => ({ who: token(d.assigneeId), what: d.title, waits_on: d.blocker ? mask(d.blocker) : '', days: d.ageDays ?? 0 })),
      last_run: r.lastRun ? mask(readableTimes(r.lastRun)) : '',
    };
  });
  return {
    json: JSON.stringify({ today: now.toISOString().slice(0, 10), viewer: viewerId ? token(viewerId) : 'not known', requisitions }),
    people,
    reqIds: new Map(open.map((h) => [h.requisition.code.toUpperCase(), h.requisition.id])),
    mask,
  };
}

/** The `history_json` input: the last turns, with names as tokens. */
export function historyFor(turns: { from: 'you' | 'assistant'; text: string }[], mask: (text: string) => string = (t) => t): string {
  return JSON.stringify(turns.slice(-HISTORY_TURNS).map((t) => ({ from: t.from, text: mask(t.text) })));
}

const KINDS = ['answer', 'needs_teams', 'unknown'];
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((v) => typeof v === 'string');

/**
 * The prompt's JSON as a reply: names put back, and links only to requisitions that are in the facts. Null when it is
 * not the agreed shape (schemas/assistant-answer.v1.json), so the chat falls back to the fixed rules.
 */
export function fromAi(raw: string, facts: Facts): Reply | null {
  let out: { kind?: unknown; title?: unknown; lines?: unknown; requisitions?: unknown; new_requisition?: unknown };
  try {
    out = JSON.parse(raw) as typeof out;
  } catch {
    return null;
  }
  if (!out || typeof out !== 'object') return null;
  if (typeof out.kind !== 'string' || !KINDS.includes(out.kind) || typeof out.title !== 'string' || !strings(out.lines) || !strings(out.requisitions) || typeof out.new_requisition !== 'boolean') return null;
  const lines = out.lines.map((l) => l.trim()).filter(Boolean).slice(0, 12);
  const title = out.title.trim();
  if (!title && lines.length === 0) return null;
  const named = (text: string) => text.replace(/\[P\d+\]/g, (t) => facts.people.get(t) ?? 'someone');
  const codes = [...new Set(out.requisitions.map((c) => c.trim().toUpperCase()))].filter((c) => facts.reqIds.has(c)).slice(0, 5);
  return {
    title: title ? named(title) : undefined,
    lines: lines.map(named),
    links: codes.map((c) => ({ label: `Open ${c}`, reqId: facts.reqIds.get(c)! })),
    action: out.new_requisition ? 'newRequisition' : undefined,
    live: out.kind === 'answer',
    source: 'ai',
    sent: [title, ...lines].filter(Boolean).join('\n'),
  };
}
