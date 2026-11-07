import {
  Body1,
  Button,
  Caption1,
  Card,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Edit16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { KitDecision, KitQuestionEdit, KitQuestionRow, Rubric } from '../../data/types';

const LEVELS: { key: keyof Rubric; label: string }[] = [
  { key: 'belowBar', label: '1 Below bar' },
  { key: 'partlyMeets', label: '2 Partly meets' },
  { key: 'meets', label: '3 Meets' },
  { key: 'exceeds', label: '4 Exceeds' },
];

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    boxShadow: 'none',
  },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: tokens.spacingHorizontalS },
  rubric: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: tokens.spacingHorizontalS },
  level: {
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground2,
    borderRadius: tokens.borderRadiusMedium,
    borderTop: '3px solid transparent',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXXS,
  },
  levelName: { fontWeight: tokens.fontWeightSemibold },
  belowBar: { borderTopColor: tokens.colorPaletteRedBorderActive },
  partlyMeets: { borderTopColor: tokens.colorPaletteMarigoldBorderActive },
  meets: { borderTopColor: tokens.colorPaletteGreenBorderActive },
  exceeds: { borderTopColor: tokens.colorBrandStroke1 },
  muted: { color: tokens.colorNeutralForeground3 },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

export function QuestionCard({
  question,
  label,
  note,
  editable,
  onEdit,
}: {
  question: KitQuestionRow;
  label: string;
  note?: string | null;
  editable: boolean;
  onEdit: () => void;
}) {
  const styles = useStyles();
  // Collapsed by default: four dense columns per question hid the questions themselves.
  const [open, setOpen] = useState(false);
  return (
    <Card className={styles.card} size="small" aria-label={label}>
      <div className={styles.head}>
        <Text weight="semibold">{question.text}</Text>
        {editable && <Button size="small" appearance="subtle" icon={<Edit16Regular />} aria-label={`Edit ${label}`} onClick={onEdit} />}
      </div>
      {note && <Caption1 className={styles.muted}>{note}</Caption1>}
      <div>
        <Button size="small" appearance="transparent" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Hide rubric' : 'Show rubric · 4 levels'}
        </Button>
      </div>
      {open && (
        <div className={styles.rubric} role="list" aria-label="Rubric">
          {LEVELS.map((l) => (
            <div key={l.key} className={mergeClasses(styles.level, styles[l.key])} role="listitem">
              <Caption1 className={styles.levelName}>{l.label}</Caption1>
              <Body1>{question.rubric[l.key] || '—'}</Body1>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function KitEditDialog({
  question,
  busy,
  error,
  onSave,
  onCancel,
}: {
  question: KitQuestionRow;
  busy: boolean;
  error: string | null;
  onSave: (edit: KitQuestionEdit) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [edit, setEdit] = useState<KitQuestionEdit>({ text: question.text, rubric: { ...question.rubric } });
  const [empty, setEmpty] = useState(false);
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Edit {question.kind === 'Probe' ? 'probe' : 'question'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Field label="Question" required validationMessage={empty ? 'Enter the question first.' : undefined}>
              <Input
                value={edit.text}
                maxLength={400}
                onChange={(_, d) => {
                  setEdit({ ...edit, text: d.value });
                  setEmpty(false);
                }}
              />
            </Field>
            {LEVELS.map((l) => (
              <Field key={l.key} label={l.label}>
                <Textarea
                  value={edit.rubric[l.key]}
                  maxLength={1000}
                  onChange={(_, d) => setEdit({ ...edit, rubric: { ...edit.rubric, [l.key]: d.value } })}
                />
              </Field>
            ))}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={busy}
              onClick={() => (edit.text.trim() ? onSave(edit) : setEmpty(true))}
            >
              Save
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

export function KitDecisionDialog({
  decision,
  version,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  decision: KitDecision;
  version: number;
  busy: boolean;
  error: string | null;
  onConfirm: (comment: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [comment, setComment] = useState('');
  const [missing, setMissing] = useState(false);
  const publish = decision === 'Publish';
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{publish ? `Publish interview kit v${version}` : `Request changes to interview kit v${version}`}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              {publish
                ? 'Interviewers ask these questions and rate against these rubrics. The kit cannot be edited after it is published.'
                : 'The kit goes back to Draft. Say what should change.'}
            </Body1>
            <Field label="Comment" required={!publish} validationMessage={missing ? 'Enter a comment first.' : undefined}>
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
            <Button
              appearance="primary"
              disabled={busy}
              onClick={() => (!publish && !comment.trim() ? setMissing(true) : onConfirm(comment))}
            >
              {publish ? 'Publish kit' : 'Request changes'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
