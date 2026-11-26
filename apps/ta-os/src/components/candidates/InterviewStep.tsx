import { Field, Input, Select, makeStyles } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import type { HomeData, InterviewRow, TaOsData } from '../../data/types';
import { formatWhen } from '../../domain/format';
import { dateAndTime, ensureInterviewLevel, scheduleInterview } from '../../domain/interviews';
import { RECOMMENDATION_WORD } from '../../domain/pipeline';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '10px' },
  text: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
  muted: { color: T.color.muted },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  item: { display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta },
  grow: { flex: '1 1 220px', minWidth: 0 },
  strong: { fontWeight: 600, color: T.color.ink },
  scorecard: { display: 'flex', flexDirection: 'column', gap: '4px', paddingBottom: '12px', fontSize: T.type.meta },
  feedback: { margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  fields: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end' },
  field: { flex: '1 1 150px' },
  wide: { flex: '2 1 220px' },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' },
  error: { color: T.color.status.red.text, fontSize: T.type.meta },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
});

type Form = { date: string; time: string; interviewerId: string };

/**
 * The Interview step of a candidate's journey (design D): pick the date, the time and the interviewer, and that is
 * the setup. Scheduling is ta_Transition Schedule; the interviewer gets the interview form in Teams as soon as it is
 * scheduled, and their recommendation and feedback come back here. Moving or cancelling one is here too.
 */
