import { MessageBar, MessageBarBody, Spinner, makeStyles, mergeClasses } from '@fluentui/react-components';
import { Checkmark16Filled, ChevronDown20Regular, ChevronUp20Regular } from '@fluentui/react-icons';
import { Fragment, useEffect, useState, type ReactNode, useRef } from 'react';
import { RoleQuestions } from '../components/brief/RoleQuestions';
import { StatusStep } from '../components/home/StatusStep';
import { AskInTeams } from '../components/page/AskInTeams';
import { RunningNote } from '../components/page/RunningNote';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Chip, type ChipKind } from '../components/ui/Chip';
import type { AiAction, BriefContent, BriefVersionRow, CriteriaVersionRow, CriterionDetail, HomeData, InterviewRow, JdVersionRow, Requisition, RunState, TaOsData, TeamRole } from '../data/types';
import { editCounts, marketHighlights } from '../domain/brief';
import { defaultLeaveOut, ordered } from '../domain/criteria';
import { daysSince, formatDay, plural, readableTimes } from '../domain/format';
import { aiActionStates, chainedTo, runFinished, runStatusAction, startAction, statusAction, stopAction } from '../domain/home';
import { inlineBold, jdBlocks, jdEdits } from '../domain/jd';
import { SAMPLE_NOTE, formatValue, isSampleResearch } from '../domain/market';
import { decisions } from '../domain/work';
import { roleSteps, workflowSteps } from '../domain/workflow';
import { lastRunSummary, progressOf } from '../domain/progress';
import { T } from '../tokens';

/** What the requisition header shows: the requisition and its people, by name. */
export interface RequisitionHeading extends Requisition {
  level: string | null;
  location: string | null;
  /** The requisition's number in the ATS, when it has one. */
  atsId?: string | null;
  openedAt: string | null;
  hiringManager: string | null;
  hiringManagerId: string | null;
  recruiter: string | null;
  recruiterId: string | null;
  /** Days in the current stage, from the log; shown beside the stage in the header. */
  stageDay?: number | null;
  /** The hiring team besides the primary people (ADR 0006). */
  team?: { userId: string; name: string; role: TeamRole }[];
}

type Tab = 'jd' | 'criteria' | 'market' | 'queues' | 'candidates' | 'kit' | 'ratings' | 'activity';

const POLL_MS = 10_000;
const POLL_LIMIT_MS = 5 * 60_000;
// How long the page keeps reading while the chain is between steps (the assistant's research can take a while).
const WATCH_LIMIT_MS = 20 * 60_000;

/** "**bold**" in the JD's text as a strong tag, never as asterisks. */
const bold = (t: string): ReactNode => inlineBold(t).map((x, i) => (x.bold ? <strong key={i}>{x.text}</strong> : <Fragment key={i}>{x.text}</Fragment>));

