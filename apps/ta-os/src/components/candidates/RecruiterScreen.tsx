import { Input, Select, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import type { HomeData, QueueAction, ScreeningQuestionRow, TaOsData, WatchlistFlag } from '../../data/types';
import { moveCandidate, offeredActions, type BoardApplication } from '../../domain/board';
import { timeInQueue, type ApplicationLine } from '../../domain/candidates';
import { shortCriterion, watchlistChip } from '../../domain/pipeline';
import { answerProblem, applicationAnswers, ensureScreenLevel, isScreen, missingStandard, parseChoices, questionKey, roundQuestions } from '../../domain/screeningForm';
import { interviewBlocker } from '../../domain/watchlist';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip, VerdictChip } from '../ui/Chip';
import { DecisionForm, type DecisionOption } from '../ui/DecisionForm';
import { NextStepBanner } from '../ui/NextStepBanner';
import { BackLink, PageHead } from '../ui/PageHead';
import { useTask } from './taskStyles';

const useStyles = makeStyles({
  question: { display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: `1px solid ${T.color.divider}`, minWidth: 0 },
  questionText: { flex: '1 1 240px', minWidth: 0, fontSize: T.type.body.size, padding: 0 },
  answer: { flex: '0 1 260px', display: 'flex', flexDirection: 'column', gap: '4px' },
  radios: { display: 'flex', gap: '14px', flexWrap: 'wrap' },
  radio: { display: 'inline-flex', gap: '6px', alignItems: 'center', minHeight: T.size.compactControl, cursor: 'pointer' },
  radioInput: { width: '16px', height: '16px', margin: 0, accentColor: T.color.accent },
  saved: { fontSize: T.type.meta, color: T.color.status.green.text },
});

const MOVE: Record<QueueAction, DecisionOption<QueueAction>> = {
  MoveToInterview: { value: 'MoveToInterview', label: 'Move to interview', detail: 'Scheduling is the next step.' },
  PutOnHold: { value: 'PutOnHold', label: 'Hold', detail: 'Stays in Recruiter screen, marked On hold.' },
  ReturnToReview: { value: 'ReturnToReview', label: 'Return to review', detail: 'Off hold, back among the candidates to screen.' },
};

/**
 * The recruiter screen (design L): what the AI found on the left; the standard and role questions and the recruiter's
 * decision on the right. Answers are facts from the call, saved on the application (ADR 0016); nothing sorts or scores
 * by them. The decision goes through ta_Transition with the recruiter's name and reason.
 */
