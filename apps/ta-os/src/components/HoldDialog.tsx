import {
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

export function HoldDialog({
  code,
  busy,
  onConfirm,
  onCancel,
}: {
  code: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const confirm = () => {
    if (!reason.trim()) {
      setError('Enter a reason first.');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Put {code} on hold</DialogTitle>
          <DialogContent>
            <Field label="Reason" required validationMessage={error} validationState={error ? 'error' : 'none'}>
              <Textarea
                value={reason}
                maxLength={4000}
                onChange={(_, d) => {
                  setReason(d.value);
                  setError(null);
                }}
              />
            </Field>
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button appearance="primary" onClick={confirm} disabled={busy}>
              Put on hold
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
