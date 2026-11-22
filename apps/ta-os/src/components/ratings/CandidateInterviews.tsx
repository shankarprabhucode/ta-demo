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
import { useId, useState } from 'react';
import type { InterviewLevel, InterviewRow, Rating, TaOsData } from '../../data/types';
import { RATINGS } from '../../data/types';
import { RATING_WORD, formatWhen } from '../../domain/format';
import { candidatePlan, scheduleBlocker, scheduleInterview, submitFeedback } from '../../domain/interviews';
import { SectionCard } from '../page/Page';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';
import { ScoreTile } from '../ui/Parts';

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

type Person = { id: string; name: string };

/**
 * One candidate's interviews, level by level (ADR 0011): who interviews them and when, set by the recruiter, and each
 * interviewer's overall rating and feedback, side by side and never totalled. An interviewer who still owes feedback
 * sees only their own, so their rating stays independent.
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
  /** The newest published kit, which new interviews use. */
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
  const blocker = scheduleBlocker({ queue, kitId: kit?.id ?? null, levels: levels.length });
  const owesFeedback = plan.some((p) => p.interviews.some((v) => v.interviewerId === actorId && v.status === 'Scheduled'));
  const who = (id: string | null) => (id && users[id]) || people.find((p) => p.id === id)?.name || 'Interviewer';

  const run = async (work: () => Promise<void>, message: string, close: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      close();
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
        gives one overall rating and feedback. Ratings are shown side by side, never totalled or averaged.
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
                              {v.rating && (
                                <span className={styles.line}>
                                  <ScoreTile rating={v.rating} />
                                  <Text>{RATING_WORD[v.rating]}</Text>
                                </span>
                              )}
                              {v.feedback && <Body1 className={styles.feedback}>{v.feedback}</Body1>}
                            </>
                          ))}
                        {v.status === 'Scheduled' && (
                          <div className={styles.line}>
                            {mine && (
                              <Button size="small" appearance="primary" disabled={busy} onClick={() => (setError(null), setGiving(v))}>
                                Give feedback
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
          busy={busy}
          error={error}
          onSave={(interviewerId, date, time) =>
            void run(
              () =>
                scheduling.interview
                  ? data.rescheduleInterview(scheduling.interview.id, { interviewerId: interviewerId!, scheduledAt: new Date(`${date}T${time || '09:00'}:00`).toISOString() })
                  : scheduleInterview(data, { requisitionId, applicationId, levelId: scheduling.level.id, kitId: kit!.id, actorId, interviewerId, date, time }),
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
      {giving && (
        <FeedbackDialog
          code={code}
          level={levels.find((l) => l.id === giving.levelId)?.name ?? 'Interview'}
          busy={busy}
          error={error}
          onSubmit={(rating, feedback) =>
            void run(() => submitFeedback(data, giving, rating, feedback, actorId), `Your feedback for ${code} is submitted.`, () => setGiving(null))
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
  busy,
  error,
  onSave,
  onCancel,
}: {
  code: string;
  level: InterviewLevel;
  interview: InterviewRow | null;
  people: Person[];
  busy: boolean;
  error: string | null;
  onSave: (interviewerId: string | null, date: string, time: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const at = interview?.scheduledAt ? new Date(interview.scheduledAt) : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const [person, setPerson] = useState<string | null>(interview?.interviewerId ?? null);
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
  code,
  level,
  busy,
  error,
  onSubmit,
  onCancel,
}: {
  code: string;
  level: string;
  busy: boolean;
  error: string | null;
  onSubmit: (rating: Rating | null, feedback: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const name = useId();
  const [rating, setRating] = useState<Rating | null>(null);
  const [feedback, setFeedback] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            Your feedback: {code}, {level}
          </DialogTitle>
          <DialogContent className={styles.form}>
            <Caption1 className={styles.muted}>One overall rating against the kit's rubric, and what you heard that supports it. Submitted feedback cannot be changed.</Caption1>
            <div role="radiogroup" aria-label="Overall rating" className={styles.options}>
              {RATINGS.map((r) => (
                <label key={r} className={mergeClasses(styles.option, rating === r && styles.optionOn)}>
                  <input className={styles.radio} type="radio" name={name} value={r} checked={rating === r} onChange={() => setRating(r)} aria-label={RATING_WORD[r]} />
                  <ScoreTile rating={r} />
                  <Text>{RATING_WORD[r]}</Text>
                </label>
              ))}
            </div>
            <Field label="Feedback" required>
              <Textarea value={feedback} rows={5} resize="vertical" maxLength={4000} onChange={(_, d) => setFeedback(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !rating || !feedback.trim()} onClick={() => onSubmit(rating, feedback)}>
              Submit feedback
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
