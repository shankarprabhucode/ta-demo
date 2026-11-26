import { Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { People20Regular, TaskListSquareLtr20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HiringWorkflow } from '../components/home/HiringWorkflow';
import { ROLE_SECTIONS, firstRoleSection, workflowSteps, type RoleSection, type StepTab } from '../domain/workflow';
import { LifecycleRail } from '../components/home/LifecycleRail';
import { StatusStep } from '../components/home/StatusStep';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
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
  /** The hiring team besides the primary people (ADR 0006). */
  team?: { userId: string; name: string; role: TeamRole }[];
}

type Tab = 'jd' | 'criteria' | 'market' | 'queues' | 'kit' | 'ratings' | 'activity';

const POLL_MS = 10_000;
const POLL_LIMIT_MS = 5 * 60_000;

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  action: {
    display: 'grid',
    gridTemplateColumns: '150px 1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'center',
    padding: '12px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
    '@media (max-width: 640px)': { gridTemplateColumns: '1fr' },
  },
  text: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  muted: { color: C.muted },
  rail: { padding: '12px 20px' },
  lastRun: { color: C.muted, whiteSpace: 'pre-wrap' },
  // One screen (Overview): the stage across the top, then the overview on the left and the open step's page beside it.
  shell: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', backgroundColor: '#F3F4F6' },
  top: { padding: '16px 24px 0', display: 'flex', flexDirection: 'column', gap: '12px' },
  panes: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    '@media (max-width: 960px)': { flexDirection: 'column', overflowY: 'auto' },
  },
  aside: {
    width: '380px',
    flexShrink: 0,
    overflowY: 'auto',
    padding: '20px 0 24px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    '@media (max-width: 960px)': { width: 'auto', overflowY: 'visible', padding: '16px 24px 0' },
  },
  main: { flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', '@media (max-width: 960px)': { flex: 'none' } },
  actionCompact: { gridTemplateColumns: '1fr', gap: '6px', '@media (max-width: 640px)': { gridTemplateColumns: '1fr' } },
  actionButton: { justifySelf: 'start' },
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
  const stageStart = home.log
    .filter((l) => l.kind === 'Transition' && !l.applicationId && l.to === r.status)
    .map((l) => l.occurredAt)
    .sort()
    .at(-1);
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

  return (
    <div className={styles.shell}>
      <div className={styles.top}>
        <section className={mergeClasses(page.card, styles.rail)} aria-label="Stage">
          <LifecycleRail status={r.status} day={daysSince(stageStart, now)} />
        </section>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {step && !((step.action === 'AllScorecardsIn' || step.action === 'AllFeedbackIn') && !step.enabled) && (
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
      <div className={styles.panes}>
        <aside className={styles.aside} aria-label="Overview">
          {actions.length > 0 && (
            <SectionCard
              title="Next actions"
              icon={<People20Regular />}
              aside={<Caption1 className={styles.muted}>{actions.filter((d) => !d.blocker).length} ready · {actions.filter((d) => d.blocker).length} blocked</Caption1>}
            >
              <ul className={styles.list} aria-label="Next actions">
                {actions.map((d, i) => {
                  const me = d.assigneeId === actorId;
                  return (
                    <li key={`${d.type}:${d.title}`} className={mergeClasses(styles.action, styles.actionCompact)}>
                      <span>{d.blocker ? <Chip kind="neutral">Blocked</Chip> : <Chip kind={d.sla.kind}>{d.sla.text}</Chip>}</span>
                      <div className={styles.text}>
                        <Text weight="semibold">{d.title}</Text>
                        <Caption1 className={styles.muted}>
                          {[me ? 'You' : `${d.assignee} · ${d.role.toLowerCase()}`, d.blocker ?? d.scope].join(' · ')}
                        </Caption1>
                      </div>
                      <Button
                        size="small"
                        className={styles.actionButton}
                        appearance={i === 0 && me && !d.blocker ? 'primary' : d.blocker ? 'transparent' : 'secondary'}
                        onClick={() => open(d.target.kind as Tab)}
                      >
                        {d.blocker ? 'See why' : d.verb}
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {!roles.hiringManager && !roles.recruiter && (
                <Caption1 className={styles.muted}>You are not the recruiter or hiring manager on this requisition; anything you decide is logged under your name.</Caption1>
              )}
            </SectionCard>
          )}
          <SectionCard title="Hiring workflow" icon={<TaskListSquareLtr20Regular />}>
            <Caption1 className={styles.muted}>AI drafts each step; nothing goes live without a person&apos;s decision. Pick a step to open it here.</Caption1>
            <HiringWorkflow
              steps={steps}
              running={(run?.action as AiAction | undefined) ?? null}
              busy={busy}
              onRun={(action) => void onRun(action)}
              onOpen={open}
              compact
              selected={shown}
            />
            {run && <RunningNote action={run.action} startedAt={run.at} busy={busy} onStop={() => void onStop()} />}
            {r.lastRun && <Caption1 className={styles.lastRun}>Last AI run: {readableTimes(r.lastRun)}</Caption1>}
          </SectionCard>
        </aside>
        <main className={styles.main} aria-label="Open step">
          {renderSection(shown, reloadKey + loads, () => setLoads((n) => n + 1))}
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
