import { Body1, Button, MessageBar, MessageBarBody, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { Add16Regular, ClipboardTask20Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { QuestionDialog, QuestionList } from '../components/screening/ScreeningParts';
import { C } from '../components/ui/colors';
import type { ScreeningQuestionRow, TaOsData } from '../data/types';
import { SUGGESTED_SCREENING_QUESTIONS } from '../domain/screeningForm';

const useStyles = makeStyles({
  headText: { display: 'flex', flexDirection: 'column', gap: '4px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  muted: { color: C.muted },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', alignItems: 'center' },
});

/**
 * The TA team's standard recruiter screening questions (ADR 0014). A requisition's Recruiter screen round copies them on
 * the Interview kit page; later changes here do not change a round that already has them.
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

  const run = async (work: () => Promise<void>, message: string) => {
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

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.headText}>
          <h1 className={styles.h1}>Screening questions</h1>
          <Body1 className={styles.muted}>
            The standard questions a recruiter asks on every screening call. Add them to a requisition's Recruiter screen round on its Interview kit page,
            next to the role's own questions. Answers are facts from the call: they are never scored, ranked or read by the AI.
          </Body1>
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
          <SectionCard
            title="Standard questions"
            icon={<ClipboardTask20Regular />}
            aside={
              <Button size="small" icon={<Add16Regular />} disabled={busy} onClick={() => (setError(null), setEditing('new'))}>
                Add question
              </Button>
            }
          >
            {questions.length === 0 ? (
              <div className={styles.actions}>
                <Body1 className={styles.muted}>No standard questions yet.</Body1>
                <Button
                  appearance="primary"
                  size="small"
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
              />
            )}
          </SectionCard>
        )}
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
