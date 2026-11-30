import { MessageBar, MessageBarBody, Spinner, makeStyles, mergeClasses } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import type { CandidateView } from '../components/candidates/CandidatePage';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Card, CardRow } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { BackLink, PageHead } from '../components/ui/PageHead';
import type { CalendarEvent, HomeData, TaOsData } from '../data/types';
import { eventsOn, sameDay, weekRange } from '../domain/calendar';
import { formatDay, formatDue, plural } from '../domain/format';
import { interviewWeek } from '../domain/today';
import { T } from '../tokens';

const useStyles = makeStyles({
  week: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))', gap: '8px', overflowX: 'auto' },
  day: { padding: '12px', minHeight: '92px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.boardCard, display: 'flex', flexDirection: 'column', gap: '4px' },
  today: { border: `1px solid ${T.color.accent}`, backgroundColor: T.color.accentPanel },
  dayName: { fontSize: T.type.label, fontWeight: 700, color: T.color.muted, textTransform: 'uppercase', letterSpacing: T.type.sectionLabelSpacing },
  dayNum: { fontSize: '18px', fontWeight: 700 },
  dayText: { fontSize: T.type.label, color: T.color.muted },
  title: { fontWeight: 600 },
  meta: { fontSize: T.type.meta, color: T.color.muted, marginTop: '2px' },
  actions: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' },
  when: { display: 'inline-block', minWidth: '150px', marginRight: '12px', fontWeight: 600 },
  empty: { color: T.color.muted },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
});

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });

/**
 * Interviews (design T): one week of interviews scheduled in GTAOS, the candidates in Interview with nothing
 * scheduled, the scorecards still outstanding and the candidates ready for an outcome. The person's other Outlook
 * meetings are counted per day when the calendar can be read; the page works without it.
 */
