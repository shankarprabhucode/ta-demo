import { Badge, Body1, Caption1, MessageBar, MessageBarBody, Spinner, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { AiActions } from '../components/home/AiActions';
import { ArtifactSummary } from '../components/home/ArtifactSummary';
import { formatTime } from '../components/home/format';
import { PendingList } from '../components/home/PendingList';
import { StageTrack } from '../components/home/StageTrack';
import { StatusStep } from '../components/home/StatusStep';
import { Timeline } from '../components/home/Timeline';
import type { AiAction, HomeData, RunState, TaOsData } from '../data/types';
import { pendingDecisions, runFinished, runStatusAction, startAction, statusAction } from '../domain/home';

const POLL_MS = 10_000;
const POLL_LIMIT_MS = 5 * 60_000;

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL },
  page: { maxWidth: '1100px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXL },
  head: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  title: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
  twoCol: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: tokens.spacingHorizontalXXL },
});

type Message = { intent: 'success' | 'error' | 'warning'; text: string };

export function RequisitionHome({
  data,
  requisitionId,
  actorId,
  reloadKey,
  recordUrl,
  onOpenQueues,
  onOpenCriteria,
  onOpenRatings,
  onOpenKit,
  onOpenMarket,
  onOpenJd,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  recordUrl: (table: string, id: string) => string | null;
  onOpenQueues: () => void;
  onOpenCriteria: () => void;
  onOpenRatings: () => void;
  onOpenKit: () => void;
  onOpenMarket: () => void;
  onOpenJd: () => void;
}) {
  const styles = useStyles();
  const [home, setHome] = useState<HomeData | null>(null);
  const [loads, setLoads] = useState(0);
  const [run, setRun] = useState<{ action: string; started: RunState; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((h) => {
        if (cancelled) return;
        setHome(h);
        // A run started elsewhere (back office, another tab) is followed here too.
        const pressed = h.requisition.requestedAction;
        setRun((current) =>
          current ?? (pressed ? { action: pressed, started: { requestedAction: pressed, lastRun: h.requisition.lastRun, rowVersion: null }, at: Date.now() } : null),
        );
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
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
        setMessage({ intent: 'warning', text: `${run.action} is still running after 5 minutes. Refresh later to see the result.` });
        return;
      }
      data
        .readRun(requisitionId)
        .then((now) => {
          if (!runFinished(run.started, now)) return;
          clearInterval(timer);
          setRun(null);
          setMessage({ intent: 'success', text: `${run.action} finished.` });
          setLoads((n) => n + 1);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [data, requisitionId, run]);

  const pending = useMemo(() => (home ? pendingDecisions(home) : []), [home]);
  const codes = useMemo(() => Object.fromEntries((home?.candidates ?? []).map((c) => [c.id, c.code])), [home]);

  const onRun = async (action: AiAction) => {
    if (!home) return;
    setBusy(true);
    setMessage(null);
    try {
      const { requisition: r } = home;
      const started = await startAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, action);
      setRun({ action, started, at: Date.now() });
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
      setMessage({ intent: 'success', text: step.action === 'CloseRequisition' ? 'Requisition closed.' : 'Moved to Decision pending.' });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  if (!home) {
    return (
      <div className={styles.root}>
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
  const person = (id: string | null) => (id && home.users[id]) || 'not set';

  return (
    <div className={styles.root}>
      <div className={styles.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        <header className={styles.head}>
          <div className={styles.title}>
            <Title2>
              {r.code} {r.name}
            </Title2>
            <Badge appearance="filled" color="brand">
              {r.status ?? 'Not opened'}
            </Badge>
          </div>
          <Body1 className={styles.muted}>
            {[r.level, r.location].filter(Boolean).join(' · ')}
            {r.openedAt ? ` · opened ${formatTime(r.openedAt)}` : ''}
          </Body1>
          <Caption1 className={styles.muted}>
            Hiring manager {person(r.hiringManagerId)} · Recruiter {person(r.recruiterId)}
          </Caption1>
        </header>
        <StageTrack status={r.status} />
        {statusAction(home) && <StatusStep step={statusAction(home)!} busy={busy} onConfirm={(c) => void onStatusStep(c)} />}
        <ArtifactSummary home={home} recordUrl={recordUrl} onOpenQueues={onOpenQueues} onOpenMarket={onOpenMarket} onOpenJd={onOpenJd} />
        <div className={styles.twoCol}>
          <PendingList items={pending} recordUrl={recordUrl} onOpenQueues={onOpenQueues} onOpenCriteria={onOpenCriteria} onOpenRatings={onOpenRatings} onOpenKit={onOpenKit} onOpenMarket={onOpenMarket} onOpenJd={onOpenJd} />
          <AiActions status={r.status} running={run?.action ?? null} lastRun={r.lastRun} busy={busy} onRun={(a) => void onRun(a)} />
        </div>
        <Timeline log={home.log} users={home.users} codes={codes} />
      </div>
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