const useStyles = makeStyles({
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  mainCol: { flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap },
  sideCol: { flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap, marginTop: '46px', '@media (max-width: 900px)': { marginTop: 0 } },
  setupHead: { display: 'flex', flexWrap: 'wrap', gap: '4px 16px', alignItems: 'baseline', justifyContent: 'space-between' },
  setupTitle: { margin: 0, fontSize: '20px', lineHeight: '28px', fontWeight: 700 },
  setup: { listStyle: 'none', margin: 0, padding: 0, backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, overflow: 'hidden' },
  row: { borderTop: `1px solid ${T.color.divider}`, borderLeft: '3px solid transparent', ':first-child': { borderTop: 'none' } },
  rowCurrent: { borderLeft: `3px solid ${T.color.accent}` },
  rowHead: {
    width: '100%',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '16px 20px',
    background: 'none',
    border: 'none',
    font: 'inherit',
    color: 'inherit',
    textAlign: 'left',
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '-2px' },
  },
  rowToggle: { cursor: 'pointer', ':hover': { backgroundColor: T.color.surfaceSubtle } },
  mark: { width: '28px', height: '28px', flexShrink: 0, borderRadius: '50%', backgroundColor: T.color.status.neutral.bg, color: T.color.status.neutral.text, fontWeight: 700, fontSize: T.type.meta, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  markDone: { backgroundColor: T.color.status.green.bg, color: T.color.status.green.text },
  markCurrent: { backgroundColor: T.color.accent, color: '#FFFFFF' },
  rowText: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' },
  rowTitle: { fontWeight: 600, fontSize: '15px' },
  rowSummary: { fontSize: T.type.meta, color: T.color.muted, overflowWrap: 'anywhere' },
  pipeline: { fontSize: T.type.meta, fontWeight: 400 },
  chevron: { width: '20px', height: '20px', flexShrink: 0, color: T.color.muted, display: 'inline-flex' },
  panel: { padding: '0 20px 20px 62px', '@media (max-width: 700px)': { paddingLeft: '20px' } },
  lead: { margin: 0, maxWidth: '640px' },
  actions: { display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center', marginTop: '18px' },
  sideCard: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px', padding: '20px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card },
  sideLabel: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted },
  sideTitle: { fontWeight: 700, fontSize: '16px', lineHeight: '22px' },
  sideText: { fontSize: T.type.meta, color: T.color.muted, overflowWrap: 'anywhere' },
  failed: { color: T.color.status.red.text },
  small: { fontSize: T.type.label, color: T.color.muted },
  label: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted, margin: '14px 0 8px', ':first-child': { marginTop: 0 } },
  labelOut: { color: T.color.status.red.text },
  // The JD's own text: scrolls inside the card, so a long posting does not push the other two cards down.
  jdText: { maxHeight: '420px', overflowY: 'auto', paddingRight: '8px' },
  ask: { marginTop: '14px' },
  postTitle: { fontWeight: 700, fontSize: '16px', margin: 0 },
  postHead: { fontWeight: 600, fontSize: T.type.meta, margin: '14px 0 0' },
  p: { margin: '6px 0 0', fontSize: T.type.meta },
  ul: { margin: '10px 0 0', paddingLeft: '18px', fontSize: T.type.meta, display: 'flex', flexDirection: 'column', gap: '4px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  li: { display: 'flex', gap: '10px', alignItems: 'baseline', padding: '7px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta, ':first-child': { borderTop: 'none' } },
  liOut: { justifyContent: 'space-between' },
  n: { color: T.color.muted, minWidth: '12px' },
  tiles: { display: 'flex', gap: '12px', marginTop: '18px', flexWrap: 'wrap' },
  tile: { flex: '1 1 130px', padding: '12px 14px', borderRadius: T.radius.control, backgroundColor: T.color.surfaceSubtle, border: `1px solid ${T.color.divider}` },
  tileLabel: { fontSize: T.type.label, fontWeight: 600, color: T.color.muted },
  tileValue: { fontSize: '20px', lineHeight: '26px', fontWeight: 700, marginTop: '2px' },
  skill: { display: 'grid', gridTemplateColumns: '104px minmax(0,1fr) 56px', gap: '10px', alignItems: 'center', padding: '6px 0', fontSize: T.type.meta },
  skillName: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  track: { height: '8px', borderRadius: '4px', backgroundColor: '#F0F0EB', display: 'block' },
  fill: { height: '8px', borderRadius: '4px', backgroundColor: T.color.accent, display: 'block' },
  skillValue: { fontWeight: 700, textAlign: 'right' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
  muted: { color: T.color.muted, fontSize: T.type.meta },
});

type Message = { intent: 'success' | 'error' | 'warning'; text: string };

/**
 * The requisition brief: "Brief setup" lists the job description, the criteria, the market research and the pipeline
 * as four rows, each with where it stands; the row that needs someone is open, with its one action. The AI drafts
 * each step and it counts only when a person approves it. Beside them: the next stage, and the last AI run. The
 * role's own screening questions follow.
 */