export function RecruiterScreen({
  data,
  requisitionId,
  line,
  home,
  screened,
  flag,
  actorId,
  now,
  onBack,
  onOpenResume,
  onOpenEvidence,
  onMoved,
}: {
  data: TaOsData;
  requisitionId: string;
  line: ApplicationLine;
  home: HomeData;
  screened: BoardApplication | null;
  flag: WatchlistFlag | null;
  actorId: string | null;
  now: Date;
  onBack: () => void;
  onOpenResume: () => void;
  onOpenEvidence: () => void;
  /** After the decision is recorded: where the candidate went. */
  onMoved: (to: string) => void;
}) {
  const task = useTask();
  const styles = useStyles();
  const [standard, setStandard] = useState<ScreeningQuestionRow[] | null>(null);
  const [round, setRound] = useState<ScreeningQuestionRow[]>([]);
  // Answers by question text, so a standard question and the round's copy of it share one answer.
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Whether this application already has answers on file (then a blank one clears its row).
  const [stored, setStored] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.listStandardQuestions(), data.listLevels(requisitionId), data.listRoundQuestions(requisitionId), data.listScreeningAnswers(requisitionId)])
      .then(([std, levels, rows, all]) => {
        if (cancelled) return;
        const level = [...levels].sort((a, b) => a.ordinal - b.ordinal).find(isScreen);
        const mine = level ? roundQuestions(rows, level.id) : [];
        const byId = applicationAnswers(all, line.id);
        setStandard(std);
        setRound(mine);
        setAnswers(Object.fromEntries(mine.filter((q) => byId[q.id] !== undefined).map((q) => [questionKey(q), byId[q.id]!])));
        setStored(Object.keys(byId).length > 0);
      })
      .catch((e: unknown) => !cancelled && (setStandard([]), setError(e instanceof Error ? e.message : String(e))));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, line.id]);

  const standardKeys = useMemo(() => new Set((standard ?? []).map(questionKey)), [standard]);
  const role = round.filter((q) => !standardKeys.has(questionKey(q)));
  const asked = [...(standard ?? []), ...role];
  const problems = Object.fromEntries(
    asked.map((q) => [questionKey(q), answers[questionKey(q)] ? answerProblem({ ...q, required: false }, answers[questionKey(q)]) : null]).filter(([, p]) => p),
  ) as Record<string, string>;
  const unanswered = asked.filter((q) => q.required && !answers[questionKey(q)]?.trim()).length;
  const set = (q: ScreeningQuestionRow, value: string) => (setSaved(false), setAnswers((a) => ({ ...a, [questionKey(q)]: value })));

  /** Saves the answers; standard questions not yet on the requisition are copied to it first, so each answer keeps its question. */
  const save = async () => {
    if (Object.keys(problems).length) throw new Error('Correct the answers marked below first.');
    // Nothing asked and nothing stored: a decision alone copies no questions and writes no rows.
    if (!stored && !Object.values(answers).some((a) => a.trim())) return;
    const levelId = await ensureScreenLevel(data, requisitionId);
    let rows = roundQuestions(await data.listRoundQuestions(requisitionId), levelId);
    const missing = missingStandard(standard ?? [], rows);
    if (missing.length) {
      await data.addRoundQuestions(requisitionId, levelId, missing);
      rows = roundQuestions(await data.listRoundQuestions(requisitionId), levelId);
    }
    setRound(rows);
    await data.saveApplicationAnswers(requisitionId, line.id, rows.map((question) => ({ question, answer: answers[questionKey(question)] ?? '' })), actorId);
    setStored(true);
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const must = (screened?.evidence ?? []).filter((e) => e.mustHave);
  const unclear = must.filter((e) => e.verdict !== 'Met');
  const watch = watchlistChip(flag);
  const blocker = interviewBlocker(flag);
  const waited = timeInQueue(line.since, now);
  const options = offeredActions(line.queue).map((a) => MOVE[a]);

  return (
    <div className={task.root} role="region" aria-label={`Recruiter screen for ${line.code}`}>
      <BackLink to={`${home.requisition.name} pipeline`} onClick={onBack} />
      <PageHead
        title={`Recruiter screen · ${line.code}`}
        chip={line.queue === 'Hold' ? <Chip kind="partly">On hold</Chip> : waited ? <Chip kind="neutral">{waited === 'Today' ? 'Arrived today' : `${waited} waiting`}</Chip> : undefined}
        sub={[`${home.requisition.code} ${home.requisition.name}`, watch?.text.toLowerCase(), screened?.queue && line.queue !== 'Hold' ? `the AI sorted this candidate as ${screened.queue}` : null].filter(Boolean).join(' · ')}
      >
        <Button onClick={onOpenResume}>Open resume</Button>
      </PageHead>
      {blocker && <NextStepBanner tone="warning" label="Watchlist" title={blocker} detail="You can still ask the questions and put the candidate on hold." />}
      <div className={task.columns}>
        <Card padded className={task.half} title="What the AI found" aside={home.criteria ? `Against criteria v${home.criteria.version}. It does not move anyone.` : undefined}>
          {must.length === 0 ? (
            <p className={task.text}>The AI match has not run for this resume yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Must-haves">
              {must.map((e) => (
                <li key={e.criterionId ?? e.criterion} className={task.row}>
                  <span className={task.grow}>{e.criterion}</span>
                  <span className={task.chips}>
                    <VerdictChip verdict={e.verdict} size="small" />
                    <button type="button" className={task.link} onClick={onOpenEvidence} aria-label={`Why: ${e.criterion}`}>
                      Why
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {unclear.length > 0 && (
            <div className={task.note}>
              Ask about: {unclear.map((e) => shortCriterion(e.criterion)).join('; ')}. {unclear.length === 1 ? 'It' : 'They'} could not be confirmed from the resume.
            </div>
          )}
        </Card>
        <Card padded className={task.half} label="Questions and your decision">
          {!standard && <Spinner size="tiny" label="Loading the questions" />}
          {standard && (
            <>
              <QuestionGroup label="Standard questions" questions={standard} answers={answers} problems={problems} onAnswer={set} empty="No standard questions yet. Add them under Settings, Screening questions." />
              <QuestionGroup label="For this role" questions={role} answers={answers} problems={problems} onAnswer={set} empty="No role questions. Add them on the requisition's Brief." />
              <div className={task.chips}>
                <Button compact disabled={busy} onClick={() => void run(async () => (await save(), setSaved(true)))}>
                  Save for later
                </Button>
                {saved && (
                  <span role="status" className={styles.saved}>
                    Answers saved.
                  </span>
                )}
              </div>
            </>
          )}
          {options.length === 0 ? (
            <p className={task.text}>{line.queue === 'Interview' ? 'This candidate is already in Interview.' : 'Nothing to decide here yet: the AI match runs first.'}</p>
          ) : (
            <DecisionForm<QueueAction>
              legend="Your decision"
              options={options}
              note={
                <>
                  The answers are saved with your decision, and the move is written to the activity log with your name and reason.
                  {unanswered > 0 ? ` ${unanswered === 1 ? '1 required question has' : `${unanswered} required questions have`} no answer yet; you can still decide.` : ''}
                </>
              }
              submitLabel="Record decision"
              busy={busy || !standard}
              error={error}
              onSubmit={(action, reason) =>
                void run(async () => {
                  await save();
                  const out = await moveCandidate(data, { ...(screened ?? { currentEvidenceVersionId: null, rowVersion: null }), id: line.id, candidateId: line.candidateId, code: line.code, queue: line.queue }, action, { actorId, comment: reason });
                  onMoved(out.to);
                })
              }
            />
          )}
          {options.length === 0 && error && (
            <span role="alert" className={task.error}>
              {error}
            </span>
          )}
        </Card>
      </div>
    </div>
  );
}

function QuestionGroup({
  label,
  questions,
  answers,
  problems,
  empty,
  onAnswer,
}: {
  label: string;
  questions: ScreeningQuestionRow[];
  answers: Record<string, string>;
  problems: Record<string, string>;
  empty: string;
  onAnswer: (q: ScreeningQuestionRow, value: string) => void;
}) {
  const task = useTask();
  const styles = useStyles();
  return (
    <div role="group" aria-label={label}>
      <p className={task.label}>{label}</p>
      {questions.length === 0 && <p className={task.text}>{empty}</p>}
      {questions.map((q) => {
        const key = questionKey(q);
        const value = answers[key] ?? '';
        const name = `${q.text}${q.required ? ' (required)' : ''}`;
        return (
          <div key={q.id} className={styles.question}>
            <span className={styles.questionText}>
              {q.text}
              {q.required && <span className={task.k}> · required</span>}
            </span>
            <div className={styles.answer}>
              {q.answerType === 'Yes or no' ? (
                <div className={styles.radios} role="radiogroup" aria-label={name}>
                  {(['Yes', 'No', ''] as const).map((v) => (
                    <label key={v || 'none'} className={styles.radio}>
                      <input className={styles.radioInput} type="radio" name={q.id} checked={value.toLowerCase() === v.toLowerCase()} onChange={() => onAnswer(q, v)} />
                      {v || 'Not asked'}
                    </label>
                  ))}
                </div>
              ) : q.answerType === 'Choice' && parseChoices(q.choices).length > 0 ? (
                <Select aria-label={name} value={value} onChange={(_, d) => onAnswer(q, d.value)}>
                  <option value="">Not asked</option>
                  {parseChoices(q.choices).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  aria-label={name}
                  type={q.answerType === 'Number' ? 'number' : q.answerType === 'Date' ? 'date' : 'text'}
                  value={value}
                  maxLength={2000}
                  onChange={(_, d) => onAnswer(q, d.value)}
                />
              )}
              {problems[key] && (
                <span role="alert" className={task.error}>
                  {problems[key]}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