export function InterviewStep({
  data,
  requisitionId,
  applicationId,
  home,
  interviews,
  actorId,
  open,
  onChanged,
  onOpenForm,
}: {
  data: TaOsData;
  requisitionId: string;
  applicationId: string;
  home: HomeData;
  /** This application's interviews that are not cancelled. */
  interviews: InterviewRow[];
  actorId: string | null;
  /** The candidate is in Interview with no outcome: interviews can be scheduled and changed. */
  open: boolean;
  onChanged: (text: string) => void;
  /** The signed-in interviewer opens their own interview form. */
  onOpenForm: (interviewId: string) => void;
}) {
  const styles = useStyles();
  const hmId = home.requisition.hiringManagerId;
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState<Form>({ date: '', time: '10:00', interviewerId: hmId ?? '' });
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<{ id: string } & Form | null>(null);
  const [cancelling, setCancelling] = useState<{ id: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!open) return;
    data
      .listPeople()
      .then((rows) => !cancelled && setPeople([...rows].sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, open]);

  const name = (id: string | null) => (id && (home.users[id] ?? people.find((p) => p.id === id)?.name)) || 'Interviewer not set';
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await work());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const schedule = () =>
    run(async () => {
      const levelId = await ensureInterviewLevel(data, requisitionId);
      await scheduleInterview(data, { requisitionId, applicationId, levelId, interviewerId: form.interviewerId || null, date: form.date, time: form.time, kitId: home.kit?.status === 'Published' ? home.kit.id : null, actorId });
      setAdding(false);
      setForm((f) => ({ ...f, date: '' }));
      return `Interview scheduled with ${name(form.interviewerId)}. They get the interview form in Teams.`;
    });

  const fields = (value: Form, change: (f: Form) => void, label: string) => (
    <div className={styles.fields} role="group" aria-label={label}>
      <Field label="Date" required className={styles.field}>
        <Input type="date" value={value.date} onChange={(_, d) => change({ ...value, date: d.value })} />
      </Field>
      <Field label="Time" className={styles.field}>
        <Input type="time" value={value.time} onChange={(_, d) => change({ ...value, time: d.value })} />
      </Field>
      <Field label="Interviewer" required className={styles.wide}>
        <Select value={value.interviewerId} onChange={(_, d) => change({ ...value, interviewerId: d.value })}>
          <option value="">Choose a person</option>
          {/* The person on the interview stays in the list while the directory loads. */}
          {value.interviewerId && !people.some((p) => p.id === value.interviewerId) && <option value={value.interviewerId}>{name(value.interviewerId)}</option>}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.id === hmId ? ' (hiring manager)' : ''}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  const showForm = open && (interviews.length === 0 || adding);
  return (
    <div className={styles.root}>
      {interviews.length > 0 && (
        <ul className={styles.list} aria-label="Interviews">
          {interviews.map((v) => (
            <li key={v.id}>
              <div className={styles.item}>
                <span className={styles.grow}>
                  <span className={styles.strong}>{name(v.interviewerId)}</span> · {v.scheduledAt ? formatWhen(v.scheduledAt) : 'no date'}
                </span>
                <span className={styles.actions}>
                  {v.status === 'Feedback submitted' ? (
                    <Chip kind="met" size="small">
                      Scorecard in{v.recommendation ? ` · ${RECOMMENDATION_WORD[v.recommendation]}` : ''}
                    </Chip>
                  ) : (
                    <Chip kind="info" size="small">
                      Scheduled · form sent in Teams
                    </Chip>
                  )}
                  {v.status === 'Scheduled' && actorId && v.interviewerId === actorId && (
                    <Button compact appearance="primary" onClick={() => onOpenForm(v.id)}>
                      Open your interview form
                    </Button>
                  )}
                  {v.status === 'Scheduled' && open && (
                    <>
                      <button type="button" className={styles.link} aria-label={`Reschedule the interview with ${name(v.interviewerId)}`} onClick={() => (setCancelling(null), setMoving({ id: v.id, ...dateAndTime(v.scheduledAt), interviewerId: v.interviewerId ?? '' }))}>
                        Reschedule
                      </button>
                      <button type="button" className={styles.link} aria-label={`Cancel the interview with ${name(v.interviewerId)}`} onClick={() => (setMoving(null), setCancelling({ id: v.id, reason: '' }))}>
                        Cancel
                      </button>
                    </>
                  )}
                </span>
              </div>
              {/* The interviewer's own words, as on the outcome page: a recommendation, never a decision. */}
              {v.status === 'Feedback submitted' && (
                <div className={styles.scorecard}>
                  <span>
                    <span className={styles.strong}>{v.recommendation ? `Recommends: ${RECOMMENDATION_WORD[v.recommendation]}` : 'No recommendation given'}</span>
                    {v.submittedAt ? <span className={styles.muted}> · sent {formatWhen(v.submittedAt)}</span> : null}
                  </span>
                  {v.feedback ? <p className={styles.feedback}>{v.feedback}</p> : <span className={styles.muted}>No written feedback.</span>}
                </div>
              )}
              {moving?.id === v.id && (
                <div className={styles.root}>
                  {fields(moving, (f) => setMoving({ id: v.id, ...f }), 'Reschedule')}
                  <div className={styles.actions}>
                    <Button
                      compact
                      appearance="primary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          const at = new Date(`${moving.date}T${moving.time || '09:00'}:00`);
                          if (!moving.interviewerId || !moving.date || Number.isNaN(at.getTime())) throw new Error('Choose the date and the interviewer.');
                          await data.rescheduleInterview(v.id, { interviewerId: moving.interviewerId, scheduledAt: at.toISOString() });
                          setMoving(null);
                          return `Interview moved to ${formatWhen(at.toISOString())} with ${name(moving.interviewerId)}.`;
                        })
                      }
                    >
                      Save the new time
                    </Button>
                    <Button compact disabled={busy} onClick={() => setMoving(null)}>
                      Keep it as it is
                    </Button>
                  </div>
                </div>
              )}
              {cancelling?.id === v.id && (
                <div className={styles.root}>
                  <Field label="Reason for cancelling" required hint="Written to the activity log with your name.">
                    <Input value={cancelling.reason} maxLength={1000} onChange={(_, d) => setCancelling({ id: v.id, reason: d.value })} />
                  </Field>
                  <div className={styles.actions}>
                    <Button
                      compact
                      appearance="primary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          if (!cancelling.reason.trim()) throw new Error('Give a reason for cancelling. It is logged with your name.');
                          await data.cancelInterview(v.id, actorId, cancelling.reason.trim());
                          setCancelling(null);
                          return `Interview with ${name(v.interviewerId)} cancelled.`;
                        })
                      }
                    >
                      Cancel the interview
                    </Button>
                    <Button compact disabled={busy} onClick={() => setCancelling(null)}>
                      Keep the interview
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {showForm && (
        <>
          {interviews.length === 0 && <p className={styles.text}>Pick the date. That is all the setup there is.</p>}
          {fields(form, setForm, 'Schedule an interview')}
          <p className={styles.text}>
            When you schedule it, TA OS sends the interview form to the interviewer in Teams. Their recommendation and feedback come back here as the scorecard.
          </p>
          <div className={styles.actions}>
            <Button appearance="primary" disabled={busy} onClick={() => void schedule()}>
              Schedule interview
            </Button>
            {adding && (
              <Button disabled={busy} onClick={() => setAdding(false)}>
                Not now
              </Button>
            )}
          </div>
        </>
      )}
      {open && interviews.length > 0 && !adding && (
        <div className={styles.actions}>
          <Button compact onClick={() => setAdding(true)}>
            Add another interviewer
          </Button>
        </div>
      )}
      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
