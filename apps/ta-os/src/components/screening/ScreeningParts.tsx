import {
  Body1,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  Select,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowDown16Regular, ArrowUp16Regular, Delete16Regular, Edit16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { AnswerType, ScreeningQuestionInput, ScreeningQuestionRow } from '../../data/types';
import { ANSWER_TYPES } from '../../data/types';
import { parseChoices } from '../../domain/screeningForm';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '28px 1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'center',
    padding: '12px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
  },
  n: { fontWeight: tokens.fontWeightSemibold, color: C.muted, textAlign: 'center' },
  text: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 },
  tools: { display: 'inline-flex', gap: '2px' },
  chips: { display: 'inline-flex', gap: '6px', flexWrap: 'wrap' },
  muted: { color: C.muted },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

const TYPE_LABEL: Record<AnswerType, string> = { 'Yes or no': 'Yes / No', Text: 'Short answer', Number: 'Number', Date: 'Date', Choice: 'Choice' };

/**
 * The screening questions in the order they are asked, each with Edit and Remove. With `onMove`, Move up and Move down
 * put a question earlier or later: the keyboard's way of dragging a row.
 */
export function QuestionList({
  label,
  questions,
  busy,
  onEdit,
  onRemove,
  onMove,
}: {
  label: string;
  questions: ScreeningQuestionRow[];
  busy: boolean;
  onEdit: (q: ScreeningQuestionRow) => void;
  onRemove: (q: ScreeningQuestionRow) => void;
  onMove?: (q: ScreeningQuestionRow, step: -1 | 1) => void;
}) {
  const styles = useStyles();
  return (
    <ol className={styles.list} aria-label={label}>
      {questions.map((q, i) => (
        <li key={q.id} className={styles.row} aria-label={q.text}>
          <span className={styles.n}>{i + 1}</span>
          <div className={styles.text}>
            <Text>{q.text}</Text>
            <span className={styles.chips}>
              <Chip kind="neutral" size="small">
                {q.answerType === 'Choice' && parseChoices(q.choices).length ? `One of ${parseChoices(q.choices).join(', ')}` : TYPE_LABEL[q.answerType]}
              </Chip>
              <Chip kind={q.required ? 'info' : 'neutral'} size="small">
                {q.required ? 'Required' : 'Optional'}
              </Chip>
            </span>
          </div>
          <span className={styles.tools}>
            {onMove && (
              <>
                <Button size="small" appearance="subtle" icon={<ArrowUp16Regular />} aria-label={`Move up: ${q.text}`} disabled={busy || i === 0} onClick={() => onMove(q, -1)} />
                <Button size="small" appearance="subtle" icon={<ArrowDown16Regular />} aria-label={`Move down: ${q.text}`} disabled={busy || i === questions.length - 1} onClick={() => onMove(q, 1)} />
              </>
            )}
            <Button size="small" appearance="subtle" icon={<Edit16Regular />} aria-label={`Edit ${q.text}`} disabled={busy} onClick={() => onEdit(q)} />
            <Button size="small" appearance="subtle" icon={<Delete16Regular />} aria-label={`Remove ${q.text}`} disabled={busy} onClick={() => onRemove(q)} />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Adds or edits one screening question: the words, the kind of answer and whether it is required. */
export function QuestionDialog({
  question,
  busy,
  error,
  onSave,
  onCancel,
}: {
  question: ScreeningQuestionRow | null;
  busy: boolean;
  error: string | null;
  onSave: (input: ScreeningQuestionInput) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState(question?.text ?? '');
  const [answerType, setAnswerType] = useState<AnswerType>(question?.answerType ?? 'Text');
  const [choices, setChoices] = useState(question?.choices ?? '');
  const [required, setRequired] = useState(question?.required ?? true);
  const [missing, setMissing] = useState(false);
  const noChoices = answerType === 'Choice' && parseChoices(choices).length === 0;
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{question ? 'Edit screening question' : 'Add screening question'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Field label="Question" required hint="As the recruiter asks it on the call. Never ask for a name, email or phone number." validationMessage={missing ? 'Enter the question first.' : undefined}>
              <Input value={text} maxLength={400} onChange={(_, d) => (setText(d.value), setMissing(false))} />
            </Field>
            <Field label="Answer">
              <Select value={answerType} onChange={(_, d) => setAnswerType(d.value as AnswerType)}>
                {ANSWER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
            {answerType === 'Choice' && (
              <Field label="Choices" required hint="One per line, or separated by ;" validationMessage={noChoices ? 'Give at least one choice.' : undefined}>
                <Textarea value={choices} maxLength={1000} onChange={(_, d) => setChoices(d.value)} />
              </Field>
            )}
            <Checkbox label="Required: the recruiter is told when it has no answer" checked={required} onChange={(_, d) => setRequired(d.checked === true)} />
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={busy || noChoices}
              onClick={() =>
                text.trim()
                  ? onSave({ text: text.trim(), answerType, choices: answerType === 'Choice' ? parseChoices(choices).join('; ') : null, required })
                  : setMissing(true)
              }
            >
              {question ? 'Save' : 'Add question'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
