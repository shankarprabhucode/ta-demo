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
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { CalendarAdd16Regular, PeopleTeam20Regular } from '@fluentui/react-icons';
import { useEffect, useId, useState } from 'react';
import type { InterviewLevel, InterviewRow, Recommendation, ScreeningAnswerRow, ScreeningQuestionRow, TaOsData } from '../../data/types';
import { RECOMMENDATIONS } from '../../data/types';
import { RATING_WORD, formatWhen } from '../../domain/format';
import { candidatePlan, scheduleBlocker, scheduleInterview, submitFeedback } from '../../domain/interviews';
import { answersOf, isScreen, roundQuestions, screenWarning } from '../../domain/screeningForm';
import { SectionCard } from '../page/Page';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';
import { ScoreTile } from '../ui/Parts';
import { ScreenAnswers, ScreeningFormDialog } from './ScreeningForm';

const useStyles = makeStyles({
  levels: { display: 'flex', flexDirection: 'column', gap: '4px' },
  level: { padding: '12px 0', borderTop: `1px solid ${C.divider}`, ':first-child': { borderTop: 'none', paddingTop: 0 }, display: 'flex', flexDirection: 'column', gap: '8px' },
  levelHead: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  grow: { flex: 1 },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' },
  card: { padding: '12px 14px', borderRadius: '8px', border: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: '6px', backgroundColor: '#FFFFFF' },
  cancelled: { opacity: 0.6 },
  line: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  feedback: { whiteSpace: 'pre-wrap' },
  options: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' },
  option: {
    position: 'relative',
    padding: '8px 10px',
    border: `1px solid ${C.borderStrong}`,
    borderRadius: '8px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    ':focus-within': { outline: `2px solid ${C.stage}`, outlineOffset: '1px' },
  },
  optionOn: { border: `2px solid ${C.text}`, padding: '7px 9px', backgroundColor: C.selectedRow },
  radio: { position: 'absolute', opacity: 0, width: '1px', height: '1px', margin: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  when: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: tokens.spacingHorizontalM },
});

const STATUS_CHIP = { Scheduled: 'stage', 'Feedback submitted': 'met', Cancelled: 'neutral' } as const;
const RECOMMENDATION_CHIP = { 'Move ahead': 'met', Hold: 'partly', Reject: 'notMet' } as const;

type Person = { id: string; name: string };

/**
 * One candidate's interviews, round by round (ADR 0011, 0015): who interviews them and when, set by the recruiter, and
 * each interviewer's recommendation (Move ahead, Hold, Reject) and feedback, side by side and never counted. An
 * interviewer who still owes feedback sees only their own, so their recommendation stays independent.
 */
