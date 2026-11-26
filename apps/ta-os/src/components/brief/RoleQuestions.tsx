import { Input, Select, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import type { AnswerType, InterviewLevel, ScreeningQuestionRow, TaOsData } from '../../data/types';
import { ANSWER_TYPES } from '../../data/types';
import { ensureScreenLevel, isScreen, roundQuestions } from '../../domain/screeningForm';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { Card, CardRow } from '../ui/Card';

const useStyles = makeStyles({
  head: { padding: `20px ${T.space.cardPadding}`, display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' },
  h2: { margin: 0, fontSize: '17px', lineHeight: '24px', fontWeight: 700 },
  sub: { fontSize: T.type.meta, color: T.color.muted, marginTop: '4px' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { textDecoration: 'underline' } },
  fields: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', width: '100%' },
  question: { flex: '999 1 320px', minHeight: T.size.control },
  type: { flex: '1 1 150px' },
  remove: { color: T.color.status.red.text },
  note: { fontSize: T.type.meta, color: T.color.muted, padding: `0 ${T.space.cardPadding} 16px` },
  error: { color: T.color.status.red.text, fontSize: T.type.meta, padding: `0 ${T.space.cardPadding} 12px` },
});

const TYPE_LABEL: Record<AnswerType, string> = { 'Yes or no': 'Yes / No', Text: 'Short answer', Number: 'Number', Date: 'Date', Choice: 'Choice' };

/**
 * Screening questions for this role (design B): asked by the recruiter at the Recruiter screen step, after the
 * standard set from Settings. They are the requisition's Recruiter screen round's own questions; the round is added
 * with the first question. Asked by a person: the AI does not score the answers.
 */
export function RoleQuestions({ data, requisitionId, onOpenStandard }: { data: TaOsData; requisitionId: string; onOpenStandard: () => void }) {
  const styles = useStyles();
  const [level, setLevel] = useState<InterviewLevel | null>(null);
  const [questions, setQuestions] = useState<ScreeningQuestionRow[] | null>(null);
  const [draft, setDraft] = useState<{ text: string; answerType: AnswerType } | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [loads, setLoads] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.listLevels(requisitionId), data.listRoundQuestions(requisitionId)])
      .then(([levels, rows]) => {
        if (cancelled) return;
        const screen = [...levels].sort((a, b) => a.ordinal - b.ordinal).find(isScreen) ?? null;
        setLevel(screen);
        setQuestions(screen ? roundQuestions(rows, screen.id) : []);
      })
      .catch((e: unknown) => !cancelled && (setQuestions([]), setError(e instanceof Error ? e.message : String(e))));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, loads]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setLoads((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const screenLevel = async (): Promise<string> => level?.id ?? ensureScreenLevel(data, requisitionId);

  const saveDraft = () => {
    if (!draft?.text.trim()) return;
    const q = { text: draft.text.trim(), answerType: draft.answerType, choices: null, required: false };
    void run(async () => {
      await data.addRoundQuestions(requisitionId, await screenLevel(), [q]);
      setDraft(null);
    });
  };

  return (
    <Card label="Screening questions for this role">
      <div className={styles.head}>
        <div>
          <h2 className={styles.h2}>Screening questions for this role</h2>
          <div className={styles.sub}>
            The recruiter asks these at the Recruiter screen step, after the{' '}
            <button type="button" className={styles.link} onClick={onOpenStandard}>
              standard set
            </button>{' '}
            from Settings.
          </div>
        </div>
        <Button disabled={busy || !!draft || !questions} onClick={() => setDraft({ text: '', answerType: 'Yes or no' })}>
          Add question
        </Button>
      </div>
      {!questions && <Spinner size="tiny" label="Loading the questions" />}
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {questions?.map((q, i) => (
        <CardRow key={q.id}>
          <div className={styles.fields}>
            <Input
              className={styles.question}
              aria-label={`Question ${i + 1}`}
              value={edits[q.id] ?? q.text}
              maxLength={400}
              disabled={busy}
              onChange={(_, d) => setEdits((e) => ({ ...e, [q.id]: d.value }))}
              onBlur={() => {
                const text = (edits[q.id] ?? q.text).trim();
                if (text && text !== q.text) void run(() => data.updateRoundQuestion(q.id, { text, answerType: q.answerType, choices: q.choices, required: q.required }));
              }}
            />
            <Select
              className={styles.type}
              aria-label={`Answer type of question ${i + 1}`}
              value={q.answerType}
              disabled={busy}
              onChange={(_, d) => void run(() => data.updateRoundQuestion(q.id, { text: q.text, answerType: d.value as AnswerType, choices: q.choices, required: q.required }))}
            >
              {ANSWER_TYPES.filter((t) => t !== 'Choice' || q.answerType === 'Choice').map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
            <Button appearance="transparent" className={styles.remove} disabled={busy} onClick={() => void run(() => data.deleteRoundQuestion(q.id))} aria-label={`Remove question ${i + 1}`}>
              Remove
            </Button>
          </div>
        </CardRow>
      ))}
      {draft && (
        <CardRow>
          <div className={styles.fields}>
            <Input
              className={styles.question}
              aria-label="New question"
              placeholder="e.g. Have you led a migration to dbt?"
              value={draft.text}
              maxLength={400}
              disabled={busy}
              autoFocus
              onChange={(_, d) => setDraft({ ...draft, text: d.value })}
            />
            <Select className={styles.type} aria-label="Answer type of the new question" value={draft.answerType} disabled={busy} onChange={(_, d) => setDraft({ ...draft, answerType: d.value as AnswerType })}>
              {ANSWER_TYPES.filter((t) => t !== 'Choice').map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
            <Button appearance="primary" disabled={busy || !draft.text.trim()} onClick={saveDraft}>
              Save question
            </Button>
            <Button appearance="transparent" disabled={busy} onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </CardRow>
      )}
      {questions && questions.length === 0 && !draft && <div className={styles.note}>No role-specific questions yet. The standard set is still asked.</div>}
    </Card>
  );
}