export function Interviews({
  data,
  actorId,
  reloadKey,
  onBack,
  onOpenCandidate,
  onOpenConnections,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  onBack: () => void;
  onOpenCandidate: (reqId: string, applicationId: string, view?: CandidateView) => void;
  onOpenConnections: () => void;
}) {
  const page = usePage();
  const styles = useStyles();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const [offset, setOffset] = useState(0);
  // The person's Outlook events for the week shown; null with `failed` when the calendar cannot be read.
  const [events, setEvents] = useState<{ key: number; rows: CalendarEvent[] | null } | null>(null);
  const day = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset * 7), [now, offset]);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey]);
  useEffect(() => {
    let cancelled = false;
    const { start, end } = weekRange(day);
    data
      .listCalendarEvents(start, end)
      .then((rows) => !cancelled && setEvents({ key: offset, rows }))
      .catch(() => !cancelled && setEvents({ key: offset, rows: null }));
    return () => {
      cancelled = true;
    };
  }, [data, day, offset, reloadKey]);

  const week = useMemo(() => (homes ? interviewWeek(homes, day, now) : null), [homes, day, now]);
  const outlook = events?.key === offset ? events.rows : undefined;
  const who = (name: string, id: string | null) => (id && id === actorId ? 'you' : name);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <BackLink to="Today" onClick={onBack} />
        <PageHead
          title="Interviews"
          sub={
            week
              ? `${formatDay(week.days[0]!.day.toISOString())} – ${formatDay(week.days[6]!.day.toISOString())} · ${week.scheduled.length} scheduled · ${week.toSchedule.length} to schedule · ${plural(week.outstanding.length, 'scorecard')} outstanding`
              : undefined
          }
        >
          <Button aria-label="Previous week" onClick={() => setOffset((n) => n - 1)}>
            ←
          </Button>
          <Button disabled={offset === 0} onClick={() => setOffset(0)}>
            This week
          </Button>
          <Button aria-label="Next week" onClick={() => setOffset((n) => n + 1)}>
            →
          </Button>
        </PageHead>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!week && !error && <Spinner label="Loading interviews" />}
        {week && (
          <>
            <ol className={styles.week} style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label="Week">
              {week.days.map((d) => {
                const other = outlook ? eventsOn(outlook, d.day).length : null;
                return (
                  <li key={d.day.toISOString()} className={mergeClasses(styles.day, sameDay(d.day, now) && styles.today)} aria-current={sameDay(d.day, now) ? 'date' : undefined}>
                    <span className={styles.dayName}>{weekday.format(d.day)}</span>
                    <span className={styles.dayNum}>{d.day.getDate()}</span>
                    <span className={styles.dayText}>{d.interviews.length === 0 ? 'No interviews' : plural(d.interviews.length, 'interview')}</span>
                    {other !== null && other > 0 && <span className={styles.dayText}>{plural(other, 'Outlook event')}</span>}
                  </li>
                );
              })}
            </ol>
            {outlook === null && (
              <NextStepBanner tone="warning" label="Outlook calendar" title="Your Outlook calendar could not be read." detail="Interviews scheduled in GTAOS still show here; your other meetings do not.">
                <Button onClick={onOpenConnections}>Check the connection</Button>
              </NextStepBanner>
            )}
            <Card title={`Scheduled this week · ${week.scheduled.length}`}>
              {week.scheduled.length === 0 && (
                <CardRow>
                  <span className={styles.empty}>No interviews are scheduled in this week.</span>
                </CardRow>
              )}
              {week.scheduled.map((x) => (
                <CardRow
                  key={x.interview.id}
                  actions={
                    <div className={styles.actions}>
                      <Chip kind="info">Form sent in Teams</Chip>
                      <Button compact aria-label={`Reschedule the interview for ${x.code}`} onClick={() => onOpenCandidate(x.reqId, x.interview.applicationId, 'journey')}>
                        Reschedule
                      </Button>
                    </div>
                  }
                >
                  <div>
                    <span className={styles.when}>
                      {formatDue(x.interview.scheduledAt)} · {time.format(new Date(x.interview.scheduledAt!))}
                    </span>
                    <button type="button" className={styles.link} onClick={() => onOpenCandidate(x.reqId, x.interview.applicationId, 'journey')}>
                      {x.code}
                    </button>{' '}
                    · {x.role}
                  </div>
                  <div className={styles.meta}>Interviewer: {x.interviewer} · the interview form went to them in Teams when it was scheduled</div>
                </CardRow>
              ))}
            </Card>
            <Card title={`To schedule · ${week.toSchedule.length}`}>
              {week.toSchedule.length === 0 && (
                <CardRow>
                  <span className={styles.empty}>Every candidate in Interview has an interview.</span>
                </CardRow>
              )}
              {week.toSchedule.map((c) => (
                <CardRow
                  key={c.applicationId}
                  actions={
                    <Button compact appearance="primary" aria-label={`Schedule interview for ${c.code}`} onClick={() => onOpenCandidate(c.reqId, c.applicationId, 'journey')}>
                      Schedule interview
                    </Button>
                  }
                >
                  <div>
                    <button type="button" className={styles.link} onClick={() => onOpenCandidate(c.reqId, c.applicationId, 'journey')}>
                      {c.code}
                    </button>{' '}
                    · {c.role}
                  </div>
                  <div className={styles.meta}>In Interview {c.days === null ? '' : c.days === 0 ? 'since today ' : `for ${plural(c.days, 'day')} `}with no date and no interviewer</div>
                </CardRow>
              ))}
            </Card>
            <Card title={`Scorecards outstanding · ${week.outstanding.length}`}>
              {week.outstanding.length === 0 && (
                <CardRow>
                  <span className={styles.empty}>No scorecard is outstanding.</span>
                </CardRow>
              )}
              {week.outstanding.map((x) => {
                const mine = !!actorId && x.interview.interviewerId === actorId;
                return (
                  <CardRow
                    key={x.interview.id}
                    actions={
                      <div className={styles.actions}>
                        <Chip kind={x.sla.kind === 'overdue' ? 'notMet' : x.sla.kind === 'dueSoon' ? 'partly' : 'neutral'}>{x.sla.kind === 'onTime' ? `Interviewed ${formatDay(x.interview.scheduledAt)}` : x.sla.text}</Chip>
                        <Button compact appearance={mine ? 'primary' : 'secondary'} aria-label={`${mine ? 'Open scorecard' : 'Open candidate'} for ${x.code}`} onClick={() => onOpenCandidate(x.reqId, x.interview.applicationId, mine ? 'form' : 'journey')}>
                          {mine ? 'Open scorecard' : 'Open candidate'}
                        </Button>
                      </div>
                    }
                  >
                    <div className={styles.title}>
                      {x.code} · {x.role}
                    </div>
                    <div className={styles.meta}>Waiting on {who(x.interviewer, x.interview.interviewerId)} · the outcome is blocked until it is in</div>
                  </CardRow>
                );
              })}
            </Card>
            <Card title={`Ready for an outcome · ${week.ready.length}`}>
              {week.ready.length === 0 && (
                <CardRow>
                  <span className={styles.empty}>No candidate is waiting for an outcome.</span>
                </CardRow>
              )}
              {week.ready.map((c) => (
                <CardRow
                  key={c.applicationId}
                  actions={
                    <Button compact aria-label={`Record outcome for ${c.code}`} onClick={() => onOpenCandidate(c.reqId, c.applicationId, 'outcome')}>
                      Record outcome
                    </Button>
                  }
                >
                  <div className={styles.title}>
                    {c.code} · {c.role}
                  </div>
                  <div className={styles.meta}>
                    {c.scorecards === 1 ? 'The scorecard is in' : `All ${c.scorecards} scorecards are in`} · the hiring manager decides
                  </div>
                </CardRow>
              ))}
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
