import { Body1, Button, Caption1, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import { STUCK_AFTER_MS } from '../../domain/home';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  box: { display: 'flex', flexDirection: 'column', gap: '4px' },
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  hint: { color: C.notMet.text },
  muted: { color: C.muted },
});

/**
 * An AI action waiting to finish: what is running, a Stop that clears the request so it can be run again, and after a
 * while a hint that nothing has picked it up (most often its flow is off or not licensed).
 */
export function RunningNote({ action, startedAt, busy, onStop }: { action: string; startedAt: number; busy: boolean; onStop: () => void }) {
  const styles = useStyles();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  const stuck = now - startedAt > STUCK_AFTER_MS;
  return (
    <div className={styles.box} role="status" aria-label="AI action running">
      <div className={styles.row}>
        <Spinner size="tiny" />
        <Body1>{action} is running. This page checks every 10 seconds.</Body1>
        <Button size="small" appearance="secondary" icon={<Dismiss16Regular />} disabled={busy} onClick={onStop}>
          Stop
        </Button>
      </div>
      {stuck && (
        <Caption1 className={styles.hint}>
          Nothing has picked this up yet. Its flow may be off or not licensed (Solutions → TA OS → Cloud flows → TA - {action}). Stop, fix it, then run
          it again.
        </Caption1>
      )}
      {!stuck && <Caption1 className={styles.muted}>Stop cancels the request so you can run it again; a run that already started may still finish.</Caption1>}
    </div>
  );
}
