import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { answer, factsFor, fromAi, historyFor, intentOf } from './assistant';

// Midday, so the local date is the same in every time zone the tests run in.
const now = new Date('2026-11-25T12:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: { id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Screening', level: 'C2', location: 'Toronto', hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: ago(20), requestedAction: null, lastRun: null, rowVersion: '1' },
  jd: null,
  criteria: { id: 'k1', table: 'ta_criteriaversion', version: 2, status: 'Locked', decidedAt: ago(8), decidedById: 'hm', createdAt: ago(10) },
  brief: { id: 'b1', table: 'ta_marketbrief', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: ago(5) },
  kit: null,
  applications: [
    { id: 'c1', candidateId: 'p1', code: 'C-1001', queue: 'Interview', since: ago(6) },
    { id: 'c2', candidateId: 'p2', code: 'C-1002', queue: 'Unclear', since: ago(4) },
    { id: 'c3', candidateId: 'p3', code: 'C-1003', queue: 'Unclear', since: ago(1) },
  ],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  interviews: [],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1' },
  ...over,
});
const other = home({
  requisition: { id: 'r2', code: 'REQ-1001', name: 'Cloud architect', status: 'Criteria review', level: null, location: null, hiringManagerId: 'hm2', recruiterId: 'rec2', ownerId: 'hm2', openedAt: ago(3), requestedAction: null, lastRun: null, rowVersion: '1' },
  criteria: { id: 'k2', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: ago(2) },
  brief: null,
  applications: [],
  users: { hm2: 'Hiring Manager 2', rec2: 'Recruiter 2' },
});
const context = { homes: [home(), other], viewerId: 'rec', now };

describe('what the question asks for', () => {
  it('reads the requisition code however it is typed', () => {
    expect(intentOf('Status of REQ-1000')).toEqual({ kind: 'summary', code: 'REQ-1000' });
    expect(intentOf('where is req 1000?')).toEqual({ kind: 'summary', code: 'REQ-1000' });
    expect(intentOf('REQ1000')).toEqual({ kind: 'summary', code: 'REQ-1000' });
  });

  it('tells pending decisions, a summary, a new requisition and market research apart', () => {
    expect(intentOf('What is pending for me?')).toEqual({ kind: 'pending', code: null });
    expect(intentOf('pending decisions on REQ-1001')).toEqual({ kind: 'pending', code: 'REQ-1001' });
    expect(intentOf('Show me the requisitions')).toEqual({ kind: 'summary', code: null });
    expect(intentOf('Start a new requisition')).toEqual({ kind: 'new' });
    expect(intentOf('What is the market like for REQ-1000?')).toEqual({ kind: 'market', code: 'REQ-1000' });
    expect(intentOf('What does a data engineer earn in Toronto?')).toEqual({ kind: 'market', code: null });
    // Starting the research is an action in the app; asking about the market is not.
    expect(intentOf('Fetch market data for REQ-1000')).toEqual({ kind: 'fetch', code: 'REQ-1000' });
    expect(intentOf('refresh the market research on req 1001')).toEqual({ kind: 'fetch', code: 'REQ-1001' });
  });

  it('does not guess at anything else', () => {
    expect(intentOf('Who is the best candidate?')).toEqual({ kind: 'unknown' });
    expect(intentOf('   ')).toEqual({ kind: 'unknown' });
  });
});

