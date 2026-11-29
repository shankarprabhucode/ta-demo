import { MessageBar, MessageBarBody, Spinner, makeStyles, mergeClasses } from '@fluentui/react-components';
import { Fragment, useEffect, useState, type ReactNode, useRef } from 'react';
import { RoleQuestions } from '../components/brief/RoleQuestions';
import { StatusStep } from '../components/home/StatusStep';
import { AskInTeams } from '../components/page/AskInTeams';
import { ProgressStrip } from '../components/page/ProgressStrip';
import { RunningNote } from '../components/page/RunningNote';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { StatusBanner } from '../components/ui/Parts';
import type { AiAction, BriefContent, BriefVersionRow, CriteriaVersionRow, CriterionDetail, HomeData, InterviewRow, JdVersionRow, Requisition, RunState, TaOsData, TeamRole } from '../data/types';
import { editCounts, marketHighlights } from '../domain/brief';
import { defaultLeaveOut, ordered } from '../domain/criteria';
import { daysSince, formatDay, readableTimes } from '../domain/format';
import { aiActionStates, chainedTo, runFinished, runStatusAction, startAction, statusAction, stopAction } from '../domain/home';
import { inlineBold, jdBlocks, jdEdits } from '../domain/jd';
import { formatValue } from '../domain/market';
import { decisions } from '../domain/work';
import { roleSteps, workflowSteps } from '../domain/workflow';
import { progressOf } from '../domain/progress';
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
  strip: { display: 'flex', flexWrap: 'wrap', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, overflow: 'hidden', listStyle: 'none', margin: 0, padding: 0 },
  step: { flex: '1 1 200px', display: 'flex', gap: '12px', alignItems: 'center', padding: '14px 18px', borderLeft: `1px solid ${T.color.divider}`, ':first-child': { borderLeft: 'none' } },
  stepOpen: { backgroundColor: T.color.accentPanel },
  num: { width: '28px', height: '28px', flexShrink: 0, borderRadius: '50%', backgroundColor: T.color.accent, color: '#FFFFFF', fontWeight: 700, fontSize: T.type.meta, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
  numOff: { backgroundColor: T.color.status.neutral.bg, color: T.color.status.neutral.text },
  stepTitle: { fontWeight: 600 },
  small: { fontSize: T.type.label, color: T.color.muted },
  note: { fontSize: T.type.meta, color: T.color.muted, marginTop: '-8px' },
  cards: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'stretch' },
  col: { flex: '1 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card },
  body: { padding: '20px 24px 24px', flex: 1 },
  cardHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' },
  h2: { margin: 0, fontSize: '17px', lineHeight: '24px', fontWeight: 700 },
  label: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted, margin: '18px 0 8px' },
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
  foot: { padding: '12px 24px', borderTop: `1px solid ${T.color.divider}`, display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
  muted: { color: T.color.muted, fontSize: T.type.meta },
});

type Message = { intent: 'success' | 'error' | 'warning'; text: string };

