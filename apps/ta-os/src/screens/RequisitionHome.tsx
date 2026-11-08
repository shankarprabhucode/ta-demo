import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { History20Regular, People20Regular, Sparkle20Regular, TaskListSquareLtr20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { GovernedArtifacts } from '../components/home/GovernedArtifacts';
import { LifecycleRail } from '../components/home/LifecycleRail';
import { StatusStep } from '../components/home/StatusStep';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { ActivityList } from '../components/ui/ActivityList';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { StatusBanner } from '../components/ui/Parts';
import type { AiAction, HomeData, Requisition, RunState, TaOsData, TeamRole } from '../data/types';
import { daysSince, plural, readableTimes } from '../domain/format';
import { aiActionStates, runFinished, runStatusAction, startAction, statusAction } from '../domain/home';
import { awaitingOutcome, decisions, rolesOn, type Decision } from '../domain/work';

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
  next: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '16px' },
  person: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, padding: '16px 20px' },
  me: { borderLeft: `4px solid ${C.stage}` },
  personHead: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  item: { display: 'flex', flexDirection: 'column', gap: '2px' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  aiList: { listStyle: 'none', margin: 0, padding: 0 },
  aiRow: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    padding: '12px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
  },
  aiText: { flex: 1, display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  off: { color: '#767676' },
  rail: { padding: '16px 20px' },
  lastRun: { color: C.muted, whiteSpace: 'pre-wrap' },
});

type Message = { intent: 'success' | 'error' | 'warning'; text: string };

