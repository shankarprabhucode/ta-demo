import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { Sparkle20Regular } from '@fluentui/react-icons';
import { useContext, useEffect, useState } from 'react';
import type { AiAction, HomeData, RunState, TaOsData } from '../../data/types';
import { aiActionStates, chainedTo, runFinished, startAction, stopAction } from '../../domain/home';
import { RunningNote } from './RunningNote';
import { Callout, SectionCard } from './Page';
import { OneCard } from './styles';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: C.muted },
});

const POLL_MS = 10_000;
const POLL_LIMIT_MS = 5 * 60_000;

/**
 * An empty step page's way forward: the AI action that drafts it, when it can run, or why not. It presses the same
 * button as Overview (Requested action) and tells the page when the run is over, so the page reloads with the draft.
 */
export function StartAiStep({
  data,
  requisitionId,
  action,
  title,
  text,
  onDone,
  tone = 'info',
}: {
  data: TaOsData;
  requisitionId: string;
  action: AiAction;
  title: string;
  /** What the step is for, in a sentence. */
  text: string;
  onDone: () => void;
  /** In a one-card page it draws as the page's banner: amber when something has to change, blue otherwise. */
  tone?: 'warning' | 'info';
}) {
  const styles = useStyles();
  const one = useContext(OneCard);
  const [home, setHome] = useState<HomeData | null>(null);
  const [run, setRun] = useState<{ started: RunState; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((h) => {
        if (cancelled) return;
        setHome(h);
        // A run started elsewhere (Overview, another tab) is followed here too.
        const pressed = h.requisition.requestedAction;
        if (pressed) setRun({ started: { requestedAction: pressed, lastRun: h.requisition.lastRun, rowVersion: null }, at: Date.now() });
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId]);

  useEffect(() => {
    if (!run) return;
    const timer = setInterval(() => {
      if (Date.now() - run.at > POLL_LIMIT_MS) {
        clearInterval(timer);
        setRun(null);
        setError(`${action} is still running after 5 minutes. Refresh later, or see the last run on Overview.`);
        return;
      }
      data
        .readRun(requisitionId)
        .then((now) => {
          const next = chainedTo(run.started, now);
          if (next) {
            // This step's draft is in and the process goes on (the kit presses Optimize JD): show the draft.
            clearInterval(timer);
            setRun(null);
            onDone();
            return;
          }
          if (!runFinished(run.started, now)) return;
          clearInterval(timer);
          setRun(null);
          if (now.lastRun?.includes('FAILED')) setError(now.lastRun);
          else onDone();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [data, requisitionId, run, action, onDone]);

  const state = home ? aiActionStates(home).find((a) => a.action === action) : undefined;
  const start = async () => {
    if (!home) return;
    setBusy(true);
    setError(null);
    try {
      const r = home.requisition;
      const started = await startAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, action);
      setRun({ started, at: Date.now() });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = () =>
    void (async () => {
      setBusy(true);
      try {
        await stopAction(data, requisitionId);
        setRun(null);
        setHome(await data.loadHome(requisitionId));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    })();

  if (one) {
    return (
      <>
        <Callout
          tone={tone}
          title={title}
          action={
            home && !run && state?.available ? (
              <Button appearance="primary" disabled={busy} onClick={() => void start()}>
                {action}
              </Button>
            ) : undefined
          }
        >
          {text}
        </Callout>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {run && <RunningNote action={run.started.requestedAction ?? action} startedAt={run.at} busy={busy} onStop={stop} />}
      </>
    );
  }

  return (
    <SectionCard title={title} icon={<Sparkle20Regular />}>
      <Body1>{text}</Body1>
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {!home ? (
        <Spinner size="small" label="Checking what can run" />
      ) : run ? (
        <RunningNote
          action={run.started.requestedAction ?? action}
          startedAt={run.at}
          busy={busy}
          onStop={stop}
        />
      ) : state?.available ? (
        <div className={styles.row}>
          <Button appearance="primary" icon={<Sparkle20Regular />} disabled={busy} onClick={() => void start()}>
            {action}
          </Button>
          <Caption1 className={styles.muted}>{state.context} The AI drafts it; a person reviews it before it is used.</Caption1>
        </div>
      ) : (
        <Caption1 className={styles.muted}>{state ? state.context.replace(/^Not available · /, 'Not yet: ') : ''}</Caption1>
      )}
    </SectionCard>
  );
}
