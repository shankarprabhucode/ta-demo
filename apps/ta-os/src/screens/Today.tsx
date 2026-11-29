import { MessageBar, MessageBarBody, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Card, CardRow } from '../components/ui/Card';
import { Chip, type ChipKind } from '../components/ui/Chip';
import { PageHead } from '../components/ui/PageHead';
import type { HomeData, InboxMessage, MyInterviewRow, TaOsData } from '../data/types';
import type { CandidateView } from '../components/candidates/CandidatePage';
import { formatToday, formatWhen, plural } from '../domain/format';
import type { PendingTarget } from '../domain/home';
import { progressOf } from '../domain/progress';
import { SCORECARD_SLA_DAYS, buildToday } from '../domain/today';
import { daysSince } from '../domain/format';
import { sla, type Decision, type Sla } from '../domain/work';
import { T } from '../tokens';

const useStyles = makeStyles({
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' },
  tile: { padding: '18px 20px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card },
  tileLabel: { fontSize: T.type.meta, color: T.color.muted },
  stat: { fontSize: T.type.stat, lineHeight: '34px', fontWeight: 700, margin: '2px 0' },
  tileSub: { fontSize: T.type.meta, color: T.color.muted },
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  main: { flex: '999 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap },
  side: { flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap },
  title: { fontWeight: 600 },
  meta: { fontSize: T.type.meta, color: T.color.muted, marginTop: '2px' },
  actions: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' },
  bar: { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: `10px ${T.space.cardPadding}`, borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.body.size },
  barCount: { fontWeight: 600 },
  body: { padding: `0 ${T.space.cardPadding} 18px`, fontSize: T.type.meta, color: T.color.muted, display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start' },
  empty: { color: T.color.muted },
});

const SLA_CHIP: Record<Sla['kind'], ChipKind> = { onTime: 'neutral', dueSoon: 'partly', overdue: 'notMet' };
const dueText = (s: Sla) => (s.kind === 'onTime' && s.text !== 'New' && s.text !== 'Today' ? `Waiting ${s.text}` : s.text);

/**
 * Today (design A), the page the app opens on: the decisions that wait on the signed-in person, the candidates to
 * screen, what waits on others, this week's interviews and the pipeline in four numbers. The AI drafted what is
 * listed; nothing moves until a person decides.
 */
export function Today({
  data,
  actorId,
  reloadKey,
  onOpenRequisition,
  onOpenCandidate,
  onOpenInterviews,
  onOpenInbox,
  onOpenConnections,
  onAddCandidate,
  onNewRequisition,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  /** Opens a requisition on the page a decision is made on; with no target, its Brief. */
  onOpenRequisition: (reqId: string, target?: PendingTarget) => void;
  onOpenCandidate: (reqId: string, applicationId: string, view?: CandidateView) => void;
  onOpenInterviews: () => void;
  onOpenInbox: () => void;
  onOpenConnections: () => void;
  onAddCandidate: () => void;
  onNewRequisition: () => void;
}) {
  const page = usePage();
  const styles = useStyles();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [mine, setMine] = useState<MyInterviewRow[]>([]);
  const [inbox, setInbox] = useState<InboxMessage[]>([]);
  // null: not asked yet; false: Outlook could not be read.
  const [calendar, setCalendar] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const [reads, setReads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    // Each of these is optional: the page still says what it can without it.
    data
      .listInboxMessages()
      .then((m) => !cancelled && setInbox(m))
      .catch(() => undefined);
    if (actorId)
      data
        .listMyInterviews(actorId)
        .then((v) => !cancelled && setMine(v))
        .catch(() => undefined);
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    data
      .listCalendarEvents(dayStart.toISOString(), new Date(dayStart.getTime() + 86_400_000).toISOString())
      .then(() => !cancelled && setCalendar(true))
      .catch(() => !cancelled && setCalendar(false));
    return () => {
      cancelled = true;
    };
  }, [data, actorId, reloadKey, now, reads]);

  // Requisitions the chain is at work on (ADR 0019), or where it stopped. While any is at work the page reads again.
  const working = useMemo(
    () =>
      (homes ?? [])
        .filter((h) => h.requisition.status !== 'Closed')
        .map((h) => ({ home: h, progress: progressOf(h, new Date()) }))
        .filter((w) => w.progress.overall === 'processing' || w.progress.overall === 'attention'),
    [homes],
  );
  const anyWorking = working.some((w) => w.progress.overall === 'processing');
  useEffect(() => {
    if (!anyWorking || reads >= 80) return;
    const timer = setTimeout(() => setReads((n) => n + 1), 15_000);
    return () => clearTimeout(timer);
  }, [anyWorking, reads, homes]);

  const today = useMemo(() => (homes ? buildToday({ homes, viewerId: actorId, myInterviews: mine, inbox, now }) : null), [homes, actorId, mine, inbox, now]);
  const overdue = (today?.decisions ?? []).filter((d) => d.sla.kind === 'overdue').length;
  const screening = (today?.toScreen ?? []).reduce((n, r) => n + r.count, 0);
  const owed = (today?.decisions.length ?? 0) + (today?.scorecards.length ?? 0);
  const openDecision = (d: Decision) => onOpenRequisition(d.reqId, d.type === 'RecordOutcome' ? { kind: 'ratings' } : d.target);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <PageHead title="Today" sub={`${formatToday(now)} · ${today ? today.summary : 'loading'}`}>
          <Button onClick={onAddCandidate}>Add candidate</Button>
          <Button appearance="primary" onClick={onNewRequisition}>
            New requisition
          </Button>
        </PageHead>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!today && !error && <Spinner label="Loading today" />}
        {today && (
          <>
            <div className={styles.tiles} role="group" aria-label="Summary">
              {(
                [
                  ['Your decisions', owed, owed === 0 ? 'nothing waiting' : overdue === owed ? 'all overdue' : overdue > 0 ? `${overdue} overdue` : 'none overdue'],
                  ['Candidates to screen', screening, screening === 0 ? 'none waiting' : `on ${plural(today.toScreen.length, 'requisition')}`],
                  ['Applications to assign', today.toAssign, 'in the inbox'],
                  ['Interviews today', today.interviewsToday.length, calendar === false ? 'scheduled in TA OS · calendar not connected' : 'scheduled in TA OS'],
                ] as const
              ).map(([label, n, sub]) => (
                <div key={label} className={styles.tile} role="group" aria-label={`${label}: ${n}, ${sub}`}>
                  <div className={styles.tileLabel}>{label}</div>
                  <div className={styles.stat}>{n}</div>
                  <div className={styles.tileSub}>{sub}</div>
                </div>
              ))}
            </div>
            <div className={styles.columns}>
              <div className={styles.main}>
                {working.length > 0 && (
                  <Card title="AI at work" aside="These run by themselves. You are asked when a draft is ready.">
                    {working.map(({ home: h, progress }) => (
                      <CardRow
                        key={h.requisition.id}
                        actions={
                          <div className={styles.actions}>
                            <Chip kind={progress.overall === 'processing' ? 'stage' : 'partly'}>{progress.overall === 'processing' ? 'Processing' : 'Needs a look'}</Chip>
                            <Button compact aria-label={`Open ${h.requisition.code}`} onClick={() => onOpenRequisition(h.requisition.id)}>
                              Open
                            </Button>
                          </div>
                        }
                      >
                        <div className={styles.title}>
                          {h.requisition.code} {h.requisition.name}
                        </div>
                        <div className={styles.meta}>{progress.headline}</div>
                      </CardRow>
                    ))}
                  </Card>
                )}
                <Card title="Needs your decision" aside="The AI drafted these. Nothing moves until you decide.">
                  {owed === 0 && (
                    <CardRow>
                      <span className={styles.empty}>Nothing is waiting on you{today.scoped ? '' : '. You are not the recruiter or hiring manager on any open requisition, so every open one is listed here'}.</span>
                    </CardRow>
                  )}
                  {today.scorecards.map((v) => {
                    const s = sla(daysSince(v.scheduledAt, now), SCORECARD_SLA_DAYS);
                    return (
                      <CardRow
                        key={v.id}
                        actions={
                          <div className={styles.actions}>
                            <Chip kind={SLA_CHIP[s.kind]}>{dueText(s)}</Chip>
                            <Button compact appearance="primary" aria-label={`Open your scorecard for ${v.candidateCode}`} onClick={() => onOpenCandidate(v.requisitionId, v.applicationId, 'form')}>
                              Open scorecard
                            </Button>
                          </div>
                        }
                      >
                        <div className={styles.title}>Submit your scorecard for {v.candidateCode}</div>
                        <div className={styles.meta}>
                          {v.requisitionCode} {v.roleTitle} · interviewed {formatWhen(v.scheduledAt)} · the outcome waits for it
                        </div>
                      </CardRow>
                    );
                  })}
                  {today.decisions.map((d) => (
                    <CardRow
                      key={`${d.reqId}:${d.type}:${d.title}`}
                      actions={
                        <div className={styles.actions}>
                          <Chip kind={SLA_CHIP[d.sla.kind]}>{dueText(d.sla)}</Chip>
                          <Button compact aria-label={`${d.verb}: ${d.title}, ${d.reqLabel}`} onClick={() => openDecision(d)}>
                            {d.verb}
                          </Button>
                        </div>
                      }
                    >
                      <div className={styles.title}>{d.title}</div>
                      <div className={styles.meta}>
                        {d.reqLabel} · {d.scope}
                      </div>
                    </CardRow>
                  ))}
                </Card>
                <Card title="Candidates to screen" aside="Watchlist and AI match have run. Your call comes next.">
                  {today.toScreen.length === 0 && (
                    <CardRow>
                      <span className={styles.empty}>No candidates are waiting for a recruiter screen.</span>
                    </CardRow>
                  )}
                  {today.toScreen.map((r) => (
                    <CardRow
                      key={r.reqId}
                      actions={
                        <div className={styles.actions}>
                          <Chip kind={SLA_CHIP[r.sla.kind]}>{dueText(r.sla)}</Chip>
                          <Button compact aria-label={`Open pipeline: ${r.reqLabel}`} onClick={() => onOpenRequisition(r.reqId, { kind: 'queues' })}>
                            Open pipeline
                          </Button>
                        </div>
                      }
                    >
                      <div className={styles.title}>
                        {plural(r.count, 'candidate')} · {r.reqLabel}
                      </div>
                    </CardRow>
                  ))}
                </Card>
                <Card title="Waiting on others">
                  {today.waiting.length === 0 && (
                    <CardRow>
                      <span className={styles.empty}>Nothing is waiting on anyone else.</span>
                    </CardRow>
                  )}
                  {today.waiting.map((g) => (
                    <CardRow
                      key={g.reqId}
                      actions={
                        <div className={styles.actions}>
                          <Chip kind={SLA_CHIP[g.sla.kind]}>{dueText(g.sla)}</Chip>
                          <Button compact aria-label={`Open ${g.reqLabel}`} onClick={() => onOpenRequisition(g.reqId)}>
                            Open
                          </Button>
                        </div>
                      }
                    >
                      <div className={styles.title}>{g.reqLabel}</div>
                      <div className={styles.meta}>{g.decisions.map((d) => (d.blocker ? `${d.title} is blocked: ${d.blocker}` : `${d.assignee} to ${d.title.replace(/^./, (c) => c.toLowerCase())}`)).join(' · ')}</div>
                    </CardRow>
                  ))}
                </Card>
              </div>
              <div className={styles.side}>
                <Card title="Interviews this week">
                  <div className={styles.body}>
                    {today.interviewsThisWeek.length === 0 ? (
                      <span>You have no interviews scheduled in TA OS this week.</span>
                    ) : (
                      today.interviewsThisWeek.map((v) => (
                        <span key={v.id}>
                          {formatWhen(v.scheduledAt)} · {v.candidateCode} · {v.roleTitle}
                        </span>
                      ))
                    )}
                    {calendar === false && <span>Your Outlook calendar could not be read, so your other meetings are not shown. Interviews scheduled in TA OS still are.</span>}
                    <div className={styles.actions}>
                      <Button compact onClick={onOpenInterviews}>
                        Open interviews
                      </Button>
                      {calendar === false && (
                        <Button compact onClick={onOpenConnections}>
                          Check the connection
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
                <Card title="Pipeline" aside={`${plural(today.candidates, 'candidate')} · ${plural(today.requisitions, 'requisition')}`}>
                  <dl style={{ margin: 0 }}>
                    {today.pipeline.map((p) => (
                      <div key={p.column} className={styles.bar}>
                        <dt>{p.column}</dt>
                        <dd className={styles.barCount} style={{ margin: 0 }}>
                          {p.count}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Card>
                {today.noResume > 0 && (
                  <Card title="Set aside for you">
                    <div className={styles.body}>
                      <span>
                        {plural(today.noResume, 'email')} in the watched folders had no resume (service notices, digests). {today.noResume === 1 ? 'It is' : 'They are'} not counted as tasks.
                      </span>
                      <Button compact onClick={onOpenInbox}>
                        Review in Inbox
                      </Button>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
