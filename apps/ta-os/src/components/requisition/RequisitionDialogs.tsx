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
import type { JdSource, RequisitionInput } from '../../data/types';
import { JD_FILE_TYPES, jdProblems, requisitionProblems, toSource, type JdDraft } from '../../domain/requisitions';
import { C } from '../ui/colors';
import { Segmented } from '../ui/Parts';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  row: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacingHorizontalM },
  surface: { maxWidth: '720px' },
  muted: { color: C.muted },
});

type Person = { id: string; name: string };

const SOURCES = ['Paste', 'Upload file'] as const;

/** Once validated, a file draft has its file. */

/**
 * The job description pasted or uploaded. A PDF or image is read by TA - Auto read JD file after saving; a .txt file
 * is read here into the pasted text, so the person sees it before saving.
 */
export function JdSourceField({ value, rows, onChange }: { value: JdDraft; rows: number; onChange: (d: JdDraft) => void }) {
  const styles = useStyles();
  const [reading, setReading] = useState<string | null>(null);
  const pick = (file: File | null) => {
    setReading(null);
    if (file && /\.txt$/i.test(file.name)) {
      void file
        .text()
        .then((text) => onChange({ kind: 'text', text }))
        .catch(() => setReading('That text file could not be read. Paste its text instead.'));
      return;
    }
    onChange({ kind: 'file', file });
  };
  return (
    <div className={styles.form}>
      <Segmented
        label="Job description from"
        options={SOURCES}
        value={value.kind === 'text' ? 'Paste' : 'Upload file'}
        onChange={(o) => onChange(o === 'Paste' ? { kind: 'text', text: '' } : { kind: 'file', file: null })}
      />
      {value.kind === 'text' ? (
        <Field label="Job description" required hint="Paste the full text. Synthetic or approved JD text only, never personal data.">
          <Textarea value={value.text} resize="vertical" rows={rows} maxLength={100000} onChange={(_, d) => onChange({ kind: 'text', text: d.value })} />
        </Field>
      ) : (
        <Field
          label="Job description file"
          required
          hint="PDF or an image (PNG, JPG or BMP), up to 20 MB. A .txt file is pasted in for you; save a Word file as PDF first."
          validationMessage={reading}
          validationState={reading ? 'error' : 'none'}
        >
          <input type="file" accept={JD_FILE_TYPES} aria-label="Job description file" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        </Field>
      )}
      {value.kind === 'file' && value.file && (
        <Caption1 className={styles.muted}>
          Text recognition reads {value.file.name} after you save. Its text shows on the Job description tab within a few minutes, then Extract criteria
          starts.
        </Caption1>
      )}
    </div>
  );
}

export function PersonField({ label, people, value, onChange, required = true, hint }: { label: string; people: Person[]; value: string | null; onChange: (id: string | null) => void; required?: boolean; hint?: string }) {
  return (
    <Field label={label} required={required} hint={hint}>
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
 * ta_Transition. Role title and location are required because the market brief looks data up by them; the grade is optional.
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
  onSave: (input: RequisitionInput, jd: JdSource) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [input, setInput] = useState<RequisitionInput>(initial);
  const [jd, setJd] = useState<JdDraft>({ kind: 'text', text: '' });
  const [tried, setTried] = useState(false);
  const problems = requisitionProblems(input, mode === 'new' ? jd : undefined);
  const set = (over: Partial<RequisitionInput>) => setInput((i) => ({ ...i, ...over }));
  const save = () => {
    setTried(true);
    if (problems.length === 0) onSave(input, toSource(jd));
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
              <Field label="Grade" hint="Optional. A to F, with the sub-level if the band has one, e.g. B2.">
                <Input value={input.level} maxLength={50} onChange={(_, d) => set({ level: d.value.toUpperCase() })} />
              </Field>
              <Field label="Location" required hint="City, e.g. Toronto.">
                <Input value={input.location} maxLength={100} onChange={(_, d) => set({ location: d.value })} />
              </Field>
            </div>
            <Field label="ATS requisition ID" hint="Optional. The number this requisition has in the ATS.">
              <Input value={input.atsId ?? ''} maxLength={50} onChange={(_, d) => set({ atsId: d.value })} />
            </Field>
            <Field label="Posting title" hint="The job title as posted on LinkedIn or the careers site, if it differs. Inbox matches application emails to it.">
              <Input value={input.postingTitle ?? ''} maxLength={200} onChange={(_, d) => set({ postingTitle: d.value })} />
            </Field>
            <div className={styles.row}>
              <PersonField label="Hiring manager" people={people} value={input.hiringManagerId} onChange={(hiringManagerId) => set({ hiringManagerId })} />
              <PersonField label="Recruiter" people={people} value={input.recruiterId} onChange={(recruiterId) => set({ recruiterId })} />
            </div>
            {mode === 'new' && <JdSourceField value={jd} rows={10} onChange={setJd} />}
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

/** A revised original JD, pasted or uploaded. Its text starts Extract criteria, which proposes criteria from it for review. */
export function NewJdDialog({ busy, error, onSave, onCancel }: { busy: boolean; error: string | null; onSave: (jd: JdSource) => void; onCancel: () => void }) {
  const styles = useStyles();
  const [jd, setJd] = useState<JdDraft>({ kind: 'text', text: '' });
  const ready = jdProblems(jd).length === 0;
  const problem = jd.kind === 'file' && jd.file ? jdProblems(jd)[0] : undefined;
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>New job description version</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              Paste or upload the revised job description. It becomes the next version and Extract criteria proposes criteria from it. Criteria already
              locked stay in use until someone locks the new ones.
            </Body1>
            <JdSourceField value={jd} rows={14} onChange={setJd} />
            {problem && <Body1 role="alert">{problem}</Body1>}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !ready} onClick={() => onSave(toSource(jd))}>
              Add version
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
