import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Add20Regular, Open16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { brand } from '../theme';
import { DecisionRow, StatusBanner } from '../components/ui/Parts';
import { WorkRow } from '../components/work/WorkRow';
import type { CalendarEvent, HomeData, InboxMessage, MyInterviewRow, TaOsData, TaskRow } from '../data/types';
import { suggestedSubject, timeRange } from '../domain/calendar';
import { daysSince, formatDay, formatToday, plural } from '../domain/format';
import { governanceAlerts } from '../domain/governance';
import { queueCounts, type PendingTarget } from '../domain/home';
import { STAGES, stageOf } from '../domain/stages';
import { buildMyDay } from '../domain/myday';
import { myScope, startOfDay, type WorkItem, type WorkTarget } from '../domain/tasks';
import type { TasksView } from './Tasks';
import { PendingRow } from '../components/work/PendingRow';
import { decisions, splitWork } from '../domain/work';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  headActions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  headText: { flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: '4px' },
  cols: { display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-start' },
  main: { flex: '999 1 560px', display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  aside: { flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  muted: { color: C.muted },
  titleLine: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '8px 10px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '12px 10px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  rowButton: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    color: C.link,
    fontWeight: tokens.fontWeightSemibold,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { textDecoration: 'underline' },
  },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  scroll: { overflowX: 'auto' },
  bar: { display: 'flex', height: '14px', borderRadius: '7px', overflow: 'hidden', backgroundColor: '#EDEDED' },
  legend: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' },
  legendRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  swatch: { width: '10px', height: '10px', borderRadius: '2px', flexShrink: 0 },
  count: { marginLeft: 'auto', fontWeight: tokens.fontWeightSemibold },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' },
  tile: {
    textAlign: 'left',
    backgroundColor: '#FFFFFF',
    border: `1px solid ${C.border}`,
    borderRadius: '8px',
    padding: '12px 14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    font: 'inherit',
    cursor: 'pointer',
    ':hover': { borderTopColor: C.link, borderRightColor: C.link, borderBottomColor: C.link, borderLeftColor: C.link },
  },
  subhead: { marginTop: '8px', paddingTop: '12px', borderTop: `1px solid ${C.divider}` },
  tileNum: { fontSize: '28px', lineHeight: '34px', fontWeight: tokens.fontWeightBold },
  tileHot: { color: C.notMet.text },
  agenda: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' },
  agendaRow: { display: 'grid', gridTemplateColumns: '150px 1fr auto', gap: tokens.spacingHorizontalM, alignItems: 'start' },
  alert: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    padding: '10px 12px',
    marginTop: '8px',
    borderLeft: `3px solid ${C.partly.border}`,
    backgroundColor: C.tint,
    borderRadius: '4px',
    ':first-child': { marginTop: 0 },
  },
});

// Stage shades: the current-stage blue darkens as a requisition moves on. Words always sit beside them in the legend.
const STAGE_SHADE: Record<string, string> = {
  Draft: brand[140],
  Criteria: brand[120],
  Screening: brand[100],
  Interviewing: brand[80],
  Decision: brand[60],
};

