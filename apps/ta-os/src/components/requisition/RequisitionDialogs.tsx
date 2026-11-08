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
  Dropdown,
  Field,
  Input,
  Option,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { RequisitionInput } from '../../data/types';
import { requisitionProblems } from '../../domain/requisitions';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  row: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacingHorizontalM },
  surface: { maxWidth: '720px' },
  muted: { color: C.muted },
});

type Person = { id: string; name: string };

function PersonField({ label, people, value, onChange }: { label: string; people: Person[]; value: string | null; onChange: (id: string | null) => void }) {
  return (
    <Field label={label} required>
      <Dropdown
        aria-label={label}
        placeholder="Choose a person"
        value={people.find((p) => p.id === value)?.name ?? ''}
        selectedOptions={value ? [value] : []}
        onOptionSelect={(_, d) => onChange(d.optionValue ?? null)}
      >
        {people.map((p) => (
          <Option key={p.id} value={p.id}>
            {p.name}
          </Option>
        ))}
      </Dropdown>
    </Field>
  );
}

/**
 * Open a requisition (with its JD) or edit its details. The status is never edited here: it moves only through
 * ta_Transition. Role title, level and location are required because the market brief looks data up by them.
 */
export function RequisitionDialog({
  mode,
  initial,
  people,
  busy,
  error,
  onSave,
  onCancel,
}: {
  mode: 'new' | 'edit';
  initial: RequisitionInput;
  people: Person[];
  busy: boolean;
  error: string | null;
  onSave: (input: RequisitionInput, jdText: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [input, setInput] = useState<RequisitionInput>(initial);
  const [jd, setJd] = useState('');
  const [tried, setTried] = useState(false);
  const problems = requisitionProblems(input, mode === 'new' ? jd : undefined);
  const set = (over: Partial<RequisitionInput>) => setInput((i) => ({ ...i, ...over }));
  const save = () => {
    setTried(true);
    if (problems.length === 0) onSave(input, jd);
  };
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>{mode === 'new' ? 'New requisition' : 'Edit requisition details'}</DialogTitle>
          <DialogContent className={styles.form}>
            {mode === 'new' && (
              <Body1>
                It opens as Draft. Saving the job description starts Extract criteria, which proposes criteria for the hiring manager to review and lock.
              </Body1>
            )}
            <Field label="Role title" required>
              <Input value={input.name} maxLength={200} onChange={(_, d) => set({ name: d.value })} />
            </Field>
            <div className={styles.row}>
              <Field label="Level" required hint="As the market data names it, e.g. Senior.">
                <Input value={input.level} maxLength={50} onChange={(_, d) => set({ level: d.value })} />
              </Field>
              <Field label="Location" required hint="City, e.g. Toronto.">
                <Input value={input.location} maxLength={100} onChange={(_, d) => set({ location: d.value })} />
              </Field>
            </div>
            <div className={styles.row}>
              <PersonField label="Hiring manager" people={people} value={input.hiringManagerId} onChange={(hiringManagerId) => set({ hiringManagerId })} />
              <PersonField label="Recruiter" people={people} value={input.recruiterId} onChange={(recruiterId) => set({ recruiterId })} />
            </div>
            {mode === 'new' && (
              <>
                <Field label="Job description" required hint="Paste the full text. Synthetic or approved JD text only, never personal data.">
                  <Textarea value={jd} resize="vertical" rows={10} onChange={(_, d) => setJd(d.value)} />
                </Field>
              </>
            )}
            {tried && problems.length > 0 && (
              <Body1 role="alert">{problems.join(' ')}</Body1>
            )}
            {error && <Body1 role="alert">{error}</Body1>}
            {mode === 'edit' && <Caption1 className={styles.muted}>The stage changes only through the decisions on the requisition, never here.</Caption1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={save}>
              {mode === 'new' ? 'Open requisition' : 'Save details'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** Deleting removes the whole case file and cannot be undone, so the person types the code to confirm. */
export function DeleteRequisitionDialog({
  code,
  busy,
  error,
  onDelete,
  onCancel,
}: {
  code: string;
  busy: boolean;
  error: string | null;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [typed, setTyped] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Delete {code}?</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              This deletes the requisition and everything in its case file: job descriptions, criteria, applications, resumes and activity. It cannot be
              undone. Candidates stay, with their applications on other requisitions.
            </Body1>
            <Field label={`Type ${code} to confirm`}>
              <Input value={typed} onChange={(_, d) => setTyped(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || typed.trim() !== code} onClick={onDelete}>
              Delete requisition
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** A revised original JD. Saving it starts Extract criteria, which proposes criteria from it for review. */
export function NewJdDialog({ busy, error, onSave, onCancel }: { busy: boolean; error: string | null; onSave: (text: string) => void; onCancel: () => void }) {
  const styles = useStyles();
  const [text, setText] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>New job description version</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              Paste the revised job description. It becomes the next version and Extract criteria proposes criteria from it. Criteria already locked stay
              in use until someone locks the new ones.
            </Body1>
            <Field label="Job description" required hint="Synthetic or approved JD text only, never personal data.">
              <Textarea value={text} resize="vertical" rows={14} maxLength={100000} onChange={(_, d) => setText(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !text.trim()} onClick={() => onSave(text)}>
              Add version
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
