import { Body1, Button, Caption1, Spinner, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';
import { AI_ACTIONS, type AiAction, type RequisitionStatus } from '../../data/types';
import { suggestedActions } from '../../domain/home';

const useStyles = makeStyles({
  buttons: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', margin: `${tokens.spacingVerticalS} 0` },
  lastRun: { whiteSpace: 'pre-wrap', color: tokens.colorNeutralForeground2 },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function AiActions({
  status,
  running,
  lastRun,
  busy,
  onRun,
}: {
  status: RequisitionStatus | null;
  running: string | null;
  lastRun: string | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
}) {
  const styles = useStyles();
  const suggested = suggestedActions(status);
  return (
    <section aria-label="AI actions">
      <Subtitle2>AI actions</Subtitle2>
      <Caption1 className={styles.muted} as="p">
        Each one drafts a proposal for a person to review. Nothing is decided by the AI.
      </Caption1>
      <div className={styles.buttons}>
        {AI_ACTIONS.map((action) => (
          <Button
            key={action}
            appearance={suggested[0] === action ? 'primary' : 'secondary'}
            disabled={busy || running !== null || status === 'Decision pending' || status === 'Closed'}
            onClick={() => onRun(action)}
          >
            {running === action ? <Spinner size="tiny" label={`${action}…`} /> : action}
          </Button>
        ))}
      </div>
      {running && <Body1>{running} is running. This page checks every 10 seconds.</Body1>}
      {lastRun && (
        <Caption1 className={styles.lastRun} as="p">
          Last run: {lastRun}
        </Caption1>
      )}
    </section>
  );
}
