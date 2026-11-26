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
  Input,
  Radio,
  RadioGroup,
  Select,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState, type ReactNode } from 'react';
import type { Recommendation, ScreeningAnswerRow, ScreeningQuestionRow } from '../../data/types';
import { MAX_ANSWER_LENGTH, answerHint, formProblems, parseChoices, showAnswer } from '../../domain/screeningForm';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  answers: { margin: 0, display: 'grid', gridTemplateColumns: 'minmax(120px, 1fr) minmax(80px, 1fr)', gap: '4px 12px' },
  dt: { color: C.muted, fontSize: '12px' },
  dd: { margin: 0, fontSize: '13px', whiteSpace: 'pre-wrap' },
  muted: { color: C.muted },
});

/** A screen's recorded answers, read only, in question order: facts from the call, never a score. */
export function ScreenAnswers({ questions, answers }: { questions: ScreeningQuestionRow[]; answers: ScreeningAnswerRow[] }) {
  const styles = useStyles();
  if (answers.length === 0) return <Caption1 className={styles.muted}>No screening answers yet.</Caption1>;
  const order = new Map(questions.map((q, i) => [q.id, i]));
  const sorted = [...answers].sort((a, b) => (order.get(a.questionId) ?? 999) - (order.get(b.questionId) ?? 999));
  return (
    <dl className={styles.answers} aria-label="Screening answers">
      {sorted.map((a) => (
        <div key={a.id} style={{ display: 'contents' }}>
          <dt className={styles.dt}>{a.question}</dt>
          <dd className={styles.dd}>{showAnswer(a.answerType, a.answer)}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The recruiter screening form for one interview (ADR 0014): one answer per question, saved as the call goes, then
 * submitted with the recommendation and feedback. ta_Transition refuses the submit while a required answer is missing.
 */
export function ScreeningFormDialog({
  code,
  level,
  questions,
  initial,
  busy,
  error,
  recommendation,
  onSave,
  onSubmit,
  onCancel,
}: {
  code: string;
  level: string;
  questions: ScreeningQuestionRow[];
  initial: Record<string, string>;
  busy: boolean;
  error: string | null;
  /** The recommendation picker, shared with the interview feedback form. */
  recommendation: (value: Recommendation | null, onChange: (value: Recommendation) => void) => ReactNode;
  onSave: (answers: Record<string, string>) => void;
  onSubmit: (answers: Record<string, string>, recommendation: Recommendation, feedback: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [answers, setAnswers] = useState<Record<string, string>>(initial);
  const [chosen, setChosen] = useState<Recommendation | null>(null);
  const [feedback, setFeedback] = useState('');
  const [tried, setTried] = useState(false);
  const problems = formProblems(questions, answers);
  const set = (id: string, value: string) => setAnswers((a) => ({ ...a, [id]: value }));
  const complete = Object.keys(problems).length === 0;
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            Screening form: {code}, {level}
          </DialogTitle>
          <DialogContent className={styles.form}>
            <Caption1 className={styles.muted}>
              Record what the candidate says on the call. Save as you go; submit once every required question is answered. Submitted answers cannot be changed.
            </Caption1>
            {questions.length === 0 && <Body1>This round has no screening questions yet. Add them on the requisition's Interviews tab.</Body1>}
            {questions.map((q) => (
              <Field
                key={q.id}
                label={q.text}
                required={q.required}
                hint={answerHint(q)}
                validationMessage={(tried || (answers[q.id] ?? '').trim()) && problems[q.id] ? problems[q.id] : undefined}
              >
                <AnswerInput question={q} value={answers[q.id] ?? ''} onChange={(v) => set(q.id, v)} />
              </Field>
            ))}
            <Text weight="semibold">Your recommendation</Text>
            {recommendation(chosen, setChosen)}
            <Field label="Feedback" required hint="Your summary of the call: what supports your recommendation">
              <Textarea value={feedback} rows={4} resize="vertical" maxLength={4000} onChange={(_, d) => setFeedback(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => onSave(answers)}>
              Save answers
            </Button>
            <Button
              appearance="primary"
              disabled={busy || !chosen || !feedback.trim()}
              onClick={() => (setTried(true), complete && chosen && onSubmit(answers, chosen, feedback))}
            >
              Submit screen
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

function AnswerInput({ question, value, onChange }: { question: ScreeningQuestionRow; value: string; onChange: (value: string) => void }) {
  switch (question.answerType) {
    case 'Number':
      return <Input inputMode="decimal" value={value} onChange={(_, d) => onChange(d.value)} />;
    case 'Date':
      return <Input type="date" value={value} onChange={(_, d) => onChange(d.value)} />;
    case 'Yes or no':
      return (
        <RadioGroup layout="horizontal" value={value} onChange={(_, d) => onChange(d.value)}>
          <Radio value="Yes" label="Yes" />
          <Radio value="No" label="No" />
        </RadioGroup>
      );
    case 'Choice': {
      const choices = parseChoices(question.choices);
      return choices.length ? (
        <Select value={value} onChange={(_, d) => onChange(d.value)}>
          <option value="">Choose…</option>
          {choices.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      ) : (
        <Input value={value} onChange={(_, d) => onChange(d.value)} />
      );
    }
    default:
      return <Textarea value={value} rows={2} resize="vertical" maxLength={MAX_ANSWER_LENGTH} onChange={(_, d) => onChange(d.value)} />;
  }
}