describe('the answers', () => {
  it("lists the viewer's own decisions and what waits on others, with a link to each requisition", () => {
    const reply = answer({ kind: 'pending', code: null }, context);
    expect(reply.live).toBe(true);
    expect(reply.title).toBe('Waiting on you: 2 decisions');
    expect(reply.lines[0]).toContain('REQ-1000 Senior data engineer: Acknowledge market research v1');
    expect(reply.lines[1]).toContain('Screen 2 candidates');
    expect(reply.links).toEqual([{ label: 'Open REQ-1000', reqId: 'r1' }]);
  });

  it('says so when nothing waits on the viewer, and what waits on other people', () => {
    const reply = answer({ kind: 'pending', code: null }, { ...context, homes: [other], viewerId: 'rec2' });
    expect(reply.title).toBe('Nothing is waiting on you');
    expect(reply.lines).toEqual(['Waiting on others:', 'Hiring Manager 2: Lock criteria v1 · REQ-1001 Cloud architect']);
  });

  it('lists every decision on one requisition with who owes it', () => {
    const reply = answer({ kind: 'pending', code: 'req-1001' }, context);
    expect(reply.title).toBe('REQ-1001 · Cloud architect: 1 decision pending');
    expect(reply.lines).toEqual(['Hiring Manager 2: Lock criteria v1 · Due today']);
    expect(reply.links).toEqual([{ label: 'Open REQ-1001', reqId: 'r2' }]);
  });

  it('summarises a requisition: status, people, versions and candidates by queue, never a score', () => {
    const reply = answer({ kind: 'summary', code: 'REQ-1000' }, context);
    expect(reply.title).toBe('REQ-1000 · Senior data engineer');
    expect(reply.lines).toEqual([
      'Status: Screening',
      'Hiring manager: Hiring Manager 1 · Recruiter: Recruiter 1',
      'Criteria: v2 Locked',
      'Market brief: v1 Proposed',
      'Candidates (3):',
      'Unclear: C-1002, C-1003',
      'Interview: C-1001',
      'Last run: nothing yet',
      'Progress: Ready for review',
    ]);
    expect(reply.links).toEqual([{ label: 'Open REQ-1000', reqId: 'r1' }]);
  });

  it('lists the open requisitions when none is named', () => {
    const reply = answer({ kind: 'summary', code: null }, context);
    expect(reply.title).toBe('2 open requisitions');
    expect(reply.lines).toEqual(['REQ-1000 Senior data engineer · Screening · 3 candidates', 'REQ-1001 Cloud architect · Criteria · 0 candidates']);
    expect(reply.links.map((l) => l.reqId)).toEqual(['r1', 'r2']);
  });

  it('names the open requisitions when the code is not one of them', () => {
    const reply = answer({ kind: 'summary', code: 'REQ-9999' }, context);
    expect(reply.title).toBe('I could not find REQ-9999');
    expect(reply.lines[0]).toBe('Open requisitions: REQ-1000, REQ-1001');
  });

  it('offers an empty draft for a new requisition, and the form', () => {
    expect(answer({ kind: 'new' }, context)).toMatchObject({ live: true, action: 'newRequisition', draft: { title: '', grade: '', location: '' } });
  });

  it('asks for one click before market research starts, and says why when it cannot', () => {
    const ok = answer({ kind: 'fetch', code: 'req-1000' }, context);
    expect(ok.title).toBe('Fetch market data for REQ-1000?');
    expect(ok.confirm).toEqual({ kind: 'fetchMarket', reqId: 'r1', code: 'REQ-1000' });
    const busy = answer({ kind: 'fetch', code: 'REQ-1000' }, { ...context, homes: [home({ requisition: { ...home().requisition, requestedAction: 'Extract criteria' } })] });
    expect(busy.title).toBe('Extract criteria is running on REQ-1000');
    expect(busy.confirm).toBeUndefined();
    const early = answer({ kind: 'fetch', code: 'REQ-1000' }, { ...context, homes: [home({ criteria: null })] });
    expect(early.title).toBe('Market research cannot start on REQ-1000 yet');
    expect(early.confirm).toBeUndefined();
    expect(answer({ kind: 'fetch', code: null }, context).title).toBe('Which requisition?');
    expect(answer({ kind: 'fetch', code: 'REQ-9999' }, context).title).toBe('I could not find REQ-9999');
  });

  it('never makes up market data: it says the Teams assistant is needed, and points at research already saved', () => {
    const named = answer({ kind: 'market', code: 'REQ-1000' }, context);
    expect(named.live).toBe(false);
    expect(named.lines.join(' ')).toContain('REQ-1000 has market brief v1 (Proposed)');
    expect(named.links).toEqual([{ label: 'Open market research', reqId: 'r1', target: { kind: 'market' } }]);
    const general = answer({ kind: 'market', code: null }, context);
    expect(general.live).toBe(false);
    expect(general.links).toEqual([]);
  });

  it('says what it can do when it does not understand', () => {
    const reply = answer({ kind: 'unknown' }, context);
    expect(reply.live).toBe(false);
    expect(reply.lines).toHaveLength(3);
  });
});

