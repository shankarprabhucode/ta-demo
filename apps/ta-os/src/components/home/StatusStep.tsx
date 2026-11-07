import {
  Body1,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Textarea,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { StatusAction } from '../../domain/home';

/** The status step's button and its confirmation: Interviewing -> Decision pending, Decision pending -> Closed, through ta_Transition. */
export function StatusStep({ step, busy, onConfirm }: { step: StatusAction; busy: boolean; onConfirm: (comment: string) => void }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const closing = step.action === 'CloseRequisition';
  return (
    <>
      <Button appearance="secondary" disabled={busy} onClick={() => setOpen(true)}>
        {closing ? 'Close requisition' : 'Move to Decision'}
      </Button>
      {open && (
        <Dialog open onOpenChange={(_, d) => !d.open && setOpen(false)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{closing ? 'Close this requisition' : 'Move to Decision'}</DialogTitle>
              <DialogContent>
                <Body1>
                  {closing
                    ? 'The requisition is closed for good: no more AI actions, interviews or decisions on it.'
                    : 'Every scorecard is in. The requisition moves to Decision and AI actions stop.'}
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
                  {closing ? 'Close requisition' : 'Move to Decision'}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </>
  );
}
