import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ChevronLeft20Regular, ChevronRight20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { StatusBanner } from '../components/ui/Parts';
import type { CalendarEvent, HomeData, InboxMessage, MyInterviewRow, TaOsData, TaskRow } from '../data/types';
import { eventsOn, linkEvent, sameDay, suggestedSubject, timeRange, weekOf, weekRange, type LinkedEvent } from '../domain/calendar';
import { plural } from '../domain/format';
import { workLists, type WorkItem, type WorkTarget } from '../domain/tasks';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  headText: { flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: '4px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  muted: { color: C.muted },
  nav: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  week: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(150px, 1fr))', gap: '8px', overflowX: 'auto' },
  day: {
    backgroundColor: '#FFFFFF',
    border: `1px solid ${C.border}`,
    borderRadius: '6px',
    minHeight: '320px',
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  today: { border: `2px solid ${C.link}` },
  dayHead: { padding: '8px 10px', borderBottom: `1px solid ${C.divider}`, display: 'flex', alignItems: 'baseline', gap: '6px' },
  dayNum: { fontSize: '20px', fontWeight: tokens.fontWeightBold },
  dayBody: { padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' },
  event: {
    textAlign: 'left',
    border: `1px solid ${C.divider}`,
    borderLeft: `4px solid ${C.border}`,
    borderRadius: '4px',
    padding: '6px 8px',
    backgroundColor: '#FAFAFA',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    font: 'inherit',
    fontSize: '13px',
    minWidth: 0,
  },
  interview: { borderLeft: `4px solid ${C.link}`, backgroundColor: C.tint, cursor: 'pointer', ':hover': { textDecoration: 'none', backgroundColor: C.brandTint } },
  subject: { fontWeight: tokens.fontWeightSemibold, overflow: 'hidden', textOverflow: 'ellipsis' },
  due: {
    textAlign: 'left',
    border: `1px dashed ${C.border}`,
    borderRadius: '4px',
    padding: '6px 8px',
    background: 'none',
    font: 'inherit',
    fontSize: '13px',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  join: { color: C.link, fontSize: '12px' },
});

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const month = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/**
 * Calendar (ADR 0010): the person's Outlook calendar a week at a time, read only. An event that names a requisition
 * or candidate code is an interview and opens that candidate; task and scorecard due dates, and interviews planned in
 * TA OS (ADR 0011), show on their day.
 */
export function Calendar({ data, actorId, reloadKey, onOpen }: { data: TaOsData; actorId: string | null; reloadKey: number; onOpen: (target: WorkTarget) => void }) {
  const styles = useStyles();
  const page = usePage();
  const [anchor, setAnchor] = useState(() => new Date());
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [work, setWork] = useState<{ messages: InboxMessage[]; tasks: TaskRow[]; interviews: MyInterviewRow[] }>({ messages: [], tasks: [], interviews: [] });
  // The week each answer was for, so a week still loading shows the spinner rather than the last week's events.
  const [loaded, setLoaded] = useState<{ week: string; events: CalendarEvent[]; error: string | null } | null>(null);

  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    Promise.all([
      data.loadAllRequisitions(),
      data.listInboxMessages().catch(() => []),
      data.listTasks(actorId).catch(() => []),
      data.listMyInterviews(actorId).catch(() => []),
    ])
      .then(([h, messages, tasks, interviews]) => {
        if (cancelled) return;
        setHomes(h);
        setWork({ messages, tasks, interviews });
      })
      .catch(() => !cancelled && setHomes([]));
    return () => {
      cancelled = true;
    };
  }, [data, actorId, reloadKey]);

  const { start, end } = weekRange(anchor);
  useEffect(() => {
    let cancelled = false;
    data
      .listCalendarEvents(start, end)
      .then((e) => !cancelled && setLoaded({ week: start, events: e, error: null }))
      .catch((e: unknown) => !cancelled && setLoaded({ week: start, events: [], error: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, start, end, reloadKey]);
  const events = loaded?.week === start ? loaded.events : null;
  const calendarError = loaded?.week === start ? loaded.error : null;

  const now = useMemo(() => new Date(), []);
  const days = weekOf(anchor);
  const linked = useMemo(() => (events && homes ? events.map((e) => linkEvent(e, homes)) : []), [events, homes]);
  const dueItems = useMemo(() => {
    if (!homes) return [];
    const lists = workLists({ homes, messages: work.messages, tasks: work.tasks, viewerId: actorId, now, interviews: work.interviews });
    return [...lists.overdue, ...lists.today, ...lists.upcoming].filter((i) => i.dueAt && (i.kind === 'mine' || i.kind === 'scorecard'));
  }, [homes, work, actorId, now]);
  const interviews = linked.filter((e) => e.interview).length;
  const shift = (weeks: number) => setAnchor((a) => new Date(a.getFullYear(), a.getMonth(), a.getDate() + weeks * 7));

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.header}>
          <div className={styles.headText}>
            <h1 className={styles.h1}>Calendar</h1>
            <Body1 className={styles.muted}>
              {month.format(days[0]!)} · {short.format(days[0]!)} – {short.format(days[6]!)} · {events ? `${plural(linked.length, 'event')}, ${plural(interviews, 'interview')}` : 'Loading'}
            </Body1>
          </div>
          <div className={styles.nav}>
            <Button icon={<ChevronLeft20Regular />} aria-label="Previous week" onClick={() => shift(-1)} />
            <Button onClick={() => setAnchor(new Date())}>This week</Button>
            <Button icon={<ChevronRight20Regular />} aria-label="Next week" onClick={() => shift(1)} />
          </div>
        </div>
        {calendarError && (
          <StatusBanner tone="info" lead="Your Outlook calendar could not be read.">
            {calendarError} TA OS reads it through your Office 365 Outlook connection; an account needs an Exchange Online mailbox. Tasks and scorecard due dates still show.
          </StatusBanner>
        )}
        {!calendarError && events && interviews === 0 && (
          <MessageBar intent="info">
            <MessageBarBody>
              No interviews found this week. TA OS spots an interview by the requisition or candidate code in the invitation, for example “{suggestedSubject('REQ-1000', 'C-0001')}”.
            </MessageBarBody>
          </MessageBar>
        )}
        {!events || !homes ? (
          <Spinner label="Loading your calendar" />
        ) : (
          <div className={styles.week} role="grid" aria-label="Week">
            {days.map((d) => {
              const dayEvents = eventsOn(linked, d);
              const dayDue = dueItems.filter((i) => sameDay(new Date(i.dueAt!), d));
              return (
                <section key={d.toISOString()} className={mergeClasses(styles.day, sameDay(d, now) && styles.today)} aria-label={d.toDateString()}>
                  <div className={styles.dayHead}>
                    <Caption1 className={styles.muted}>{weekday.format(d)}</Caption1>
                    <span className={styles.dayNum}>{d.getDate()}</span>
                  </div>
                  <div className={styles.dayBody}>
                    {dayEvents.map((e) => (
                      <EventCard key={e.id} event={e} onOpen={onOpen} />
                    ))}
                    {dayDue.map((i) => (
                      <DueCard key={i.id} item={i} onOpen={onOpen} />
                    ))}
                    {dayEvents.length === 0 && dayDue.length === 0 && <Caption1 className={styles.muted}>Nothing</Caption1>}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function EventCard({ event, onOpen }: { event: LinkedEvent; onOpen: (target: WorkTarget) => void }) {
  const styles = useStyles();
  const link = event.interview;
  const body = (
    <>
      <Caption1 className={styles.muted}>{timeRange(event)}</Caption1>
      <span className={styles.subject}>{event.subject || '(no subject)'}</span>
      {link && (
        <span>
          <Chip kind="stage" size="small">
            {link.candidateCode ? `Interview · ${link.candidateCode}` : 'Interview'}
          </Chip>
        </span>
      )}
      {event.location && <Caption1 className={styles.muted}>{event.location}</Caption1>}
      {event.joinUrl && (
        <a className={styles.join} href={event.joinUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          Join in Teams
        </a>
      )}
    </>
  );
  if (!link?.reqId) return <div className={styles.event}>{body}</div>;
  const target: WorkTarget = link.applicationId
    ? { kind: 'candidate', reqId: link.reqId, applicationId: link.applicationId }
    : { kind: 'requisition', reqId: link.reqId, target: { kind: 'queues' } };
  return (
    <div
      role="button"
      tabIndex={0}
      className={mergeClasses(styles.event, styles.interview)}
      title={`Open ${link.reqLabel}${link.candidateCode ? ` · ${link.candidateCode}` : ''}`}
      onClick={() => onOpen(target)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen(target)}
    >
      {body}
    </div>
  );
}

function DueCard({ item, onOpen }: { item: WorkItem; onOpen: (target: WorkTarget) => void }) {
  const styles = useStyles();
  return (
    <button type="button" className={styles.due} onClick={() => onOpen(item.open)}>
      <Caption1 className={styles.muted}>{item.id.startsWith('interview:') ? 'Interview' : item.kind === 'scorecard' ? 'Scorecard due' : 'Task due'}</Caption1>
      <Text size={200} weight="semibold">
        {item.title}
      </Text>
    </button>
  );
}