describe('the facts an AI answer is written from', () => {
  const facts = factsFor(context);
  const sent = JSON.parse(facts.json) as { today: string; viewer: string; requisitions: Record<string, unknown>[] };

  it('names people by token only, the viewer first, and candidates by code', () => {
    expect(sent.viewer).toBe('[P1]');
    expect(facts.people.get('[P1]')).toBe('Recruiter 1');
    expect(facts.json).not.toMatch(/Recruiter 1|Hiring Manager/);
    expect(sent.requisitions[0]).toMatchObject({ code: 'REQ-1000', title: 'Senior data engineer', status: 'Screening', recruiter: '[P1]', criteria: 'v2 Locked', market_brief: 'v1 Proposed' });
    expect(sent.requisitions[0]!.candidates).toEqual({ Unclear: ['C-1002', 'C-1003'], Interview: ['C-1001'] });
    expect(sent.requisitions[0]!.progress).toMatchObject({ state: 'ready', now: 'Ready for review' });
  });

  it('lists what is pending with who owes it, and masks a name inside what it waits on', () => {
    const blocked = factsFor({
      ...context,
      homes: [home({ interviews: [{ id: 'iv1', requisitionId: 'r1', applicationId: 'c1', levelId: 'lv1', interviewerId: 'hm', scheduledAt: ago(1), status: 'Scheduled', kitId: null, rating: null, recommendation: null, feedback: null, submittedAt: null, rowVersion: '1' }] })],
    });
    const pending = (JSON.parse(blocked.json) as { requisitions: { pending: { who: string; what: string; waits_on: string }[] }[] }).requisitions[0]!.pending;
    expect(pending.map((p) => p.who)).toContain('[P1]');
    const outcome = pending.find((p) => p.what.startsWith('Record outcome'))!;
    expect(outcome.waits_on).toMatch(/waiting for feedback from \[P\d\]/);
    expect(blocked.json).not.toContain('Hiring Manager 1');
  });

  it('holds nothing that scores or ranks a candidate, and leaves closed requisitions out', () => {
    expect(facts.json).not.toMatch(/score|rating|rank|recommendation/i);
    const closed = home({ requisition: { ...home().requisition, id: 'r9', code: 'REQ-0900', status: 'Closed' } });
    expect(factsFor({ ...context, homes: [closed] }).json).not.toContain('REQ-0900');
  });

  it('keeps the last turns of the conversation, as they were sent', () => {
    const turns = Array.from({ length: 9 }, (_, i) => ({ from: i % 2 ? ('assistant' as const) : ('you' as const), text: `turn ${i}` }));
    const kept = JSON.parse(historyFor(turns)) as { from: string; text: string }[];
    expect(kept).toHaveLength(6);
    expect(kept[0]).toEqual({ from: 'assistant', text: 'turn 3' });
    // A name typed in a question goes as its token.
    expect(facts.mask('Is Hiring Manager 1 late?')).toBe('Is [P2] late?');
    expect(historyFor([{ from: 'you', text: 'ask Recruiter 1' }], facts.mask)).toBe('[{"from":"you","text":"ask [P1]"}]');
  });
});

describe('an AI answer shown in the chat', () => {
  const facts = factsFor(context);
  const ai = (over: object) => JSON.stringify({ kind: 'answer', title: 'One decision waits on [P1]', lines: ['[P2] locks criteria v1 on REQ-1001'], requisitions: ['REQ-1001', 'REQ-7777'], new_requisition: false, ...over });

  it('puts the names back and links only requisitions that exist', () => {
    const reply = fromAi(ai({}), facts)!;
    expect(reply.title).toBe('One decision waits on Recruiter 1');
    expect(reply.lines).toEqual(['Hiring Manager 1 locks criteria v1 on REQ-1001']);
    expect(reply.links).toEqual([{ label: 'Open REQ-1001', reqId: 'r2' }]);
    expect(reply).toMatchObject({ live: true, source: 'ai' });
    // What goes back as history keeps the tokens.
    expect(reply.sent).toBe('One decision waits on [P1]\n[P2] locks criteria v1 on REQ-1001');
  });

  it('never shows a token it cannot name', () => {
    expect(fromAi(ai({ title: 'Ask [P99]', lines: [] }), facts)!.title).toBe('Ask someone');
  });

  it('marks a market or unknown answer as not live, and offers the form for a new requisition', () => {
    expect(fromAi(ai({ kind: 'needs_teams' }), facts)!.live).toBe(false);
    expect(fromAi(ai({ kind: 'unknown' }), facts)!.live).toBe(false);
    expect(fromAi(ai({ new_requisition: true }), facts)!.action).toBe('newRequisition');
  });

  it('turns a new requisition into a draft with only what the form would take', () => {
    const reply = fromAi(ai({ new_requisition: true, requisition: { role: ' Cloud architect ', grade: 'c2', location: 'Pune, Toronto' } }), facts)!;
    expect(reply.draft).toEqual({ title: 'Cloud architect', grade: 'C2', location: 'Pune, Toronto' });
    expect(fromAi(ai({ new_requisition: true, requisition: { role: 'X', grade: 'Senior', location: 7 } }), facts)!.draft).toEqual({ title: 'X', grade: '', location: '' });
    expect(fromAi(ai({ new_requisition: true }), facts)!.draft).toEqual({ title: '', grade: '', location: '' });
    expect(fromAi(ai({}), facts)!.draft).toBeUndefined();
  });

  it('refuses anything that is not the agreed shape', () => {
    expect(fromAi('not json', facts)).toBeNull();
    expect(fromAi(ai({ kind: 'verdict' }), facts)).toBeNull();
    expect(fromAi(ai({ lines: 'one' }), facts)).toBeNull();
    expect(fromAi(ai({ title: '', lines: [] }), facts)).toBeNull();
  });
});
