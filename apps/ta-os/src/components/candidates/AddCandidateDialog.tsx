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
  Option,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { PersonLine } from '../../domain/candidates';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  muted: { color: C.muted },
});

/** Resume files the parse flow reads (AI Builder text recognition). */
export const RESUME_TYPES = '.pdf,.docx,.png,.jpg,.jpeg,.tif,.tiff';

/** Add a new candidate with their resume file. */
export function AddCandidateDialog({
  requisition,
  busy,
  error,
  onAdd,
  onCancel,
}: {
  requisition: string;
  busy: boolean;
  error: string | null;
  onAdd: (file: File) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [file, setFile] = useState<File | null>(null);
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Add a candidate to {requisition}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              The candidate gets a code and applies to this requisition. Their resume is read and redacted, then matched against the locked criteria
              when you run matching from Overview.
            </Body1>
            <Field label="Resume" required hint="PDF, Word or an image of the resume.">
              <input type="file" accept={RESUME_TYPES} aria-label="Resume file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Caption1 className={styles.muted}>Synthetic resumes only in this proof of concept: never a real person's resume.</Caption1>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !file} onClick={() => file && onAdd(file)}>
              Add candidate
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** Add a candidate who applied to another requisition: a new application here, with a copy of their newest resume. */
export function AddExistingDialog({
  requisition,
  candidates,
  busy,
  error,
  onAdd,
  onCancel,
}: {
  requisition: string;
  candidates: PersonLine[];
  busy: boolean;
  error: string | null;
  onAdd: (candidateId: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [chosen, setChosen] = useState<string | null>(null);
  const person = candidates.find((p) => p.candidateId === chosen) ?? null;
  const where = (p: PersonLine) => p.applications.map((a) => `${a.requisition.code} (${a.queue ?? 'Unscreened'})`).join(', ');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Add an existing candidate to {requisition}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              They apply to this requisition too. Their newest resume is copied here, read and redacted again, and matched against this requisition's
              criteria only. Nothing from their other applications comes across.
            </Body1>
            <Field label="Candidate" required>
              <Dropdown
                aria-label="Candidate"
                placeholder={candidates.length ? 'Choose a candidate' : 'No candidate on another requisition'}
                disabled={candidates.length === 0}
                value={person?.code ?? ''}
                selectedOptions={chosen ? [chosen] : []}
                onOptionSelect={(_, d) => setChosen(d.optionValue ?? null)}
              >
                {candidates.map((p) => (
                  <Option key={p.candidateId} value={p.candidateId} text={p.code}>
                    {p.code} · {where(p)}
                  </Option>
                ))}
              </Dropdown>
            </Field>
            {person && <Caption1 className={styles.muted}>Applied to {where(person)}.</Caption1>}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !chosen} onClick={() => chosen && onAdd(chosen)}>
              Add to {requisition}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** A newer resume for an application: read and redacted again; matching re-screens it. */
export function NewResumeDialog({
  code,
  busy,
  error,
  onUpload,
  onCancel,
}: {
  code: string;
  busy: boolean;
  error: string | null;
  onUpload: (file: File) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [file, setFile] = useState<File | null>(null);
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Upload a new resume for {code}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              The new file is read and redacted, and becomes this application's current resume. Run matching from Overview to screen it again; the earlier
              evidence stays in the history.
            </Body1>
            <Field label="Resume" required hint="PDF, Word or an image of the resume.">
              <input type="file" accept={RESUME_TYPES} aria-label="Resume file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Caption1 className={styles.muted}>Synthetic resumes only in this proof of concept: never a real person's resume.</Caption1>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !file} onClick={() => file && onUpload(file)}>
              Upload resume
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** Undo a mistaken add. The candidate stays, with any other applications. */
export function RemoveApplicationDialog({
  code,
  requisition,
  busy,
  error,
  onRemove,
  onCancel,
}: {
  code: string;
  requisition: string;
  busy: boolean;
  error: string | null;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            Remove {code} from {requisition}?
          </DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              This removes the application and its resume from this requisition. It cannot be undone. The candidate stays, with any applications on other
              requisitions.
            </Body1>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={onRemove}>
              Remove application
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