/**
 * The requisition brief (design B): the job description, the criteria and the market research on one page, each drafted
 * by the AI and counted only when a person approves it, with the role's own screening questions under them.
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

  // The first step a person has to decide, else the first the AI can draft: said once, above the cards.
  const role = roleSteps(steps);
  const next = role.find((s) => s.state === 'waiting') ?? role.find((s) => s.state === 'ready' && s.action?.kind === 'ai') ?? null;
  const STEP_NO: Record<string, number> = { jd: 1, criteria: 2, market: 3 };
  const open = home.applications.length;
  const date = (v: { decidedAt: string | null } | null) => (v?.decidedAt ? ` · ${formatDay(v.decidedAt)}` : '');
  const strip: { title: string; text: string; done: boolean }[] = [
    { title: 'Job description', text: home.jd?.status === 'Approved' ? `Approved${date(home.jd)}` : home.jd?.status === 'Proposed' ? 'Waiting for approval' : home.jd ? 'Original received' : 'Not started', done: home.jd?.status === 'Approved' },
    { title: 'Criteria', text: home.criteria?.status === 'Locked' ? `Locked${date(home.criteria)}` : home.criteria?.status === 'Proposed' ? 'Waiting to be locked' : home.criteria ? (home.criteria.status ?? 'Draft') : 'Not started', done: home.criteria?.status === 'Locked' },
    { title: 'Market research', text: home.brief?.status === 'Acknowledged' ? `Acknowledged${date(home.brief)}` : home.brief?.status === 'Proposed' ? 'Waiting to be acknowledged' : home.brief ? (home.brief.status ?? 'Draft') : 'Not researched yet', done: home.brief?.status === 'Acknowledged' },
  ];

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

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {banner && step && (
          <StatusBanner
            tone="info"
            label="Next stage"
            lead={step.action === 'AllScorecardsIn' ? 'Every scorecard is in.' : step.action === 'AllFeedbackIn' ? 'All interview feedback is in.' : 'The requisition is at Decision.'}
            actions={<StatusStep step={step} busy={busy} onConfirm={(c) => void onStatusStep(c)} />}
          >
            {step.note}
          </StatusBanner>
        )}
        <ol className={styles.strip} aria-label="Brief steps">
          {strip.map((s, i) => (
            <li key={s.title} className={styles.step} aria-label={`${s.title}: ${s.text}`}>
              <span className={mergeClasses(styles.num, !s.done && styles.numOff)} aria-hidden>
                {i + 1}
              </span>
              <div>
                <div className={styles.stepTitle}>{s.title}</div>
                <div className={styles.small}>{s.text}</div>
              </div>
            </li>
          ))}
          <li className={mergeClasses(styles.step, styles.stepOpen)} aria-label="Open for candidates">
            <span className={mergeClasses(styles.num, open === 0 && styles.numOff)} aria-hidden>
              4
            </span>
            <div>
              <div className={styles.stepTitle}>Open for candidates</div>
              <button type="button" className={mergeClasses(styles.link, styles.small)} onClick={() => onOpen('candidates')}>
                {open === 0 ? 'Nobody in the pipeline yet' : `${open} in the pipeline`}
              </button>
            </div>
          </li>
        </ol>
        <div className={styles.note}>You paste the job description once. The AI drafts each step; a step counts only when a person approves it.</div>

        {(progress.overall === 'processing' || progress.overall === 'attention') && (
          <>
            <ProgressStrip progress={progress} />
            {progress.steps.some((s) => s.key === 'research' && s.status === 'attention') && !run && <AskInTeams code={home.requisition.code} />}
          </>
        )}
        {run ? (
          <>
            <RunningNote action={run.action} startedAt={run.at} busy={busy} onStop={() => void onStop()} />
            {/* The research itself is the assistant's (ADR 0008): where no workflow asks it, a person does, in Teams. */}
            {(run.action === 'Fetch market data' || run.action === 'Build market brief') && <AskInTeams code={home.requisition.code} />}
          </>
        ) : next ? (
          <NextStepBanner
            label={`Step ${STEP_NO[next.tab]} · ${next.state === 'waiting' ? 'waiting for a person' : 'ready for the AI to draft'}`}
            title={next.state === 'waiting' ? `${next.title}: ${next.summary}` : `${next.title}: ${next.summary}`}
            detail={next.detail}
          >
            {next.action?.kind === 'ai' ? (
              <Button appearance="primary" disabled={busy} onClick={() => void onRun((next.action as { action: AiAction }).action)}>
                {next.action.label}
              </Button>
            ) : (
              <Button appearance="primary" onClick={() => onOpen(next.tab)}>
                {next.action?.label ?? 'Review'}
              </Button>
            )}
          </NextStepBanner>
        ) : null}

        <div className={styles.cards}>
          <section className={styles.col} aria-label="Job description">
            <div className={styles.body}>
              <div className={styles.cardHead}>
                <h2 className={styles.h2}>1 · Job description</h2>
                {shownJd && <Chip kind={shownJd.status === 'Approved' ? 'met' : shownJd.status === 'Proposed' ? 'partly' : 'neutral'}>{shownJd.status === 'Proposed' ? 'To approve' : (shownJd.status ?? (shownJd.kind === 'Original' ? 'Original' : 'Draft'))}</Chip>}
              </div>
              {!jds ? (
                <Spinner size="tiny" label="Loading" />
              ) : !shownJd ? (
                <p className={styles.muted}>No job description yet. Add it, and the AI extracts the criteria from it.</p>
              ) : (
                <>
                  <div className={styles.small}>
                    v{shownJd.version}, {shownJd.kind === 'Optimized' ? 'optimized by AI' : 'your original'}
                    {shownJd.approvedBy ? ` · approved by ${shownJd.approvedBy}` : ''}
                  </div>
                  <div className={styles.label}>{shownJd.status === 'Approved' ? 'Posting text' : 'Text'}</div>
                  {!shownJd.text.trim() ? (
                    <p className={styles.muted}>{shownJd.fileName ? `${shownJd.fileName} is being read.` : 'No text yet.'}</p>
                  ) : (
                    <>
                      {/* The whole text of the version shown, so an approved rewrite is read here as it will be posted. */}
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
                    </>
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
            </div>
            <div className={styles.foot}>
              <button type="button" className={styles.link} onClick={() => onOpen('jd')}>
                {!shownJd ? 'Add the job description' : newestJd?.status === 'Proposed' ? 'Review and approve' : 'Read the full JD'}
              </button>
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
          </section>

          <section className={styles.col} aria-label="Criteria">
            <div className={styles.body}>
              <div className={styles.cardHead}>
                <h2 className={styles.h2}>2 · Criteria</h2>
                {criteriaVersion && <Chip kind={criteriaVersion.status === 'Locked' ? 'met' : criteriaVersion.status === 'Proposed' ? 'partly' : 'neutral'}>{criteriaVersion.status === 'Proposed' ? 'To lock' : (criteriaVersion.status ?? 'Draft')}</Chip>}
              </div>
              {criteria === null ? (
                <Spinner size="tiny" label="Loading" />
              ) : !criteriaVersion ? (
                <p className={styles.muted}>No criteria yet. The AI extracts them from the job description; a person locks them.</p>
              ) : (
                <>
                  <div className={styles.small}>
                    v{criteriaVersion.version}, extracted from the JD by AI
                    {criteriaVersion.status === 'Locked' && name(criteriaVersion.lockedById) ? ` · locked by ${name(criteriaVersion.lockedById)}` : ''}
                  </div>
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
                      <div className={mergeClasses(styles.label, styles.labelOut)}>{criteriaVersion.status === 'Proposed' ? 'Recommended to leave out' : 'Left out'} · {out.length}</div>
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
            </div>
            <div className={styles.foot}>
              {criteriaVersion ? (
                <button type="button" className={styles.link} onClick={() => onOpen('criteria')}>
                  {criteriaVersion.status === 'Proposed' ? 'Review and lock' : 'Definitions and evidence rules'}
                </button>
              ) : (
                can('Extract criteria') &&
                !running && (
                  <button type="button" className={styles.link} disabled={busy} onClick={() => void onRun('Extract criteria')}>
                    Extract criteria
                  </button>
                )
              )}
            </div>
          </section>

          <section className={styles.col} aria-label="Market research">
            <div className={styles.body}>
              <div className={styles.cardHead}>
                <h2 className={styles.h2}>3 · Market research</h2>
                {market && <Chip kind={market.brief.status === 'Acknowledged' ? 'met' : market.brief.status === 'Proposed' ? 'partly' : 'neutral'}>{market.brief.status === 'Proposed' ? 'To acknowledge' : (market.brief.status ?? 'Draft')}</Chip>}
              </div>
              {market === undefined ? (
                <Spinner size="tiny" label="Loading" />
              ) : !market || !highlights ? (
                <>
                  <p className={styles.muted}>Not researched yet. The AI looks up pay, open roles and how often each skill is asked for, from the role, location and skill names only. It is advisory.</p>
                  {home.criteria && (
                    <div className={styles.ask}>
                      <AskInTeams code={home.requisition.code} />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className={styles.small}>
                    v{market.brief.version}, researched by AI{market.content.fetch?.fetchedAt ? ` on ${formatDay(market.content.fetch.fetchedAt)}` : ''} · advisory only
                  </div>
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
            </div>
            <div className={styles.foot}>
              {market && (
                <button type="button" className={styles.link} onClick={() => onOpen('market')}>
                  {market.brief.status === 'Proposed' ? 'Read and acknowledge' : `All ${market.content.dataPoints.length} figures and sources`}
                </button>
              )}
              {!running && home.criteria && (
                <button type="button" className={styles.link} disabled={busy} onClick={() => void onRun('Fetch market data')}>
                  {market ? 'Refetch' : 'Research the market'}
                </button>
              )}
            </div>
          </section>
        </div>

        <RoleQuestions data={data} requisitionId={requisitionId} onOpenStandard={onOpenStandard} />
        {r.lastRun && <div className={styles.muted}>Last AI run: {readableTimes(r.lastRun)}</div>}
      </div>
    </div>
  );
}

/** When a run started, read in event handlers only. */
function clock(): number {
  return Date.now();
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
