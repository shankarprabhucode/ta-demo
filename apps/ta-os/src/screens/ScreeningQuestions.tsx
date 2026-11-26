import { MessageBar, MessageBarBody, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { usePage } from '../components/page/styles';
import { QuestionDialog, QuestionList } from '../components/screening/ScreeningParts';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import type { ScreeningQuestionRow, TaOsData } from '../data/types';
import { plural } from '../domain/format';
import { SUGGESTED_SCREENING_QUESTIONS } from '../domain/screeningForm';
import { T } from '../tokens';

const useStyles = makeStyles({
  head: { display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end', justifyContent: 'space-between' },
  headText: { flex: '1 1 420px' },
  h2: { margin: 0, fontSize: '20px', lineHeight: '26px', fontWeight: 700 },
  muted: { color: T.color.muted, margin: '4px 0 0' },
  body: { padding: `0 ${T.space.cardPadding} 12px` },
  empty: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', color: T.color.muted, padding: '8px 0 12px' },
  foot: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
});

/**
 * Settings, Screening questions (design K): the questions a recruiter asks every candidate at the Recruiter screen
 * step, in the order they are asked. Role-specific questions are added on the requisition's Brief. Asked by a person:
 * the AI does not read or score the answers.
 */
export function ScreeningQuestions({ data, reloadKey }: { data: TaOsData; reloadKey: number }) {
  const styles = useStyles();
  const page = usePage();
  const [questions, setQuestions] = useState<ScreeningQuestionRow[] | null>(null);
  const [loads, setLoads] = useState(0);
  const [editing, setEditing] = useState<ScreeningQuestionRow | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .listStandardQuestions()
      .then((rows) => !cancelled && setQuestions(rows))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, loads]);

  const run = async (work: () => Promise<void>, message: string | null) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setEditing(null);
      setNotice(message);
      setLoads((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const move = (q: ScreeningQuestionRow, step: -1 | 1) => {
    const ids = (questions ?? []).map((x) => x.id);
    const i = ids.indexOf(q.id);
    const j = i + step;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void run(() => data.reorderStandardQuestions(ids), null);
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.head}>
          <div className={styles.headText}>
            <h2 className={styles.h2}>Screening questions</h2>
            <p className={styles.muted}>
              The questions a recruiter asks every candidate at the Recruiter screen step, before moving them to Interview or Hold. Answers are saved with the
              candidate on that requisition.
            </p>
          </div>
          <Button appearance="primary" disabled={busy || !questions} onClick={() => (setError(null), setEditing('new'))}>
            Add question
          </Button>
        </div>
        {error && !editing && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {notice && (
          <MessageBar intent="success">
            <MessageBarBody>{notice}</MessageBarBody>
          </MessageBar>
        )}
        {!questions && !error && <Spinner label="Loading the screening questions" />}
        {questions && (
          <Card title="Asked on every requisition" aside={questions.length ? `${plural(questions.length, 'question')} · use Move up and Move down to reorder` : undefined}>
            <div className={styles.body}>
              {questions.length === 0 ? (
                <div className={styles.empty}>
                  <span>No standard questions yet.</span>
                  <Button
                    compact
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        for (const q of SUGGESTED_SCREENING_QUESTIONS) await data.saveStandardQuestion(null, q);
                      }, `${SUGGESTED_SCREENING_QUESTIONS.length} suggested questions added. Edit or remove them as you need.`)
                    }
                  >
                    Start with the suggested questions
                  </Button>
                </div>
              ) : (
                <QuestionList
                  label="Standard screening questions"
                  questions={questions}
                  busy={busy}
                  onEdit={(q) => (setError(null), setEditing(q))}
                  onRemove={(q) => void run(() => data.deleteStandardQuestion(q.id), `“${q.text}” removed.`)}
                  onMove={move}
                />
              )}
            </div>
          </Card>
        )}
        <p className={styles.foot}>
          Role-specific questions are added on the requisition itself. Questions are asked by a person. The AI does not score the answers, and nobody is moved or
          rejected by an answer alone.
        </p>
        {editing && (
          <QuestionDialog
            question={editing === 'new' ? null : editing}
            busy={busy}
            error={error}
            onSave={(input) => void run(() => data.saveStandardQuestion(editing === 'new' ? null : editing.id, input), editing === 'new' ? 'Question added.' : 'Question saved.')}
            onCancel={() => setEditing(null)}
          />
        )}
      </div>
    </div>
  );
}
