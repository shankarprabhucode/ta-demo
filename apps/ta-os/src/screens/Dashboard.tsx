import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, tokens } from '@fluentui/react-components';
import { Add20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { DecisionRow, StatusBanner } from '../components/ui/Parts';
import type { HomeData, TaOsData } from '../data/types';
import { daysSince, formatDay, formatToday, plural } from '../domain/format';
import { governanceAlerts } from '../domain/governance';
import { queueCounts, type PendingTarget } from '../domain/home';
import { STAGES, stageOf } from '../domain/stages';
import { decisions, splitWork, type Decision } from '../domain/work';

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
  Draft: '#B8CDE9',
  Criteria: '#82A7D6',
  Screening: '#4A82C2',
  Interviewing: '#0F5FAE',
  Decision: '#0B4A87',
};

export function Dashboard({
  data,
  reloadKey,
  actorId,
  onOpen,
  onShowAll,
  onNew,
}: {
  data: TaOsData;
  reloadKey: number;
  actorId: string | null;
  onOpen: (id: string, target?: PendingTarget) => void;
  onShowAll: () => void;
  onNew: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const now = useMemo(() => new Date(), []);
  const view = useMemo(() => {
    if (!homes) return null;
    const open = homes.filter((h) => h.requisition.status !== 'Closed');
    const mine = open.filter((h) => actorId && (h.requisition.recruiterId === actorId || h.requisition.hiringManagerId === actorId));
    // The page is always the viewer's; someone on no requisition sees every open one, and is told so.
    const scope = mine.length > 0 ? mine : open;
    const all = scope.flatMap((h) => decisions(h, now));
    return { open, scope, scoped: mine.length > 0, work: splitWork(all, actorId), alerts: scope.flatMap(governanceAlerts), all };
  }, [homes, actorId, now]);

  if (error) {
    return (
      <div className={page.root}>
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      </div>
    );
  }
  if (!view) {
    return (
      <div className={page.root}>
        <Spinner label="Loading your work" />
      </div>
    );
  }

  const { work, alerts, scope, open } = view;
  const waitingCount = work.waiting.reduce((n, g) => n + g.decisions.length, 0);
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
            <h1 className={styles.h1}>Your work</h1>
            <Body1 className={styles.muted}>
              {formatToday(now)} · {plural(work.actNow.length, 'decision is', 'decisions are')} yours · {waitingCount} {waitingCount === 1 ? 'is' : 'are'} waiting on
              other people · {plural(alerts.length, 'governance alert')}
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
        {!view.scoped && (
          <StatusBanner tone="info" lead="You are not the recruiter or hiring manager on any open requisition.">
            Showing every open requisition. Your scorecards are under Interviews.
          </StatusBanner>
        )}
        <div className={styles.cols}>
          <div className={styles.main}>
            <SectionCard
              title="Act now"
              aside={<Caption1 className={styles.muted}>{plural(work.actNow.length, 'decision')} only you can make</Caption1>}
            >
              {work.actNow.length === 0 ? (
                <Body1 className={styles.muted}>Nothing waits on you right now.</Body1>
              ) : (
                <ul className={styles.list} aria-label="Act now">
                  {work.actNow.map((d, i) => (
                    <DecisionRow
                      key={`${d.reqId}-${d.title}`}
                      sla={d.sla}
                      title={d.title}
                      sub={`${d.reqLabel} · ${d.scope}`}
                      actions={
                        <Button appearance={i === 0 ? 'primary' : 'secondary'} onClick={() => onOpen(d.reqId, d.target)}>
                          {d.verb}
                        </Button>
                      }
                    />
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title="Waiting on others"
              aside={<Caption1 className={styles.muted}>{plural(waitingCount, 'decision')} · grouped by requisition</Caption1>}
            >
              {work.waiting.length === 0 ? (
                <Body1 className={styles.muted}>Nothing is waiting on anyone else.</Body1>
              ) : (
                <ul className={styles.list} aria-label="Waiting on others">
                  {work.waiting.map((g) => (
                    <DecisionRow
                      key={g.reqId}
                      sla={g.sla}
                      title={
                        <span className={styles.titleLine}>
                          {g.reqLabel} <Chip kind="stage" size="small">{g.stage}</Chip>
                        </span>
                      }
                      sub={g.decisions.map((d) => d.title).join(' · ')}
                      blocker={waitingLine(g.decisions, actorId)}
                      actions={
                        <Button appearance="transparent" onClick={() => onOpen(g.reqId, g.decisions[0]!.target)}>
                          Open
                        </Button>
                      }
                    />
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title={view.scoped ? 'Requisitions you recruit for' : 'Open requisitions'} aside={<Caption1 className={styles.muted}>{plural(scope.length, 'open requisition')}</Caption1>}>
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
                                  {next.blocker ? <Chip kind="neutral" size="small">Blocked</Chip> : <Chip kind={next.sla.kind} size="small">{next.sla.text}</Chip>}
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
            <SectionCard title="Governance alerts" aside={<Caption1 className={styles.muted}>{alerts.length === 0 ? 'None' : plural(alerts.length, 'alert')}</Caption1>}>
              {alerts.length === 0 ? (
                <Body1 className={styles.muted}>No mismatches found between versions, queues and scorecards.</Body1>
              ) : (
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
              )}
            </SectionCard>

            <SectionCard title="Pipeline" aside={<Caption1 className={styles.muted}>{plural(scope.length, 'requisition')} by stage</Caption1>}>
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
            </SectionCard>

            <SectionCard title="Candidates on open requisitions" aside={<Caption1 className={styles.muted}>{scope.reduce((n, h) => n + h.applications.length, 0)} in total</Caption1>}>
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

/** "Blocked: 5 scorecards still pending from …", or who the group waits on. */
function waitingLine(ds: Decision[], actorId: string | null): string {
  const blocked = ds.find((d) => d.blocker);
  if (blocked) return `Blocked: ${blocked.blocker}`;
  const who = [...new Set(ds.map((d) => (d.assigneeId === actorId ? 'you' : `${d.assignee} (${d.role.toLowerCase()})`)))];
  return `With ${who.join(', ')}`;
}
