import {
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { StatusAction } from '../../domain/home';

const useStyles = makeStyles({
  row: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** The person's status step on Home: Interviewing -> Decision pending, Decision pending -> Closed, through ta_Transition. */
export function StatusStep({ step, busy, onConfirm }: { step: StatusAction; busy: boolean; onConfirm: (comment: string) => void }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const closing = step.action === 'CloseRequisition';
  return (
    <div className={styles.row}>
      <Button appearance={closing ? 'secondary' : 'primary'} disabled={!step.enabled || busy} onClick={() => setOpen(true)}>
        {step.label}
      </Button>
      {step.note && <Caption1 className={styles.muted}>{step.note}</Caption1>}
      {open && (
        <Dialog open onOpenChange={(_, d) => !d.open && setOpen(false)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{closing ? 'Close this requisition' : 'Move to Decision pending'}</DialogTitle>
              <DialogContent>
                <Body1>
                  {closing
                    ? 'The requisition is closed for good: no more AI actions, interviews or decisions on it.'
                    : 'Every scorecard is in. The requisition moves to Decision pending and AI actions stop.'}
                </Body1>
                {step.note && closing && <Body1>{step.note}</Body1>}
                <Field label="Comment">
                  <Textarea value={comment} maxLength={2000} onChange={(_, d) => setComment(d.value)} />
                </Field>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  appearance="primary"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false);
                    onConfirm(comment);
                  }}
                >
                  {step.label}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </div>
  );
}
