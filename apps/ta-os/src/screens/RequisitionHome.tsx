import { MessageBar, MessageBarBody, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HiringWorkflow } from '../components/home/HiringWorkflow';
import { ROLE_SECTIONS, firstRoleSection, workflowSteps, type RoleSection, type StepTab } from '../domain/workflow';
import { StatusStep } from '../components/home/StatusStep';
import { OneCard, usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { StatusBanner } from '../components/ui/Parts';
import type { AiAction, HomeData, InterviewRow, Requisition, RunState, TaOsData, TeamRole } from '../data/types';
import { daysSince, readableTimes } from '../domain/format';
import { aiActionStates, chainedTo, runFinished, runStatusAction, startAction, statusAction, stopAction } from '../domain/home';
import { RunningNote } from '../components/page/RunningNote';
import { decisions, rolesOn, type Decision } from '../domain/work';

/** What the requisition header shows: the requisition and its people, by name. */
export interface RequisitionHeading extends Requisition {
  level: string | null;
  location: string | null;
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

type Tab = 'jd' | 'criteria' | 'market' | 'queues' | 'kit' | 'ratings' | 'activity';

const POLL_MS = 10_000;
const POLL_LIMIT_MS = 5 * 60_000;

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '14px' },
  action: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', padding: '0 14px' },
  actionTitle: { fontSize: '13.5px', lineHeight: '19px', fontWeight: tokens.fontWeightSemibold, color: C.text },
  caption: { fontSize: '12.5px', lineHeight: '17px', color: C.muted },
  heading: { fontSize: '13px', fontWeight: tokens.fontWeightSemibold, color: '#404040', margin: 0, padding: '0 14px' },
  note: { fontSize: '12.5px', lineHeight: '18px', color: C.muted, padding: '0 14px', whiteSpace: 'pre-wrap' },
  group: { display: 'flex', flexDirection: 'column', gap: '10px' },
  // One screen (Overview): the workflow on the left, the open step's page as one card beside it.
  shell: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', backgroundColor: '#F5F6F8' },
  top: { width: '100%', maxWidth: '1392px', margin: '0 auto', boxSizing: 'border-box', padding: '16px 24px 0', display: 'flex', flexDirection: 'column', gap: '12px' },
  panes: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    width: '100%',
    maxWidth: '1392px',
    margin: '0 auto',
    boxSizing: 'border-box',
    '@media (max-width: 960px)': { flexDirection: 'column', overflowY: 'auto' },
  },
  aside: {
    width: '312px',
    flexShrink: 0,
    overflowY: 'auto',
    padding: '24px 0 24px 10px',
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
    '@media (max-width: 960px)': { width: 'auto', overflowY: 'visible', padding: '16px 10px 0' },
  },
  main: { flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', '@media (max-width: 960px)': { flex: 'none' } },
});

type Message = { intent: 'success' | 'error' | 'warning'; text: string };

export function RequisitionHome({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onOpen,
  onLoaded,
  section,
  onSection,
  renderSection,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  onOpen: (tab: Tab) => void;
  /** The step open beside the overview; null: the one that waits for a person, else the one the AI can start. */
  section: RoleSection | null;
  onSection: (section: RoleSection) => void;
  /** The open step's page. Its reload key moves on when the overview reloads, and it says when it changed something. */
  renderSection: (section: RoleSection, reloadKey: number, onChanged: () => void) => ReactNode;
  /** Told the requisition after each load, so the header above shows its current name, stage and people. */
  onLoaded?: (r: RequisitionHeading) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [leftOut, setLeftOut] = useState<string[]>([]);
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
          setMessage({ intent: 'success', text: `${run.action} finished. Its draft waits for a person's decision.` });
          setLoads((n) => n + 1);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [data, requisitionId, run]);

  const all = useMemo(() => (home ? decisions(home, now) : []), [home, now]);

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
  const step = statusAction(home, interviews);
  const mine = all.filter((d) => d.assigneeId === actorId && !d.blocker);

  // Every open decision once: yours that are ready first, then others' that are ready, then what is blocked and why.
  const rank = (d: Decision) => (d.blocker ? 2 : d.assigneeId === actorId ? 0 : 1);
  const actions = [...all].sort((a, b) => rank(a) - rank(b) || (b.ageDays ?? -1) - (a.ageDays ?? -1));
  const roles = rolesOn(home, actorId);
  const ai = aiActionStates(home).map((s) => ({ ...s, primary: s.primary && mine.length === 0 }));
  const steps = workflowSteps(home, ai, leftOut);
  const isSection = (tab: string): tab is RoleSection => (ROLE_SECTIONS as readonly string[]).includes(tab);
  const open = (tab: StepTab | Tab) => (isSection(tab) ? onSection(tab) : onOpen(tab as Tab));
  // No step chosen yet: the one that waits for a person, else the one the AI can start, else the JD.
  const shown = section ?? firstRoleSection(steps);

  const banner = step && !((step.action === 'AllScorecardsIn' || step.action === 'AllFeedbackIn') && !step.enabled);

  return (
    <div className={styles.shell}>
      {(message || banner) && (
        <div className={styles.top}>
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
        </div>
      )}
      <div className={styles.panes}>
        <aside className={styles.aside} aria-label="Overview">
          <section className={styles.group} aria-label="Hiring workflow">
            <h2 className={styles.heading}>Hiring workflow</h2>
            <HiringWorkflow
              steps={steps}
              running={(run?.action as AiAction | undefined) ?? null}
              busy={busy}
              onRun={(action) => void onRun(action)}
              onOpen={open}
              selected={shown}
            />
            {run && <RunningNote action={run.action} startedAt={run.at} busy={busy} onStop={() => void onStop()} />}
            <span className={styles.note}>AI drafts each step. Nothing goes live without a person&apos;s decision.</span>
            {r.lastRun && <span className={styles.note}>Last AI run: {readableTimes(r.lastRun)}</span>}
          </section>
          {actions.length > 0 && (
            <section className={styles.group} aria-label="Next actions">
              <h2 className={styles.heading}>
                Next actions · {actions.filter((d) => !d.blocker).length} ready, {actions.filter((d) => d.blocker).length} blocked
              </h2>
              <ul className={styles.list} aria-label="Next actions">
                {actions.map((d) => {
                  const me = d.assigneeId === actorId;
                  return (
                    <li key={`${d.type}:${d.title}`} className={styles.action}>
                      {d.blocker ? (
                        <Chip kind="neutral" size="small">
                          Blocked
                        </Chip>
                      ) : (
                        <Chip kind={d.sla.kind} size="small">
                          {d.sla.text}
                        </Chip>
                      )}
                      <span className={styles.actionTitle}>{d.title}</span>
                      <span className={styles.caption}>{[me ? 'You' : `${d.assignee} · ${d.role.toLowerCase()}`, d.blocker ?? d.scope].join(' · ')}</span>
                      <button type="button" className={page.link} onClick={() => open(d.target.kind as Tab)}>
                        {d.blocker ? 'See why' : d.verb}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {!roles.hiringManager && !roles.recruiter && (
                <span className={styles.note}>You are not the recruiter or hiring manager on this requisition; anything you decide is logged under your name.</span>
              )}
            </section>
          )}
        </aside>
        <main className={styles.main} aria-label="Open step">
          <OneCard.Provider value={true}>{renderSection(shown, reloadKey + loads, () => setLoads((n) => n + 1))}</OneCard.Provider>
        </main>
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