export function Brief({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onOpen,
  onOpenStandard,
  onLoaded,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  onOpen: (tab: Tab) => void;
  /** Opens Settings, Screening questions: the standard set asked on every requisition. */
  onOpenStandard: () => void;
  /** Told the requisition after each load, so the header above shows its current name, stage and people. */
  onLoaded?: (r: RequisitionHeading) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  // The three cards' content: every JD version (newest first), the newest criteria version with its criteria, and the
  // newest market research. `undefined`/`null` while loading; a card that cannot load says so and the rest still show.
  const [jds, setJds] = useState<JdVersionRow[] | null>(null);
  const [criteriaVersion, setCriteriaVersion] = useState<CriteriaVersionRow | null>(null);
  const [criteria, setCriteria] = useState<CriterionDetail[] | null>(null);
  const [market, setMarket] = useState<{ brief: BriefVersionRow; content: BriefContent } | null | undefined>(undefined);
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);
  const [loads, setLoads] = useState(0);
  const [run, setRun] = useState<{ action: string; started: RunState; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [now] = useState(() => new Date());
  // Rows a person opened or closed; a row not touched is open when it is the one that needs someone.
  const [toggled, setToggled] = useState<Partial<Record<RowKey, boolean>>>({});

  useEffect(() => {
    let cancelled = false;
    // For the Interviewing step: all feedback in (ADR 0011).
    data
      .listInterviews(requisitionId)
      .then((v) => !cancelled && setInterviews(v))
      .catch(() => undefined);
    data
      .loadHome(requisitionId)
      .then((h) => {
        if (cancelled) return;
        setHome(h);
        const q = h.requisition;
        const name = (id: string | null) => (id ? (h.users[id] ?? 'Unknown user') : null);
        onLoaded?.({
          id: requisitionId,
          code: q.code,
          name: q.name,
          status: q.status,
          level: q.level,
          location: q.location,
          atsId: q.atsId ?? null,
          openedAt: q.openedAt,
          hiringManager: name(q.hiringManagerId),
          hiringManagerId: q.hiringManagerId,
          recruiter: name(q.recruiterId),
          recruiterId: q.recruiterId,
          stageDay: daysSince(
            h.log
              .filter((l) => l.kind === 'Transition' && !l.applicationId && l.to === q.status)
              .map((l) => l.occurredAt)
              .sort()
              .at(-1),
            new Date(),
          ),
          team: (h.team ?? []).map((m) => ({ userId: m.userId, name: name(m.userId) ?? 'Unknown user', role: m.role })),
        });
        // A run started elsewhere (back office, another tab) is followed here too.
        const pressed = h.requisition.requestedAction;
        setRun((current) =>
          current ?? (pressed ? { action: pressed, started: { requestedAction: pressed, lastRun: h.requisition.lastRun, rowVersion: null }, at: Date.now() } : null),
        );
        // What the lock left out, for the governance table.
        if (h.criteria?.status === 'Locked') {
          data
            .loadCriteria(h.criteria.id)
            .then((rows) => !cancelled && setLeftOut(rows.filter((r) => !r.includedInLock).map((r) => r.text)))
            .catch(() => undefined);
        }
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads, onLoaded]);

  useEffect(() => {
    let cancelled = false;
    const newest = <V extends { version: number }>(rows: V[]) => [...rows].sort((a, b) => b.version - a.version);
    data
      .listJds(requisitionId)
      .then((rows) => !cancelled && setJds(newest(rows)))
      .catch(() => !cancelled && setJds([]));
    data
      .listCriteriaVersions(requisitionId)
      .then(async (rows) => {
        const v = newest(rows)[0] ?? null;
        const list = v ? ordered(await data.loadCriteria(v.id)) : [];
        if (cancelled) return;
        setCriteriaVersion(v);
        setCriteria(list);
      })
      .catch(() => !cancelled && setCriteria([]));
    data
      .listBriefs(requisitionId)
      .then(async (rows) => {
        const brief = newest(rows)[0] ?? null;
        const content = brief ? await data.loadBrief(brief) : null;
        if (!cancelled) setMarket(brief && content ? { brief, content } : null);
      })
      .catch(() => !cancelled && setMarket(null));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  useEffect(() => {
    if (!run) return;
    const timer = setInterval(() => {
      if (Date.now() - run.at > POLL_LIMIT_MS) {
        clearInterval(timer);
        setRun(null);
        setMessage({ intent: 'warning', text: `${run.action} is still waiting after 5 minutes. Its flow may be off; use Stop and run it again once it is on.` });
        return;
      }
      data
        .readRun(requisitionId)
        .then((now) => {
          const next = chainedTo(run.started, now);
          if (next) {
            // The same process goes on (the kit presses Optimize JD): show the new draft, follow the next step.
            setRun({ action: next, started: now, at: clock() });
            setLoads((n) => n + 1);
            return;
          }
          if (!runFinished(run.started, now)) return;
          clearInterval(timer);
          setRun(null);
          setMessage({
            intent: 'success',
            text: run.action === 'Fetch market data' ? 'Market research was asked for. The brief is built when the assistant answers.' : `${run.action} finished. Its draft waits for a person's decision.`,
          });
          setLoads((n) => n + 1);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [data, requisitionId, run]);

  // The chain runs by itself (ADR 0019), and between two of its steps no action is requested: while it is still at
  // work, the page keeps reading, so the drafts appear without a refresh.
  const chain = home ? progressOf(home, new Date()).overall : 'idle';
  const watchedSince = useRef<number | null>(null);
  useEffect(() => {
    if (chain !== 'processing' || run) {
      watchedSince.current = null;
      return;
    }
    watchedSince.current ??= Date.now();
    if (Date.now() - watchedSince.current > WATCH_LIMIT_MS) return;
    const timer = setTimeout(() => setLoads((n) => n + 1), POLL_MS);
    return () => clearTimeout(timer);
  }, [chain, run, home]);

  const onRun = async (action: AiAction) => {
    if (!home) return;
    setBusy(true);
    setMessage(null);
    try {
      const { requisition: r } = home;
      const started = await startAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, action);
      setRun({ action, started, at: clock() });
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const onStop = async () => {
    if (!run) return;
    setBusy(true);
    try {
      await stopAction(data, requisitionId);
      setRun(null);
      setMessage({ intent: 'warning', text: `${run.action} stopped. Run it again when ready; if its flow had already started, its draft may still appear.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const onStatusStep = async (comment: string) => {
    const step = home ? statusAction(home, interviews) : null;
    if (!home || !step) return;
    setBusy(true);
    setMessage(null);
    try {
      const { requisition: r } = home;
      await runStatusAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, step.action, actorId, comment);
      setMessage({ intent: 'success', text: step.action === 'CloseRequisition' ? 'Requisition closed.' : 'Moved to Decision.' });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!home) {
    return (
      <div className={page.root}>
        {message ? (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        ) : (
          <Spinner label="Loading requisition" />
        )}
      </div>
    );
  }

  const r = home.requisition;
  const progress = progressOf(home, new Date());
  const step = statusAction(home, interviews);
  const mine = decisions(home, now).filter((d) => d.assigneeId === actorId && !d.blocker);
  const ai = aiActionStates(home).map((s) => ({ ...s, primary: s.primary && mine.length === 0 }));
  const steps = workflowSteps(home, ai, leftOut);
  const banner = step && !((step.action === 'AllScorecardsIn' || step.action === 'AllFeedbackIn') && !step.enabled);
  const running = (run?.action as AiAction | undefined) ?? null;
  const can = (action: AiAction) => !!ai.find((a) => a.action === action)?.available;
  const name = (id: string | null) => (id ? (home.users[id] ?? null) : null);

  // The row that needs someone now: the first step a person has to decide, else the first the AI can draft.
  const role = roleSteps(steps);
  const next = role.find((s) => s.state === 'waiting') ?? role.find((s) => s.state === 'ready' && s.action?.kind === 'ai') ?? null;
  const open = home.applications.length;
  const on = (iso: string | null | undefined) => (iso ? ` · ${formatDay(iso)}` : '');

  const shownJd = jds ? (jds.find((j) => j.status === 'Approved') ?? jds[0] ?? null) : null;
  const newestJd = jds?.[0] ?? null;
  const edits = shownJd?.kind === 'Optimized' ? jdEdits(shownJd.changeSummary) : [];
  // Before the lock, what the AI flagged is shown as left out, as the review page proposes; the person decides there.
  const proposedOut = criteriaVersion?.status === 'Proposed' ? defaultLeaveOut(criteria ?? []) : new Set<string>();
  const isOut = (c: CriterionDetail) => !c.includedInLock || proposedOut.has(c.id);
  const included = (criteria ?? []).filter((c) => !isOut(c));
  const must = included.filter((c) => c.mustHave);
  const nice = included.filter((c) => !c.mustHave);
  const out = (criteria ?? []).filter(isOut);
  const highlights = market ? marketHighlights(market.content.dataPoints, must.map((c) => c.text), formatValue, (iso) => formatDay(iso)) : null;

  // The chain (ADR 0019) on each row: a step that is running, or one that stopped, says so in place of its status.
  const chainOf = (key: RowKey) => {
    const keys = key === 'market' ? ['research', 'brief'] : [key];
    const own = progress.steps.filter((s) => keys.includes(s.key));
    return own.find((s) => s.status === 'running') ?? own.find((s) => s.status === 'attention') ?? null;
  };
  // The row that needs someone: one the chain is on, else the first draft waiting for a person, else the first step
  // the AI can start.
  const waits: Record<RowKey, boolean> = { jd: newestJd?.status === 'Proposed', criteria: criteriaVersion?.status === 'Proposed', market: market?.brief.status === 'Proposed' };
  const order = ['jd', 'criteria', 'market'] as const;
  const current: RowKey | null = order.find((k) => chainOf(k)) ?? order.find((k) => waits[k]) ?? (next?.state === 'ready' ? (next.tab as RowKey) : null);
  const status = (key: RowKey, own: RowChip): RowChip => {
    const c = chainOf(key);
    if (c) return c.status === 'running' ? { kind: 'stage', text: 'Running' } : { kind: 'partly', text: 'Needs a look' };
    return own;
  };
  const start = (key: RowKey): RowChip => (current === key ? { kind: 'info', text: 'Next step' } : { kind: 'neutral', text: 'Not yet' });
  // Done is a person's decision on the newest version: a newer draft waiting for one makes the step open again.
  const jdDone = shownJd?.status === 'Approved' && !waits.jd;
  const criteriaDone = (criteriaVersion ?? home.criteria)?.status === 'Locked';
  const marketDone = (market ? market.brief.status : home.brief?.status) === 'Acknowledged';
  const rows: Row[] = [
    {
      key: 'jd',
      title: 'Job description',
      done: jdDone,
      summary: !shownJd
        ? 'No job description yet'
        : `v${shownJd.version}, ${shownJd.kind === 'Optimized' ? 'optimized by AI' : 'your original'}${shownJd.approvedBy ? ` · approved by ${shownJd.approvedBy}` : ''}${shownJd.status === 'Approved' ? on(home.jd?.decidedAt) : ''}`,
      chip: status(
        'jd',
        newestJd?.status === 'Proposed'
          ? { kind: 'partly', text: 'To approve' }
          : shownJd?.status === 'Approved'
            ? { kind: 'met', text: 'Approved' }
            : shownJd
              ? { kind: 'neutral', text: shownJd.kind === 'Original' ? 'Original' : (shownJd.status ?? 'Draft') }
              : start('jd'),
      ),
    },
    {
      key: 'criteria',
      title: 'Criteria',
      done: criteriaDone,
      summary: !criteriaVersion
        ? 'Not extracted yet'
        : `${plural(must.length, 'must-have')} · v${criteriaVersion.version}, extracted from the JD by AI${criteriaVersion.status === 'Locked' ? (name(criteriaVersion.lockedById) ? ` · locked by ${name(criteriaVersion.lockedById)}` : criteriaVersion.lockedById ? '' : ' · locked automatically') : ''}${criteriaVersion.status === 'Locked' ? on(criteriaVersion.lockedAt) : ''}`,
      chip: status('criteria', criteriaVersion ? (criteriaVersion.status === 'Locked' ? { kind: 'met', text: 'Locked' } : criteriaVersion.status === 'Proposed' ? { kind: 'partly', text: 'To lock' } : { kind: 'neutral', text: criteriaVersion.status ?? 'Draft' }) : start('criteria')),
    },
    {
      key: 'market',
      title: 'Market research',
      done: marketDone,
      summary: !market ? 'Not researched yet · advisory' : `v${market.brief.version}, ${isSampleResearch(market.content.fetch?.source) ? `${SAMPLE_NOTE.toLowerCase()}, written by AI` : 'researched by AI'}${market.content.fetch?.fetchedAt ? ` on ${formatDay(market.content.fetch.fetchedAt)}` : ''} · advisory`,
      chip: status('market', market ? (market.brief.status === 'Acknowledged' ? { kind: 'met', text: 'Acknowledged' } : market.brief.status === 'Proposed' ? { kind: 'partly', text: 'To acknowledge' } : { kind: 'neutral', text: market.brief.status ?? 'Draft' }) : start('market')),
    },
  ];
  const doneCount = rows.filter((x) => x.done).length + (open > 0 ? 1 : 0);
  const isOpen = (key: RowKey) => toggled[key] ?? key === current;
  // The row's own action: the accent button on the row that needs someone, a plain one elsewhere.
  const main = (key: RowKey, label: string, onClick: () => void, disabled = false) => (
    <Button compact appearance={current === key ? 'primary' : 'secondary'} disabled={disabled} onClick={onClick}>
      {label}
    </Button>
  );
  // A step the chain is running needs no button (ADR 0019): the row says it runs by itself. The button comes back
  // only if the step stops or never starts, as the way to run it again.
  const auto = (key: RowKey) => chainOf(key)?.status === 'running';
  const byItself = <span className={styles.muted}>This runs by itself. Nothing to press: the result appears here when it is ready.</span>;
  // Research was asked for and no flow is running: the assistant (its workflow, or a person in Teams) has to answer.
  const waitingOnAssistant = auto('market') && !r.requestedAction;
  const last = lastRunSummary(r.lastRun);

  const panels: Record<RowKey, ReactNode> = {
    jd: (
      <>
        {!jds ? (
          <Spinner size="tiny" label="Loading" />
        ) : !shownJd ? (
          <p className={styles.lead}>Add the job description, and the AI extracts the criteria from it.</p>
        ) : (
          <>
            <div className={styles.label}>{shownJd.status === 'Approved' ? 'Posting text' : 'Text'}</div>
            {!shownJd.text.trim() ? (
              <p className={styles.muted}>{shownJd.fileName ? `${shownJd.fileName} is being read.` : 'No text yet.'}</p>
            ) : (
              // The whole text of the version shown, so an approved rewrite is read here as it will be posted.
              <div className={styles.jdText} role="region" aria-label="Job description text" tabIndex={0}>
                {jdBlocks(shownJd.text).map((b, i) =>
                  b.kind === 'ul' ? (
                    <ul key={i} className={styles.ul}>
                      {b.items.map((item, n) => (
                        <li key={n}>{bold(item)}</li>
                      ))}
                    </ul>
                  ) : b.kind === 'p' ? (
                    <p key={i} className={styles.p}>
                      {bold(b.text)}
                    </p>
                  ) : b.kind === 'h1' ? (
                    <h3 key={i} className={styles.postTitle}>
                      {bold(b.text)}
                    </h3>
                  ) : (
                    <h4 key={i} className={styles.postHead}>
                      {bold(b.text)}
                    </h4>
                  ),
                )}
              </div>
            )}
            {edits.length > 0 && (
              <>
                <div className={styles.label}>
                  What the AI changed · {edits.length} {edits.length === 1 ? 'edit' : 'edits'}
                </div>
                <div className={styles.chips}>
                  {editCounts(edits).map((c) => (
                    <Chip key={c.text} kind={c.kind}>
                      {c.text}
                    </Chip>
                  ))}
                </div>
              </>
            )}
            {newestJd && newestJd.id !== shownJd.id && newestJd.status === 'Proposed' && (
              <p className={styles.p}>
                <Chip kind="partly" size="small">
                  v{newestJd.version} waits for approval
                </Chip>
              </p>
            )}
          </>
        )}
        <div className={styles.actions}>
          {main('jd', !shownJd ? 'Add the job description' : newestJd?.status === 'Proposed' ? 'Review and approve' : 'Read the full JD', () => onOpen('jd'))}
          {edits.length > 0 && (
            <button type="button" className={styles.link} onClick={() => onOpen('jd')}>
              See all changes
            </button>
          )}
          {can('Optimize JD') && !running && newestJd?.status !== 'Proposed' && (
            <button type="button" className={styles.link} disabled={busy} onClick={() => void onRun('Optimize JD')} aria-label="Optimize JD">
              Optimize with AI
            </button>
          )}
        </div>
      </>
    ),
    criteria: (
      <>
        {criteria === null ? (
          <Spinner size="tiny" label="Loading" />
        ) : !criteriaVersion ? (
          <p className={styles.lead}>The AI extracts testable criteria from the job description and flags any that are vague, inflated or discriminatory. A person locks them.</p>
        ) : (
          <>
            <div className={styles.label}>Must have · {must.length}</div>
            <ol className={styles.list} aria-label="Must have">
              {must.map((c, i) => (
                <li key={c.id} className={styles.li}>
                  <span className={styles.n}>{i + 1}</span>
                  {c.text}
                </li>
              ))}
            </ol>
            {nice.length > 0 && (
              <>
                <div className={styles.label}>Nice to have · {nice.length}</div>
                <ol className={styles.list} aria-label="Nice to have">
                  {nice.map((c, i) => (
                    <li key={c.id} className={styles.li}>
                      <span className={styles.n}>{must.length + i + 1}</span>
                      {c.text}
                    </li>
                  ))}
                </ol>
              </>
            )}
            {out.length > 0 && (
              <>
                <div className={mergeClasses(styles.label, styles.labelOut)}>
                  {criteriaVersion.status === 'Proposed' ? 'Recommended to leave out' : 'Left out'} · {out.length}
                </div>
                <ul className={styles.list} aria-label="Left out">
                  {out.map((c) => (
                    <li key={c.id} className={mergeClasses(styles.li, styles.liOut)}>
                      <span>{c.text}</span>
                      {c.flag !== 'None' && (
                        <Chip kind={c.flag === 'Discriminatory' ? 'notMet' : 'partly'} size="small">
                          {c.flag}
                        </Chip>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        <div className={styles.actions}>
          {criteriaVersion
            ? main('criteria', criteriaVersion.status === 'Proposed' ? 'Review and lock' : 'Definitions and evidence rules', () => onOpen('criteria'))
            : auto('criteria')
              ? byItself
              : can('Extract criteria') && !running && main('criteria', 'Extract criteria', () => void onRun('Extract criteria'), busy)}
        </div>
      </>
    ),
    market: (
      <>
        {market === undefined ? (
          <Spinner size="tiny" label="Loading" />
        ) : !market || !highlights ? (
          <p className={styles.lead}>
            The AI looks up pay, open roles and how often each skill is asked for. It uses the role, location and criterion names only, and GTAOS checks every
            figure against its source.
          </p>
        ) : (
          <>
            {highlights.tiles.length > 0 && (
              <div className={styles.tiles}>
                {highlights.tiles.map((t) => (
                  <div key={t.label} className={styles.tile}>
                    <div className={styles.tileLabel}>{t.label}</div>
                    <div className={styles.tileValue}>{t.value}</div>
                    <div className={styles.small}>{t.source}</div>
                  </div>
                ))}
              </div>
            )}
            {highlights.skills.length > 0 && (
              <>
                <div className={styles.label}>{highlights.mustHaveSkills ? 'Your must-haves in job postings' : 'Skills in job postings'}</div>
                {highlights.skills.map((s) => (
                  <div key={s.name} className={styles.skill}>
                    <span className={styles.skillName}>{s.name}</span>
                    <span className={styles.track} aria-hidden>
                      <span className={styles.fill} style={{ width: `${s.percent}%` }} />
                    </span>
                    <span className={styles.skillValue}>{s.text}</span>
                  </div>
                ))}
                <div className={styles.small}>Share of postings that mention the skill. Inputs were role, location and skill names only; no candidate data.</div>
              </>
            )}
          </>
        )}
        <div className={styles.actions}>
          {market && main('market', market.brief.status === 'Proposed' ? 'Read and acknowledge' : `All ${market.content.dataPoints.length} figures and sources`, () => onOpen('market'))}
          {auto('market') && byItself}
          {!running &&
            !auto('market') &&
            home.criteria &&
            (market ? (
              <button type="button" className={styles.link} disabled={busy} onClick={() => void onRun('Fetch market data')}>
                Refetch
              </button>
            ) : (
              <>
                {main('market', 'Fetch market data', () => void onRun('Fetch market data'), busy)}
                <span className={styles.muted}>Takes a few minutes. Results appear here.</span>
              </>
            ))}
          {!home.criteria && !market && <span className={styles.muted}>Starts once there are criteria.</span>}
        </div>
        {/* The research itself is the assistant's (ADR 0008): where no workflow asks it, a person does, in Teams. */}
        {/* While it waits on the assistant, the Teams way is shown too: with no workflow in the environment, nothing answers. */}
        {home.criteria && (!auto('market') || waitingOnAssistant) && (!market || !!chainOf('market')) && (
          <div className={styles.ask}>
            <AskInTeams code={home.requisition.code} />
          </div>
        )}
      </>
    ),
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.columns}>
          <div className={styles.mainCol}>
            <div className={styles.setupHead}>
              <h2 className={styles.setupTitle}>Brief setup</h2>
              <span className={styles.muted}>{doneCount} of 4 steps done. The AI drafts each step; it counts once a person approves it.</span>
            </div>
            {run && (
              <>
                <RunningNote action={run.action} startedAt={run.at} busy={busy} onStop={() => void onStop()} />
                {(run.action === 'Fetch market data' || run.action === 'Build market brief') && !isOpen('market') && <AskInTeams code={home.requisition.code} />}
              </>
            )}
            <ol className={styles.setup} aria-label="Brief steps">
              {rows.map((row, i) => {
                const shown = isOpen(row.key);
                const chain = chainOf(row.key);
                return (
                  <li key={row.key} className={mergeClasses(styles.row, current === row.key && styles.rowCurrent)} aria-label={`${row.title}: ${row.chip.text}`}>
                    <button type="button" className={mergeClasses(styles.rowHead, styles.rowToggle)} aria-expanded={shown} aria-controls={`brief-${row.key}`} onClick={() => setToggled((t) => ({ ...t, [row.key]: !shown }))}>
                      <span className={mergeClasses(styles.mark, row.done ? styles.markDone : current === row.key ? styles.markCurrent : undefined)} aria-hidden>
                        {row.done ? <Checkmark16Filled /> : i + 1}
                      </span>
                      <span className={styles.rowText}>
                        <span className={styles.rowTitle}>{row.title}</span>
                        <span className={styles.rowSummary}>{chain?.note || row.summary}</span>
                      </span>
                      <Chip kind={row.chip.kind}>{row.chip.text}</Chip>
                      <span className={styles.chevron} aria-hidden>
                        {shown ? <ChevronUp20Regular /> : <ChevronDown20Regular />}
                      </span>
                    </button>
                    {shown && (
                      <section id={`brief-${row.key}`} className={styles.panel} aria-label={row.title}>
                        {panels[row.key]}
                      </section>
                    )}
                  </li>
                );
              })}
              <li className={styles.row} aria-label={`Open for candidates: ${open > 0 ? 'Open' : 'Not yet'}`}>
                <div className={styles.rowHead}>
                  <span className={mergeClasses(styles.mark, open > 0 && styles.markDone)} aria-hidden>
                    {open > 0 ? <Checkmark16Filled /> : 4}
                  </span>
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>Open for candidates</span>
                    <button type="button" className={mergeClasses(styles.link, styles.pipeline)} onClick={() => onOpen('candidates')}>
                      {open === 0 ? 'Nobody in the pipeline yet' : `${open} in the pipeline`}
                    </button>
                  </span>
                  <Chip kind={open > 0 ? 'met' : 'neutral'}>{open > 0 ? 'Open' : 'Not yet'}</Chip>
                  <span className={styles.chevron} aria-hidden />
                </div>
              </li>
            </ol>
            <RoleQuestions data={data} requisitionId={requisitionId} onOpenStandard={onOpenStandard} />
          </div>
          <aside className={styles.sideCol} aria-label="Next stage and last AI run">
            {banner && step && (
              <section className={styles.sideCard} aria-label="Next stage">
                <div className={styles.sideLabel}>{step.enabled ? 'Ready when you are' : 'Next stage'}</div>
                <div className={styles.sideTitle}>{step.action === 'AllScorecardsIn' ? 'Every scorecard is in' : step.action === 'AllFeedbackIn' ? 'All interview feedback is in' : 'The requisition is at Decision'}</div>
                {step.note && <div className={styles.sideText}>{step.note}</div>}
                <StatusStep step={step} busy={busy} onConfirm={(c) => void onStatusStep(c)} />
              </section>
            )}
            <section className={styles.sideCard} aria-label="Last AI run">
              <div className={styles.sideLabel}>Last AI run</div>
              {last ? (
                <>
                  <div className={styles.sideTitle}>{last.action}</div>
                  <div className={mergeClasses(styles.sideText, last.failed && styles.failed)}>
                    {last.failed ? 'Failed: ' : ''}
                    {readableTimes(last.text).replace(/ at (?=[A-Z][a-z]{2} \d)/, ' · ')}
                  </div>
                </>
              ) : (
                <div className={styles.sideText}>Nothing has run yet.</div>
              )}
              <button type="button" className={styles.link} onClick={() => onOpen('activity')}>
                See all activity
              </button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

type RowKey = 'jd' | 'criteria' | 'market';
type RowChip = { kind: ChipKind; text: string };
interface Row {
  key: RowKey;
  title: string;
  /** One line under the title: the version, who drafted it and who decided. */
  summary: string;
  chip: RowChip;
  /** A person has approved, locked or acknowledged it. */
  done: boolean;
}

/** When a run started, read in event handlers only. */
function clock(): number {
  return Date.now();
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
