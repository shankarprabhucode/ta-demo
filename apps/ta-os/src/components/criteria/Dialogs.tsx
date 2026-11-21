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
  Input,
  Radio,
  RadioGroup,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { CriteriaDecision, CriterionDetail, CriterionEdit } from '../../data/types';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

export function EditDialog({
  criterion,
  busy,
  error,
  onSave,
  onCancel,
}: {
  /** Null adds a new criterion. */
  criterion: CriterionDetail | null;
  busy: boolean;
  error: string | null;
  onSave: (edit: CriterionEdit) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [edit, setEdit] = useState<CriterionEdit>({
    text: criterion?.text ?? '',
    mustHave: criterion?.mustHave ?? true,
    definition: criterion?.definition ?? '',
    evidenceRule: criterion?.evidenceRule ?? '',
  });
  const [empty, setEmpty] = useState(false);

  const save = () => {
    if (!edit.text.trim()) {
      setEmpty(true);
      return;
    }
    onSave(edit);
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{criterion ? `Edit criterion ${criterion.ordinal}` : 'Add criterion'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Field label="Criterion" required validationMessage={empty ? 'Enter the criterion text first.' : undefined}>
              <Input
                value={edit.text}
                maxLength={400}
                onChange={(_, d) => {
                  setEdit({ ...edit, text: d.value });
                  setEmpty(false);
                }}
              />
            </Field>
            <Field label="Type">
              <RadioGroup layout="horizontal" value={edit.mustHave ? 'must' : 'nice'} onChange={(_, d) => setEdit({ ...edit, mustHave: d.value === 'must' })}>
                <Radio value="must" label="Must have" />
                <Radio value="nice" label="Nice to have" />
              </RadioGroup>
            </Field>
            <Field label="Definition">
              <Textarea value={edit.definition} maxLength={2000} onChange={(_, d) => setEdit({ ...edit, definition: d.value })} />
            </Field>
            <Field label="Evidence rule" hint="What a resume must show for Met">
              <Textarea value={edit.evidenceRule} maxLength={2000} onChange={(_, d) => setEdit({ ...edit, evidenceRule: d.value })} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button appearance="primary" onClick={save} disabled={busy}>
              {criterion ? 'Save' : 'Add criterion'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

export function DecisionDialog({
  decision,
  version,
  keeping,
  leavingOut,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  decision: CriteriaDecision;
  version: number;
  keeping: number;
  leavingOut: string[];
  busy: boolean;
  error: string | null;
  onConfirm: (comment: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [comment, setComment] = useState('');
  const [missing, setMissing] = useState(false);
  const lock = decision === 'LockCriteria';

  const confirm = () => {
    if (!lock && !comment.trim()) {
      setMissing(true);
      return;
    }
    onConfirm(comment);
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{lock ? `Lock criteria v${version}` : `Request changes to criteria v${version}`}</DialogTitle>
          <DialogContent className={styles.form}>
            {lock ? (
              <>
                <Body1>
                  {keeping} {keeping === 1 ? 'criterion goes' : 'criteria go'} into the lock. Screening evidence and the interview kit are built
                  from them, and the version cannot be edited afterwards.
                </Body1>
                <Body1>Left out: {leavingOut.length === 0 ? 'none' : leavingOut.join('; ')}</Body1>
              </>
            ) : (
              <Body1>The version goes back to Draft. Say what should change.</Body1>
            )}
            <Field
              label="Comment"
              required={!lock}
              validationMessage={missing ? 'Enter a comment first.' : undefined}
            >
              <Textarea
                value={comment}
                maxLength={2000}
                onChange={(_, d) => {
                  setComment(d.value);
                  setMissing(false);
                }}
              />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button appearance="primary" onClick={confirm} disabled={busy}>
              {lock ? 'Lock criteria' : 'Request changes'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
