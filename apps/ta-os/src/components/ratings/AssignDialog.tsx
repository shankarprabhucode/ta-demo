import {
  Body1,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Dropdown,
  Field,
  Input,
  Option,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';

const useStyles = makeStyles({ form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM } });

export function AssignDialog({
  code,
  kitVersion,
  people,
  busy,
  error,
  onAssign,
  onCancel,
}: {
  code: string;
  kitVersion: number | null;
  people: { id: string; name: string }[];
  busy: boolean;
  error: string | null;
  onAssign: (person: { id: string; name: string } | null, dueDate: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [personId, setPersonId] = useState<string | null>(null);
  const [due, setDue] = useState('');
  const person = people.find((p) => p.id === personId) ?? null;
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Add an interviewer for {code}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              {kitVersion !== null
                ? `They get a pending scorecard on interview kit v${kitVersion} under My scorecards.`
                : 'There is no published interview kit yet.'}
            </Body1>
            <Field label="Interviewer" required>
              <Dropdown
                aria-label="Interviewer"
                placeholder="Choose a person"
                value={person?.name ?? ''}
                selectedOptions={personId ? [personId] : []}
                onOptionSelect={(_, d) => setPersonId(d.optionValue ?? null)}
              >
                {people.map((p) => (
                  <Option key={p.id} value={p.id}>
                    {p.name}
                  </Option>
                ))}
              </Dropdown>
            </Field>
            <Field label="Due date">
              <Input type="date" value={due} onChange={(_, d) => setDue(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={() => onAssign(person, due)}>
              Add interviewer
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