export function CandidateInterviews({
  data,
  requisitionId,
  applicationId,
  code,
  queue,
  actorId,
  levels,
  interviews,
  kit,
  users,
  onChanged,
}: {
  data: TaOsData;
  requisitionId: string;
  applicationId: string;
  code: string;
  queue: string | null;
  actorId: string | null;
  levels: InterviewLevel[];
  interviews: InterviewRow[];
  /** The newest published kit, if any: its questions are optional guidance for the interviewer (ADR 0015). */
  kit: { id: string; version: number } | null;
  users: Record<string, string>;
  onChanged: (message: string) => void;
}) {
  const styles = useStyles();
  const plan = candidatePlan(levels, interviews, applicationId);
  const [scheduling, setScheduling] = useState<{ level: InterviewLevel; interview: InterviewRow | null } | null>(null);
  const [cancelling, setCancelling] = useState<InterviewRow | null>(null);
  const [giving, setGiving] = useState<InterviewRow | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocker = scheduleBlocker({ queue, levels: levels.length });
  const owesFeedback = plan.some((p) => p.interviews.some((v) => v.interviewerId === actorId && v.status === 'Scheduled'));
  const who = (id: string | null) => (id && users[id]) || people.find((p) => p.id === id)?.name || 'Interviewer';
  const [screening, setScreening] = useState<{ questions: ScreeningQuestionRow[]; answers: ScreeningAnswerRow[] } | null>(null);
  const [screenLoads, setScreenLoads] = useState(0);
  const hasScreen = levels.some(isScreen);

  // The screening questions and answers (ADR 0014), only when the requisition has a recruiter screen round.
  useEffect(() => {
    if (!hasScreen) return;
    let cancelled = false;
    Promise.all([data.listRoundQuestions(requisitionId), data.listScreeningAnswers(requisitionId)])
      .then(([questions, answers]) => !cancelled && setScreening({ questions, answers }))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, hasScreen, interviews, screenLoads]);

  const run = async (work: () => Promise<void>, message: string, close: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      close();
      setScreenLoads((n) => n + 1);
      onChanged(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const openSchedule = async (level: InterviewLevel, interview: InterviewRow | null) => {
    setError(null);
    setScheduling({ level, interview });
    if (people.length === 0) {
      try {
        setPeople(await data.listPeople());
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }
  };

  return (
    <SectionCard title="Interviews" icon={<PeopleTeam20Regular />}>
      <Caption1 className={styles.muted}>
        The recruiter assigns each level to an interviewer with a date; send the invitation from Outlook or Teams with “{code}” in the subject. Each interviewer
        recommends Move ahead, Hold or Reject with written feedback; the hiring manager records the outcome. Recommendations are shown side by side, never
        counted or totalled.
      </Caption1>
      {blocker && <Body1 className={styles.muted}>{blocker}</Body1>}
      {owesFeedback && (
        <Body1>Give your own feedback first: the other interviewers' ratings for {code} show here once yours is submitted, so your rating stays your own.</Body1>
      )}
      {plan.length > 0 && (
        <div className={styles.levels}>
          {plan.map(({ level, interviews: rows }) => (
            <section key={level.id} className={styles.level} aria-label={level.name}>
              <div className={styles.levelHead}>
                <Text weight="semibold">{level.name}</Text>
                <Caption1 className={mergeClasses(styles.muted, styles.grow)}>{[level.lengthMinutes ? `${level.lengthMinutes} min` : null, level.focus].filter(Boolean).join(' · ')}</Caption1>
                {!blocker && (
                  <Button size="small" icon={<CalendarAdd16Regular />} disabled={busy} onClick={() => void openSchedule(level, null)} aria-label={`Schedule ${level.name}`}>
                    {rows.some((v) => v.status !== 'Cancelled') ? 'Add interviewer' : 'Schedule'}
                  </Button>
                )}
              </div>
              {rows.length === 0 ? (
                <Caption1 className={styles.muted}>Not scheduled.</Caption1>
              ) : (
                <div className={styles.cards}>
                  {rows.map((v) => {
                    const mine = v.interviewerId === actorId;
                    const hidden = owesFeedback && !mine && v.status === 'Feedback submitted';
                    const screenAnswers = isScreen(level) && screening ? screening.answers.filter((a) => a.interviewId === v.id) : null;
                    return (
                      <div key={v.id} className={mergeClasses(styles.card, v.status === 'Cancelled' && styles.cancelled)} aria-label={`${level.name}, ${who(v.interviewerId)}`}>
                        <div className={styles.line}>
                          <Text weight="semibold">{who(v.interviewerId)}</Text>
                          {v.status && (
                            <Chip kind={STATUS_CHIP[v.status]} size="small">
                              {v.status}
                            </Chip>
                          )}
                        </div>
                        <Caption1 className={styles.muted}>{v.scheduledAt ? formatWhen(v.scheduledAt) : 'No date'}</Caption1>
                        {v.status === 'Feedback submitted' &&
                          (hidden ? (
                            <Caption1 className={styles.muted}>Submitted. Shown once your feedback is in.</Caption1>
                          ) : (
                            <>
                              {v.recommendation && (
                                <span className={styles.line}>
                                  <Chip kind={RECOMMENDATION_CHIP[v.recommendation]}>{v.recommendation}</Chip>
                                </span>
                              )}
                              {!v.recommendation && v.rating && (
                                <span className={styles.line}>
                                  <ScoreTile rating={v.rating} />
                                  <Text>{RATING_WORD[v.rating]}</Text>
                                </span>
                              )}
                              {v.feedback && <Body1 className={styles.feedback}>{v.feedback}</Body1>}
                            </>
                          ))}
                        {screenAnswers && v.status !== 'Cancelled' && <ScreenAnswers questions={roundQuestions(screening!.questions, level.id)} answers={screenAnswers} />}
                        {v.status === 'Scheduled' && (
                          <div className={styles.line}>
                            {mine && (
                              <Button size="small" appearance="primary" disabled={busy || (isScreen(level) && !screening)} onClick={() => (setError(null), setGiving(v))}>
                                {isScreen(level) ? 'Fill screening form' : 'Give feedback'}
                              </Button>
                            )}
                            <Button size="small" appearance="subtle" disabled={busy} onClick={() => void openSchedule(level, v)}>
                              Change
                            </Button>
                            <Button size="small" appearance="subtle" disabled={busy} onClick={() => (setError(null), setCancelling(v))}>
                              Cancel
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {scheduling && (
        <ScheduleDialog
          code={code}
          level={scheduling.level}
          interview={scheduling.interview}
          people={people}
          defaultPerson={isScreen(scheduling.level) ? actorId : null}
          warning={scheduling.interview ? null : screenWarning(levels, interviews, applicationId, scheduling.level.id)}
          busy={busy}
          error={error}
          onSave={(interviewerId, date, time) =>
            void run(
              () =>
                scheduling.interview
                  ? data.rescheduleInterview(scheduling.interview.id, { interviewerId: interviewerId!, scheduledAt: new Date(`${date}T${time || '09:00'}:00`).toISOString() })
                  : scheduleInterview(data, { requisitionId, applicationId, levelId: scheduling.level.id, kitId: kit?.id ?? null, actorId, interviewerId, date, time }),
              `${scheduling.level.name} for ${code} ${scheduling.interview ? 'changed' : 'scheduled'}.`,
              () => setScheduling(null),
            )
          }
          onCancel={() => setScheduling(null)}
        />
      )}
      {cancelling && (
        <CancelDialog
          label={`${levels.find((l) => l.id === cancelling.levelId)?.name ?? 'Interview'} with ${who(cancelling.interviewerId)}`}
          busy={busy}
          error={error}
          onConfirm={(reason) => void run(() => data.cancelInterview(cancelling.id, actorId, reason), 'Interview cancelled.', () => setCancelling(null))}
          onCancel={() => setCancelling(null)}
        />
      )}
      {giving && isScreen(levels.find((l) => l.id === giving.levelId)) && screening && (
        <ScreeningFormDialog
          code={code}
          level={levels.find((l) => l.id === giving.levelId)?.name ?? 'Recruiter screen'}
          questions={roundQuestions(screening.questions, giving.levelId)}
          initial={answersOf(screening.answers, giving.id)}
          busy={busy}
          error={error}
          recommendation={(value, onChange) => <RecommendationPicker value={value} onChange={onChange} />}
          onSave={(answers) =>
            void run(
              () => data.saveScreeningAnswers(giving, roundQuestions(screening.questions, giving.levelId).map((q) => ({ question: q, answer: answers[q.id] ?? '' })), actorId),
              `Screening answers for ${code} saved.`,
              () => setGiving(null),
            )
          }
          onSubmit={(answers, recommendation, feedback) =>
            void run(
              async () => {
                await data.saveScreeningAnswers(giving, roundQuestions(screening.questions, giving.levelId).map((q) => ({ question: q, answer: answers[q.id] ?? '' })), actorId);
                await submitFeedback(data, giving, recommendation, feedback, actorId);
              },
              `The recruiter screen for ${code} is submitted.`,
              () => setGiving(null),
            )
          }
          onCancel={() => setGiving(null)}
        />
      )}
      {giving && !isScreen(levels.find((l) => l.id === giving.levelId)) && (
        <FeedbackDialog
          data={data}
          requisitionId={requisitionId}
          kitId={giving.kitId ?? kit?.id ?? null}
          interview={giving}
          code={code}
          level={levels.find((l) => l.id === giving.levelId)?.name ?? 'Interview'}
          busy={busy}
          error={error}
          onSubmit={(recommendation, feedback) =>
            void run(() => submitFeedback(data, giving, recommendation, feedback, actorId), `Your feedback for ${code} is submitted.`, () => setGiving(null))
          }
          onCancel={() => setGiving(null)}
        />
      )}
    </SectionCard>
  );
}

function ScheduleDialog({
  code,
  level,
  interview,
  people,
  defaultPerson,
  warning,
  busy,
  error,
  onSave,
  onCancel,
}: {
  code: string;
  level: InterviewLevel;
  interview: InterviewRow | null;
  people: Person[];
  /** Who is picked when the dialog opens: the recruiter for their own screen. */
  defaultPerson: string | null;
  /** A word of warning that does not block, such as a later round before the screen. */
  warning: string | null;
  busy: boolean;
  error: string | null;
  onSave: (interviewerId: string | null, date: string, time: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const at = interview?.scheduledAt ? new Date(interview.scheduledAt) : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const [person, setPerson] = useState<string | null>(interview?.interviewerId ?? defaultPerson);
  const [date, setDate] = useState(at ? `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` : '');
  const [time, setTime] = useState(at ? `${pad(at.getHours())}:${pad(at.getMinutes())}` : '10:00');
  const name = people.find((p) => p.id === person)?.name ?? '';
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            {interview ? 'Change' : 'Schedule'} {level.name} for {code}
          </DialogTitle>
          <DialogContent className={styles.form}>
            <Caption1 className={styles.muted}>TA OS records the interviewer and the date; it sends no invitation.</Caption1>
            {warning && <Body1>{warning}</Body1>}
            <Field label="Interviewer" required>
              <Dropdown
                placeholder="Choose a person"
                value={name}
                selectedOptions={person ? [person] : []}
                onOptionSelect={(_, d) => setPerson(d.optionValue ?? null)}
              >
                {people.map((p) => (
                  <Option key={p.id} value={p.id}>
                    {p.name}
                  </Option>
                ))}
              </Dropdown>
            </Field>
            <div className={styles.when}>
              <Field label="Date" required>
                <Input type="date" value={date} onChange={(_, d) => setDate(d.value)} />
              </Field>
              <Field label="Time">
                <Input type="time" value={time} onChange={(_, d) => setTime(d.value)} />
              </Field>
            </div>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !person || !date} onClick={() => onSave(person, date, time)}>
              {interview ? 'Save' : 'Schedule'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

function CancelDialog({ label, busy, error, onConfirm, onCancel }: { label: string; busy: boolean; error: string | null; onConfirm: (reason: string) => void; onCancel: () => void }) {
  const styles = useStyles();
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Cancel {label}?</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>The interview stays on the record as Cancelled, with your reason. Tell the interviewer and the candidate yourself.</Body1>
            <Field label="Reason" required>
              <Textarea value={reason} maxLength={2000} onChange={(_, d) => setReason(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Keep it
            </Button>
            <Button appearance="primary" disabled={busy || !reason.trim()} onClick={() => onConfirm(reason.trim())}>
              Cancel interview
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

function FeedbackDialog({
  data,
  requisitionId,
  kitId,
  interview,
  code,
  level,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  data: TaOsData;
  requisitionId: string;
  kitId: string | null;
  interview: InterviewRow;
  code: string;
  level: string;
  busy: boolean;
  error: string | null;
  onSubmit: (recommendation: Recommendation | null, feedback: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [feedback, setFeedback] = useState('');
  const [questions, setQuestions] = useState<string[] | null>(null);

  // The kit's questions for this round and this candidate's probes: optional guidance, when there is a kit.
  useEffect(() => {
    if (!kitId) return;
    let cancelled = false;
    data
      .loadKit(requisitionId, { id: kitId, criteriaVersionId: null })
      .then((c) => {
        if (cancelled) return;
        const asked = c.questions
          .filter((q) => (q.kind === 'Probe' ? q.applicationId === interview.applicationId : !q.levelId || q.levelId === interview.levelId))
          .sort((a, b) => a.ordinal - b.ordinal)
          .map((q) => (q.kind === 'Probe' ? `Probe: ${q.text}` : q.text));
        setQuestions(asked);
      })
      .catch(() => !cancelled && setQuestions([]));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, kitId, interview.applicationId, interview.levelId]);

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            Your feedback: {code}, {level}
          </DialogTitle>
          <DialogContent className={styles.form}>
            <Caption1 className={styles.muted}>
              Your recommendation and what you heard that supports it. It is a recommendation: the hiring manager records the outcome. Submitted feedback
              cannot be changed.
            </Caption1>
            {questions && questions.length > 0 && (
              <details>
                <summary>Interview questions for this round ({questions.length})</summary>
                <ul aria-label="Interview questions">
                  {questions.map((q, i) => (
                    <li key={i}>
                      <Caption1>{q}</Caption1>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <RecommendationPicker value={recommendation} onChange={setRecommendation} />
            <Field label="Feedback" required>
              <Textarea value={feedback} rows={5} resize="vertical" maxLength={4000} onChange={(_, d) => setFeedback(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !recommendation || !feedback.trim()} onClick={() => onSubmit(recommendation, feedback)}>
              Submit feedback
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** The interviewer's recommendation (ADR 0015): theirs alone (rule 9), never a decision, never counted. */
function RecommendationPicker({ value, onChange }: { value: Recommendation | null; onChange: (recommendation: Recommendation) => void }) {
  const styles = useStyles();
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Your recommendation" className={styles.options}>
      {RECOMMENDATIONS.map((r) => (
        <label key={r} className={mergeClasses(styles.option, value === r && styles.optionOn)}>
          <input className={styles.radio} type="radio" name={name} value={r} checked={value === r} onChange={() => onChange(r)} aria-label={r} />
          <Text>{r}</Text>
        </label>
      ))}
    </div>
  );
}
