import { Body1, Button, Caption1, Text, makeStyles, tokens } from '@fluentui/react-components';
import { Add16Regular, ArrowDownload16Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { InterviewLevel, ScreeningQuestionRow, TaOsData } from '../../data/types';
import { plural } from '../../domain/format';
import { missingStandard, roundQuestions } from '../../domain/screeningForm';
import { QuestionDialog, QuestionList } from '../screening/ScreeningParts';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '12px', borderTop: `1px solid ${C.divider}` },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  grow: { flex: 1 },
  muted: { color: C.muted },
});

/**
 * The screening questions of one Recruiter screen round (ADR 0014): the TA team's standard ones, copied here, plus the
 * role's own. They can change at any time; each answer keeps the question as it was asked.
 */
export function ScreenRoundQuestions({
  data,
  requisitionId,
  level,
  onChanged,
}: {
  data: TaOsData;
  requisitionId: string;
  level: InterviewLevel;
  onChanged: (message: string) => void;
}) {
  const styles = useStyles();
  const [questions, setQuestions] = useState<ScreeningQuestionRow[] | null>(null);
  const [loads, setLoads] = useState(0);
  const [editing, setEditing] = useState<ScreeningQuestionRow | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .listRoundQuestions(requisitionId)
      .then((rows) => !cancelled && setQuestions(roundQuestions(rows, level.id)))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, level.id, loads]);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      const message = await work();
      setEditing(null);
      setLoads((n) => n + 1);
      onChanged(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const addStandard = () =>
    run(async () => {
      const missing = missingStandard(await data.listStandardQuestions(), questions ?? []);
      if (missing.length === 0) return `${level.name} already has every standard screening question.`;
      await data.addRoundQuestions(requisitionId, level.id, missing);
      return `${plural(missing.length, 'standard question')} added to ${level.name}.`;
    });

  return (
    <section className={styles.root} aria-label={`${level.name} screening questions`}>
      <div className={styles.head}>
        <Text weight="semibold" className={styles.grow}>
          {level.name}: screening form
        </Text>
        <Button size="small" icon={<ArrowDownload16Regular />} disabled={busy || !questions} onClick={() => void addStandard()}>
          Add standard screening questions
        </Button>
        <Button size="small" icon={<Add16Regular />} disabled={busy || !questions} onClick={() => (setError(null), setEditing('new'))}>
          Add question
        </Button>
      </div>
      <Caption1 className={styles.muted}>
        The recruiter asks these on the call and records each answer on the candidate's Interviews tab. A required question must be answered before the
        screen is submitted.
      </Caption1>
      {error && !editing && <Body1 role="alert">{error}</Body1>}
      {questions && questions.length === 0 && <Body1 className={styles.muted}>No screening questions yet.</Body1>}
      {questions && questions.length > 0 && (
        <QuestionList
          label={`${level.name} screening questions`}
          questions={questions}
          busy={busy}
          onEdit={(q) => (setError(null), setEditing(q))}
          onRemove={(q) => void run(async () => (await data.deleteRoundQuestion(q.id), `“${q.text}” removed from ${level.name}.`))}
        />
      )}
      {editing && (
        <QuestionDialog
          question={editing === 'new' ? null : editing}
          busy={busy}
          error={error}
          onSave={(input) =>
            void run(async () => {
              if (editing === 'new') await data.addRoundQuestions(requisitionId, level.id, [input]);
              else await data.updateRoundQuestion(editing.id, input);
              return editing === 'new' ? `Question added to ${level.name}.` : 'Question saved.';
            })
          }
          onCancel={() => setEditing(null)}
        />
      )}
    </section>
  );
}
