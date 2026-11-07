import { Body1, Caption1, MessageBar, MessageBarBody, Spinner, Switch, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { AttentionQueue, type OpenAt } from '../components/dashboard/AttentionQueue';
import { FilterBar } from '../components/dashboard/FilterBar';
import { PipelinePanel, TrendsPanel, WorkloadPanel } from '../components/dashboard/Panels';
import { WatchList } from '../components/dashboard/WatchList';
import { days } from '../components/dashboard/styles';
import type { HomeData, TaOsData } from '../data/types';
import { ATTENTION_DAYS, NO_FILTER, applyFilter, dashboard, filterOptions, type DashboardFilter } from '../domain/dashboard';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', backgroundColor: tokens.colorNeutralBackground2, padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXXL} ${tokens.spacingVerticalXXXL}` },
  page: { maxWidth: '1240px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  head: { display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: tokens.spacingHorizontalL },
  scope: { flexGrow: 1, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: '280px' },
  late: { color: tokens.colorPaletteMarigoldForeground2 },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: tokens.spacingHorizontalM },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXXS,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}`,
    borderRadius: tokens.borderRadiusLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  tileLate: { backgroundColor: tokens.colorPaletteYellowBackground1, border: `1px solid ${tokens.colorPaletteYellowBorder1}` },
  number: { fontSize: tokens.fontSizeHero800, lineHeight: tokens.lineHeightHero800, fontWeight: tokens.fontWeightSemibold },
  muted: { color: tokens.colorNeutralForeground3 },
  row: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalL, alignItems: 'stretch' },
  main: { flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column' },
  side: { flex: '1 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
});

const FILTER_KEY = 'ta-os.dashboard.filter';

/** The last filter, remembered in this browser only; a convenience, so any failure falls back to no filter. */
function savedFilter(): DashboardFilter {
  try {
    const raw = localStorage.getItem(FILTER_KEY);
    return raw ? { ...NO_FILTER, ...(JSON.parse(raw) as Partial<DashboardFilter>) } : NO_FILTER;
  } catch {
    return NO_FILTER;
  }
}

export function Dashboard({
  data,
  reloadKey,
  actorId,
  onOpen,
  onShowAll,
}: {
  data: TaOsData;
  reloadKey: number;
  actorId: string | null;
  onOpen: OpenAt;
  onShowAll: () => void;
}) {
  const styles = useStyles();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<DashboardFilter>(savedFilter);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((rows) => !cancelled && setHomes(rows))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey]);

  const changeFilter = (f: DashboardFilter) => {
    setFilter(f);
    try {
      localStorage.setItem(FILTER_KEY, JSON.stringify(f));
    } catch {
      // Not remembered; the filter still applies.
    }
  };

  const options = useMemo(() => (homes ? filterOptions(homes) : null), [homes]);
  const shown = useMemo(() => (homes ? applyFilter(homes, filter, actorId, new Date()) : null), [homes, filter, actorId]);
  const d = useMemo(() => (shown ? dashboard(shown, new Date()) : null), [shown]);

  if (error) {
    return (
      <div className={styles.root}>
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      </div>
    );
  }
  if (!d || !options || !shown) return <Spinner className={styles.root} label="Loading dashboard" />;

  const overdue = d.attention.filter((a) => a.days !== null && a.days > ATTENTION_DAYS).length;
  const oldest = (n: number | null) => (n === null ? undefined : `Oldest ${days(n)}`);
  const tile = (label: string, value: number, note?: string, late = false) => (
    <div className={mergeClasses(styles.tile, late && styles.tileLate)} role="group" aria-label={label}>
      <Caption1 className={late ? styles.late : styles.muted}>{label}</Caption1>
      <Text className={mergeClasses(styles.number, late && styles.late)}>{value}</Text>
      {note && <Caption1 className={late ? styles.late : styles.muted}>{note}</Caption1>}
    </div>
  );
  const open = d.tiles.openRequisitions;
  const waiting = d.tiles.decisionsWaiting;

  return (
    <div className={styles.root}>
      <div className={styles.page}>
        <div className={styles.head}>
          <div className={styles.scope}>
            <Text size={500} weight="semibold">
              {open === 1 ? '1 open requisition' : `${open} open requisitions`}
            </Text>
            <Body1 className={styles.muted}>
              {waiting === 0 ? (
                'Nothing is waiting on anyone.'
              ) : (
                <>
                  <span className={overdue ? styles.late : undefined}>{waiting === 1 ? '1 decision' : `${waiting} decisions`} waiting on people</span>
                  {d.tiles.oldestDecisionDays !== null && `, the oldest for ${days(d.tiles.oldestDecisionDays)}`}
                </>
              )}
            </Body1>
          </div>
          <Switch label="My requisitions" disabled={!actorId} checked={filter.mine} onChange={(_, s) => changeFilter({ ...filter, mine: s.checked })} />
        </div>
        <FilterBar filter={filter} options={options} onChange={changeFilter} />
        {shown.length === 0 ? (
          <Body1 className={styles.muted}>No requisitions match these filters.</Body1>
        ) : (
          <>
            <div className={styles.tiles}>
              {tile('Candidates in screening', d.tiles.inScreening, oldest(d.tiles.oldestScreeningDays) ?? 'Unscreened or waiting for a recruiter')}
              {tile('Candidates in interview', d.tiles.inInterview)}
              {tile('Decisions waiting on people', waiting, [oldest(d.tiles.oldestDecisionDays), overdue ? `${overdue} over ${ATTENTION_DAYS} days` : null].filter(Boolean).join(' · ') || undefined, overdue > 0)}
              {tile('Scorecards pending', d.tiles.scorecardsPending, oldest(d.tiles.oldestScorecardDays))}
              {tile('Outcomes recorded', d.outcomes.Proceed + d.outcomes.Hold + d.outcomes.Close, `Proceed ${d.outcomes.Proceed} · Hold ${d.outcomes.Hold} · Close ${d.outcomes.Close}`)}
            </div>
            <div className={styles.row}>
              <div className={styles.main}>
                <AttentionQueue rows={d.attention} onOpen={onOpen} />
              </div>
              <div className={styles.side}>
                <PipelinePanel byStage={d.byStage} pipeline={d.pipeline} />
                <WorkloadPanel
                  workload={d.workload}
                  selected={filter}
                  onPick={(kind, id) =>
                    changeFilter(kind === 'recruiters' ? { ...filter, recruiterId: filter.recruiterId === id ? null : id } : { ...filter, hiringManagerId: filter.hiringManagerId === id ? null : id })
                  }
                />
              </div>
            </div>
            <div className={styles.row}>
              <div className={styles.main}>
                <WatchList lists={d} onOpen={onOpen} onShowAll={onShowAll} />
              </div>
              <div className={styles.side}>
                <TrendsPanel openedPerWeek={d.openedPerWeek} openedWithoutDate={d.openedWithoutDate} stageDays={d.stageDays} />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