export function RequisitionHome({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onOpen,
  onLoaded,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  onOpen: (tab: Tab) => void;
  /** Told the requisition after each load, so the header above shows its current name, stage and people. */
  onLoaded?: (r: RequisitionHeading) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [loads, setLoads] = useState(0);
  const [run, setRun] = useState<{ action: string; started: RunState; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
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
        setMessage({ intent: 'warning', text: `${run.action} is still running after 5 minutes. Refresh later to see the result.` });
        return;
      }
      data
        .readRun(requisitionId)
        .then((now) => {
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
  const codes = useMemo(() => Object.fromEntries((home?.applications ?? []).map((c) => [c.id, c.code])), [home]);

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

  const onStatusStep = async (comment: string) => {
    const step = home ? statusAction(home) : null;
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
  const blocked = all.find((d) => d.type === 'RecordOutcome' && d.blocker);
  const step = statusAction(home);
  const mine = all.filter((d) => d.assigneeId === actorId && !d.blocker);

  // One card per person with open decisions; the viewer's own first.
  const people = new Map<string, { name: string; role: string; items: Decision[] }>();
  for (const d of all) {
    const key = d.assigneeId ?? d.assignee;
    const p = people.get(key) ?? { name: d.assignee, role: d.role, items: [] };
    p.items.push(d);
    people.set(key, p);
  }
  const cards = [...people.entries()].sort(([a], [b]) => Number(b === actorId) - Number(a === actorId));
  const roles = rolesOn(home, actorId);
  const ai = aiActionStates(home).map((s) => ({ ...s, primary: s.primary && mine.length === 0 }));

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        <section className={mergeClasses(page.card, styles.rail)} aria-label="Stage">
          <LifecycleRail status={r.status} day={daysSince(stageStart, now)} />
        </section>

        {blocked && (
          <StatusBanner
            tone="waiting"
            label="Status"
            lead={`Waiting on ${plural(awaitingOutcome(home).reduce((n, c) => n + home.cards.filter((x) => x.applicationId === c.id && !x.submitted).length, 0), 'scorecard')} before an outcome can be recorded.`}
            actions={
              <Button appearance="transparent" onClick={() => onOpen('ratings')}>
                See ratings
              </Button>
            }
          >
            {blocked.blocker}
          </StatusBanner>
        )}
        {step && !(step.action === 'AllScorecardsIn' && !step.enabled) && (
          <StatusBanner
            tone="info"
            label="Next stage"
            lead={step.action === 'AllScorecardsIn' ? 'Every scorecard is in.' : 'The requisition is at Decision.'}
            actions={<StatusStep step={step} busy={busy} onConfirm={(c) => void onStatusStep(c)} />}
          >
            {step.note}
          </StatusBanner>
        )}

        {cards.length > 0 && (
          <SectionCard title="What happens next" icon={<People20Regular />}>
            <div className={styles.next}>
              {cards.map(([key, p]) => {
                const me = key === actorId;
                const ready = p.items.filter((d) => !d.blocker);
                const lead = ready[0] ?? p.items[0]!;
                return (
                  <section key={key} aria-label={me ? 'You' : p.name} className={mergeClasses(page.card, styles.person, me && styles.me)}>
                    <div className={styles.personHead}>
                      <Text weight="semibold">{me ? `You · ${p.name}` : `${p.name} · ${p.role.toLowerCase()}`}</Text>
                      {ready.length > 0 ? <Chip kind={lead.sla.kind}>{lead.sla.text}</Chip> : <Chip kind="neutral">Blocked</Chip>}
                    </div>
                    {p.items.map((d) => (
                      <div key={d.title} className={styles.item}>
                        <Text weight="semibold">{d.title}</Text>
                        <Caption1 className={styles.muted}>{d.blocker ? `Blocked: ${d.blocker}` : d.scope}</Caption1>
                      </div>
                    ))}
                    <div className={styles.actions}>
                      {ready.length > 0 && me ? (
                        <Button appearance="primary" onClick={() => onOpen(lead.target.kind as Tab)}>
                          {lead.verb}
                        </Button>
                      ) : (
                        <Button appearance="secondary" onClick={() => onOpen(lead.target.kind as Tab)}>
                          {lead.verb}
                        </Button>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
            {!roles.hiringManager && !roles.recruiter && (
              <Caption1 className={styles.muted}>You are not the recruiter or hiring manager on this requisition; anything you decide is logged under your name.</Caption1>
            )}
          </SectionCard>
        )}

        <SectionCard title="Governed artifacts" icon={<TaskListSquareLtr20Regular />}>
          <Body1 className={styles.muted}>Every artifact is drafted by AI and decided by a person. Nothing goes live without the human decision.</Body1>
          <GovernedArtifacts home={home} leftOut={leftOut} onOpen={onOpen} />
        </SectionCard>

        <SectionCard title="Draft with AI" icon={<Sparkle20Regular />}>
          <Body1 className={styles.muted}>Each run produces a proposal for a person to approve, lock or publish. The AI records nothing on its own.</Body1>
          <ul className={styles.aiList} aria-label="AI actions">
            {ai.map((a) => (
              <li key={a.action} className={styles.aiRow}>
                <div className={styles.aiText}>
                  <Text weight="semibold" className={mergeClasses(!a.available && styles.off)}>
                    {a.action}
                  </Text>
                  <Caption1 className={a.available ? styles.muted : styles.off}>{a.context}</Caption1>
                </div>
                <Button
                  appearance={a.primary ? 'primary' : 'secondary'}
                  disabled={!a.available || busy || run !== null}
                  onClick={() => void onRun(a.action)}
                  aria-label={a.action}
                >
                  {run?.action === a.action ? <Spinner size="tiny" label="Running…" /> : 'Run'}
                </Button>
              </li>
            ))}
          </ul>
          {run && <Body1>{run.action} is running. This page checks every 10 seconds.</Body1>}
          {r.lastRun && <Caption1 className={styles.lastRun}>Last run: {readableTimes(r.lastRun)}</Caption1>}
        </SectionCard>

        <SectionCard
          title="Activity"
          icon={<History20Regular />}
          aside={
            <Button appearance="transparent" onClick={() => onOpen('activity')}>
              Full activity log
            </Button>
          }
        >
          <ActivityList log={home.log} users={home.users} codes={codes} limit={6} />
        </SectionCard>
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