export function Dashboard({
  data,
  reloadKey,
  actorId,
  onOpen,
  onOpenWork,
  onGo,
  onShowAll,
  onNew,
}: {
  data: TaOsData;
  reloadKey: number;
  actorId: string | null;
  onOpen: (id: string, target?: PendingTarget) => void;
  /** Opens a work item, an interview's candidate or a scorecard (ADR 0010). */
  onOpenWork: (target: WorkTarget) => void;
  /** Opens a section; My tasks on one of its views. */
  onGo: (section: 'inbox' | 'tasks' | 'calendar', view?: TasksView) => void;
  onShowAll: () => void;
  onNew: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // My day (ADR 0010): Inbox emails, the person's tasks and today's calendar. Each may fail on its own; the page stays up.
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [dismissError, setDismissError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [interviews, setInterviews] = useState<MyInterviewRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    const today = startOfDay(new Date());
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    void data.listInboxMessages().then(
      (m) => !cancelled && setMessages(m),
      () => undefined,
    );
    if (actorId) {
      void data.listTasks(actorId).then(
        (t) => !cancelled && setTasks(t),
        () => undefined,
      );
      void data.listMyInterviews(actorId).then(
        (v) => !cancelled && setInterviews(v),
        () => undefined,
      );
    }
    data
      .listCalendarEvents(today.toISOString(), tomorrow.toISOString())
      .then((e) => !cancelled && setEvents(e))
      .catch((e: unknown) => !cancelled && setCalendarError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, actorId, reloadKey]);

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

  const dismiss = async (messageId: string) => {
    try {
      setDismissError(null);
      await data.dismissInboxMessage(messageId);
      setMessages((all) => all.map((m) => (m.id === messageId ? { ...m, status: 'Dismissed' } : m)));
    } catch (e) {
      setDismissError(e instanceof Error ? e.message : String(e));
    }
  };

  const now = useMemo(() => new Date(), []);
  const view = useMemo(() => {
    if (!homes) return null;
    // The page is always the viewer's; someone on no requisition sees every open one, and is told so.
    const { open, scope, scoped } = myScope(homes, actorId);
    const all = scope.flatMap((h) => decisions(h, now));
    return { open, scope, scoped, work: splitWork(all, actorId), alerts: scope.flatMap(governanceAlerts), all };
  }, [homes, actorId, now]);
  const day = useMemo(
    () => (homes ? buildMyDay({ homes, messages, tasks, events, viewerId: actorId, now, interviews }) : null),
    [homes, messages, tasks, events, actorId, now, interviews],
  );

  if (error) {
    return (
      <div className={page.root}>
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      </div>
    );
  }
  if (!view || !day) {
    return (
      <div className={page.root}>
        <Spinner label="Loading your work" />
      </div>
    );
  }

  const { work, alerts, scope, open } = view;
  const unscreened = day.inbox.unscreened.reduce((n, u) => n + u.count, 0);
  const inboxCount = day.inbox.messages.length + unscreened;
  const waitingCount = work.waiting.reduce((n, g) => n + g.decisions.length, 0);
  // Interviews planned in TA OS today that the Outlook calendar does not already show for that candidate.
  const unplanned = day.planned.filter((v) => !day.interviews.some((e) => e.interview?.applicationId === v.applicationId));
  // My tasks: each item once. Overdue first, then new applicants, then today, then the next few; the rest are on Tasks.
  const LIST_LIMIT = 8;
  const pending = [...day.overdue, ...day.today, ...day.later];
  const openCount = pending.length;
  const shown = pending.slice(0, LIST_LIMIT);
  const overdueShown = shown.filter((i) => i.when === 'overdue');
  const restShown = shown.filter((i) => i.when !== 'overdue');
  const hidden = pending.length - shown.length;
  const listRow = (item: WorkItem, primary: boolean) => {
    const messageId = item.kind === 'inbox' ? item.id.slice('inbox:'.length) : null;
    return (
      <WorkRow
        key={item.id}
        item={item}
        primary={primary}
        onOpen={onOpenWork}
        extra={
          messageId && (
            // Not an application (a notice, a newsletter): set it aside without opening the Inbox.
            <Button size="small" appearance="subtle" onClick={() => void dismiss(messageId)}>
              Dismiss
            </Button>
          )
        }
      />
    );
  };
  const byStage = STAGES.filter((s) => s !== 'Closed').map((stage) => ({ stage, count: scope.filter((h) => stageOf(h.requisition.status) === stage).length }));
  const shownStages = byStage.filter((s) => s.count > 0);
  const emptyStages = byStage.filter((s) => s.count === 0).map((s) => s.stage);
  const queues = queueCounts(scope.flatMap((h) => h.applications)).filter((q) => q.count > 0);
  const name = (h: HomeData, id: string | null) => (id ? (id === actorId ? 'you' : (h.users[id] ?? 'Unknown user')) : 'not set');

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.header}>
          <div className={styles.headText}>
            <h1 className={styles.h1}>My day</h1>
            <Body1 className={styles.muted}>
              {formatToday(now)} · {plural(openCount, 'task')}
              {day.overdue.length > 0 ? `, ${day.overdue.length} overdue` : ''}
              {alerts.length > 0 ? ` · ${plural(alerts.length, 'governance alert')}` : ''}
            </Body1>
          </div>
          <div className={styles.headActions}>
            <Button appearance="secondary" onClick={onShowAll}>
              All {open.length} open requisitions
            </Button>
            <Button appearance="primary" icon={<Add20Regular />} onClick={onNew}>
              New requisition
            </Button>
          </div>
        </div>
        <div className={styles.tiles} role="list" aria-label="Today at a glance">
          {(
            [
              ['My tasks', openCount, 'open', `${day.overdue.length} overdue · ${day.today.length} due today`, day.overdue.length > 0],
              [
                "Today's interviews",
                day.interviews.length + unplanned.length,
                'calendar',
                calendarError ? 'calendar unavailable' : `${plural(day.scorecardsToday.length, 'scorecard')} due today`,
                false,
              ],
              ['Applications to review', inboxCount, 'inbox', `${plural(day.inbox.messages.length, 'email')} · ${plural(unscreened, 'new applicant')}`, false],
              ['Pending with hiring team', waitingCount, 'pending', `on ${plural(work.waiting.length, 'requisition')}`, false],
            ] as const
          ).map(([label, count, to, sub, hot]) => (
            <button
              key={label}
              type="button"
              role="listitem"
              className={styles.tile}
              onClick={() => (to === 'open' || to === 'pending' ? onGo('tasks', to) : onGo(to))}
            >
              <Caption1 className={styles.muted}>{label}</Caption1>
              <span className={mergeClasses(styles.tileNum, hot && styles.tileHot)}>{count}</span>
              <Caption1 className={styles.muted}>{sub}</Caption1>
            </button>
          ))}
        </div>
        {!view.scoped && (
          <StatusBanner tone="info" lead="You are not the recruiter or hiring manager on any open requisition.">
            Showing every open requisition. Your scorecards are on Tasks.
          </StatusBanner>
        )}
        <div className={styles.cols}>
          <div className={styles.main}>
            <SectionCard title="Today's interviews" aside={<Caption1 className={styles.muted}>From TA OS and your Outlook calendar</Caption1>}>
              {unplanned.length > 0 && (
                <ul className={styles.agenda} aria-label="Interviews planned in TA OS">
                  {unplanned.map((v) => (
                    <li key={v.id} className={styles.agendaRow}>
                      <Text weight="semibold">{new Date(v.scheduledAt!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                      <div className={styles.cell}>
                        <Text>
                          {v.candidateCode} · {v.level}
                        </Text>
                        <Caption1 className={styles.muted}>
                          {v.requisitionCode} {v.roleTitle}
                        </Caption1>
                      </div>
                      <span className={styles.chips}>
                        <Button
                          size="small"
                          appearance={new Date(v.scheduledAt!) <= now ? 'primary' : 'secondary'}
                          onClick={() => onOpenWork({ kind: 'candidate', reqId: v.requisitionId, applicationId: v.applicationId })}
                        >
                          {new Date(v.scheduledAt!) <= now ? 'Give feedback' : 'Candidate'}
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {calendarError ? (
                <Body1 className={styles.muted}>Your Outlook calendar could not be read ({calendarError}).</Body1>
              ) : day.interviews.length === 0 && unplanned.length > 0 ? null : day.interviews.length === 0 ? (
                <Body1 className={styles.muted}>
                  No interviews in your calendar today. TA OS spots one by the code in the invitation, for example “{suggestedSubject('REQ-1000', 'C-0001')}”.
                </Body1>
              ) : (
                <ul className={styles.agenda} aria-label="Today's interviews">
                  {day.interviews.map((e) => {
                    const link = e.interview!;
                    const card = homes!
                      .find((h) => h.requisition.id === link.reqId)
                      ?.cards.find((c) => c.applicationId === link.applicationId && c.interviewerId === actorId && !c.submitted);
                    return (
                      <li key={e.id} className={styles.agendaRow}>
                        <Text weight="semibold">{timeRange(e)}</Text>
                        <div className={styles.cell}>
                          <Text>{e.subject}</Text>
                          <Caption1 className={styles.muted}>{[link.reqLabel, link.candidateCode].filter(Boolean).join(' · ')}</Caption1>
                        </div>
                        <span className={styles.chips}>
                          {e.joinUrl && (
                            <Button as="a" href={e.joinUrl} target="_blank" rel="noreferrer" size="small" appearance="secondary" icon={<Open16Regular />}>
                              Join
                            </Button>
                          )}
                          {card && link.reqId ? (
                            <Button
                              size="small"
                              appearance="primary"
                              onClick={() => onOpenWork({ kind: 'scorecard', reqId: link.reqId!, scorecardId: card.id })}
                            >
                              Scorecard
                            </Button>
                          ) : (
                            link.reqId &&
                            link.applicationId && (
                              <Button
                                size="small"
                                appearance="secondary"
                                onClick={() => onOpenWork({ kind: 'candidate', reqId: link.reqId!, applicationId: link.applicationId! })}
                              >
                                Candidate
                              </Button>
                            )
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title="My tasks"
              aside={
                <Button appearance="transparent" size="small" onClick={() => onGo('tasks', 'open')}>
                  View all {openCount}
                </Button>
              }
            >
              {dismissError && (
                <MessageBar intent="error">
                  <MessageBarBody>Could not dismiss the email: {dismissError}</MessageBarBody>
                </MessageBar>
              )}
              {shown.length === 0 && day.inbox.unscreened.length === 0 ? (
                <Body1 className={styles.muted}>No tasks. Decisions, scorecards, application emails and your personal tasks show here.</Body1>
              ) : (
                <ul className={styles.list} aria-label="My tasks">
                  {overdueShown.map((i, n) => listRow(i, n === 0))}
                  {day.inbox.unscreened.map((u) => (
                    <DecisionRow
                      key={`screen:${u.reqId}`}
                      sla={{ kind: 'dueSoon', text: 'To screen' }}
                      title={`${plural(u.count, 'new applicant')} to screen`}
                      sub={`Screening · ${u.reqLabel}`}
                      actions={
                        <Button size="small" appearance="secondary" onClick={() => onOpen(u.reqId, { kind: 'queues' })}>
                          Open screening
                        </Button>
                      }
                    />
                  ))}
                  {restShown.map((i, n) => listRow(i, overdueShown.length === 0 && n === 0))}
                </ul>
              )}
              {hidden > 0 && (
                <Button appearance="transparent" onClick={() => onGo('tasks', 'open')}>
                  {plural(hidden, 'more task')} in Tasks
                </Button>
              )}
            </SectionCard>

            <SectionCard
              title="Pending with hiring team"
              aside={
                <Button appearance="transparent" size="small" onClick={() => onGo('tasks', 'pending')}>
                  View all {waitingCount}
                </Button>
              }
            >
              {work.waiting.length === 0 ? (
                <Body1 className={styles.muted}>Nothing pending with the hiring team.</Body1>
              ) : (
                <ul className={styles.list} aria-label="Pending with hiring team">
                  {work.waiting.map((g) => (
                    <PendingRow key={g.reqId} group={g} actorId={actorId} onOpen={onOpen} />
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title={view.scoped ? 'My open requisitions' : 'Open requisitions'}
              aside={<Caption1 className={styles.muted}>{plural(scope.length, 'open requisition')}</Caption1>}
            >
              <div className={styles.scroll}>
                <table className={styles.table} aria-label="Your requisitions">
                  <thead>
                    <tr>
                      {['Requisition', 'Stage', 'Candidates', 'Next decision', 'Hiring manager', 'Opened'].map((h) => (
                        <th key={h} className={styles.th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scope.map((h) => {
                      const r = h.requisition;
                      const next = view.all.find((d) => d.reqId === r.id);
                      const age = daysSince(r.openedAt, now);
                      return (
                        <tr key={r.id}>
                          <td className={styles.td}>
                            <div className={styles.cell}>
                              <button type="button" className={styles.rowButton} onClick={() => onOpen(r.id)}>
                                {r.code} {r.name}
                              </button>
                              <Caption1 className={styles.muted}>{[r.level, r.location].filter(Boolean).join(' · ')}</Caption1>
                            </div>
                          </td>
                          <td className={styles.td}>
                            <Chip kind="stage" size="small">
                              {stageOf(r.status)}
                            </Chip>
                          </td>
                          <td className={styles.td}>
                            <div className={styles.chips}>
                              {queueCounts(h.applications)
                                .filter((q) => q.count > 0)
                                .map((q) => (
                                  <QueueChip key={q.queue} queue={q.queue} count={q.count} size="small" />
                                ))}
                              {h.applications.length === 0 && <Caption1 className={styles.muted}>None yet</Caption1>}
                            </div>
                          </td>
                          <td className={styles.td}>
                            {next ? (
                              <div className={styles.cell}>
                                <Text>{next.title}</Text>
                                <span className={styles.chips}>
                                  <Caption1 className={styles.muted}>{next.assigneeId === actorId ? 'you' : next.assignee}</Caption1>
                                  {next.blocker ? (
                                    <Chip kind="neutral" size="small">
                                      Blocked
                                    </Chip>
                                  ) : (
                                    <Chip kind={next.sla.kind} size="small">
                                      {next.sla.text}
                                    </Chip>
                                  )}
                                </span>
                              </div>
                            ) : (
                              <Caption1 className={styles.muted}>Nothing waiting</Caption1>
                            )}
                          </td>
                          <td className={styles.td}>{name(h, r.hiringManagerId)}</td>
                          <td className={styles.td}>
                            <div className={styles.cell}>
                              <Text>{formatDay(r.openedAt) || '—'}</Text>
                              {age !== null && <Caption1 className={styles.muted}>{plural(age, 'day')}</Caption1>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <aside className={styles.aside} aria-label="Overview">
            {alerts.length > 0 && (
              <SectionCard title="Governance alerts" aside={<Caption1 className={styles.muted}>{plural(alerts.length, 'alert')}</Caption1>}>
                <div>
                  {alerts.map((a, i) => (
                    <div key={i} className={styles.alert}>
                      <Text>
                        <Text weight="semibold">{a.lead}</Text> {a.text}
                      </Text>
                      <span>
                        <Button size="small" appearance="transparent" onClick={() => onOpen(a.reqId, a.target)}>
                          {a.fix}
                        </Button>
                      </span>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}

            <SectionCard title="Pipeline" aside={<Caption1 className={styles.muted}>{plural(scope.length, 'requisition')} by stage</Caption1>}>
              {alerts.length === 0 && <Caption1 className={styles.muted}>No governance alerts: versions, queues and scorecards agree.</Caption1>}
              {shownStages.length === 0 ? (
                <Body1 className={styles.muted}>No open requisitions.</Body1>
              ) : (
                <>
                  <div className={styles.bar} role="img" aria-label={shownStages.map((s) => `${s.stage} ${s.count}`).join(', ')}>
                    {shownStages.map((s) => (
                      <span key={s.stage} style={{ flex: s.count, backgroundColor: STAGE_SHADE[s.stage] }} />
                    ))}
                  </div>
                  <ul className={styles.legend}>
                    {shownStages.map((s) => (
                      <li key={s.stage} className={styles.legendRow}>
                        <span className={styles.swatch} style={{ backgroundColor: STAGE_SHADE[s.stage] }} aria-hidden />
                        <Text>{s.stage}</Text>
                        <span className={styles.count}>{s.count}</span>
                      </li>
                    ))}
                  </ul>
                  {emptyStages.length > 0 && <Caption1 className={styles.muted}>{emptyStages.join(', ')}: 0</Caption1>}
                </>
              )}
              <Text weight="semibold" className={styles.subhead}>
                Candidates · {scope.reduce((n, h) => n + h.applications.length, 0)}
              </Text>
              {queues.length === 0 ? (
                <Body1 className={styles.muted}>No candidates yet.</Body1>
              ) : (
                <ul className={styles.legend} aria-label="Candidates by queue">
                  {queues.map((q) => (
                    <li key={q.queue} className={styles.legendRow}>
                      <QueueChip queue={q.queue} size="small" />
                      <span className={styles.count}>{q.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </aside>
        </div>
      </div>
    </div>
  );
}
