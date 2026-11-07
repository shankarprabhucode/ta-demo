import {
  Body1,
  Caption1,
  Card,
  Link,
  MessageBar,
  MessageBarBody,
  Spinner,
  Subtitle2,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { DataVizPalette, HorizontalBarChartWithAxis, VerticalBarChart, getColorFromToken } from '@fluentui/react-charts';
import { useEffect, useMemo, useState } from 'react';
import type { HomeData, TaOsData } from '../data/types';
import { dashboard } from '../domain/dashboard';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: tokens.spacingHorizontalM },
  tile: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  number: { fontSize: tokens.fontSizeHero800, lineHeight: tokens.lineHeightHero800, fontWeight: tokens.fontWeightSemibold },
  charts: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: tokens.spacingHorizontalL },
  chart: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, minWidth: 0 },
  muted: { color: tokens.colorNeutralForeground3 },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalXL },
});

/** Room on the left for full axis labels such as "Move screened candidates". */
const MARGINS = { top: 20, bottom: 35, left: 190, right: 30 };

export function Dashboard({ data, reloadKey, onOpen }: { data: TaOsData; reloadKey: number; onOpen: (id: string) => void }) {
  const styles = useStyles();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<string | null>(null);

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

  const d = useMemo(() => (homes ? dashboard(homes, new Date()) : null), [homes]);

  if (error) {
    return (
      <div className={styles.root}>
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      </div>
    );
  }
  if (!d) return <Spinner className={styles.root} label="Loading dashboard" />;

  const selected = d.waiting.find((g) => g.kind === kind) ?? d.waiting[0] ?? null;
  const tile = (label: string, value: number, note?: string) => (
    <Card className={styles.tile} size="small" role="group" aria-label={label}>
      <Caption1 className={styles.muted}>{label}</Caption1>
      <Text className={styles.number}>{value}</Text>
      {note && <Caption1 className={styles.muted}>{note}</Caption1>}
    </Card>
  );

  return (
    <div className={styles.root}>
      <div className={styles.tiles}>
        {tile('Open requisitions', d.tiles.openRequisitions)}
        {tile('Candidates in screening', d.tiles.inScreening, 'Unscreened or waiting for a recruiter')}
        {tile('Candidates in interview', d.tiles.inInterview)}
        {tile('Decisions waiting on people', d.tiles.decisionsWaiting)}
        {tile('Scorecards pending', d.tiles.scorecardsPending)}
      </div>
      <div className={styles.charts}>
        <section className={styles.chart} aria-label="Requisitions by stage">
          <Subtitle2>Requisitions by stage</Subtitle2>
          <HorizontalBarChartWithAxis
            showYAxisLables
            margins={MARGINS}
            chartTitle="Requisitions by stage"
            data={topDown(d.byStage).map((s) => ({ x: s.count, y: s.stage, color: getColorFromToken(DataVizPalette.color1) }))}
            tickValues={wholeTicks(d.byStage.map((s) => s.count))}
            height={300}
            hideLegend
          />
        </section>
        <section className={styles.chart} aria-label="Candidates by queue">
          <Subtitle2>Candidates by queue</Subtitle2>
          <Caption1 className={styles.muted}>How many people wait in each queue, across open requisitions.</Caption1>
          <HorizontalBarChartWithAxis
            showYAxisLables
            margins={MARGINS}
            chartTitle="Candidates by queue"
            data={topDown(d.pipeline).map((p) => ({ x: p.count, y: p.queue, color: getColorFromToken(DataVizPalette.color2) }))}
            tickValues={wholeTicks(d.pipeline.map((p) => p.count))}
            height={280}
            hideLegend
          />
        </section>
        <section className={styles.chart} aria-label="Waiting on people">
          <Subtitle2>Waiting on people</Subtitle2>
          {d.waiting.length === 0 ? (
            <Body1 className={styles.muted}>Nothing is waiting on anyone.</Body1>
          ) : (
            <>
              <Caption1 className={styles.muted}>Requisitions with each kind of decision open. Select a bar to list them.</Caption1>
              <HorizontalBarChartWithAxis
                showYAxisLables
                margins={MARGINS}
                chartTitle="Waiting on people"
                data={topDown(d.waiting).map((g) => ({
                  x: g.requisitions.length,
                  y: g.kind,
                  color: g.kind === selected?.kind ? getColorFromToken(DataVizPalette.color3) : getColorFromToken(DataVizPalette.color4),
                  onClick: () => setKind(g.kind),
                }))}
                tickValues={wholeTicks(d.waiting.map((g) => g.requisitions.length))}
                height={60 + 40 * d.waiting.length}
                hideLegend
              />
              {selected && (
                <div aria-label={`${selected.kind} requisitions`} role="group">
                  <Text weight="semibold">{selected.kind}</Text>
                  <ul className={styles.list}>
                    {selected.requisitions.map((r) => (
                      <li key={r.id}>
                        <Link onClick={() => onOpen(r.id)}>{r.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
        <section className={styles.chart} aria-label="Requisitions opened per week">
          <Subtitle2>Requisitions opened per week</Subtitle2>
          <VerticalBarChart
            chartTitle="Requisitions opened per week"
            data={d.openedPerWeek.map((w) => ({ x: weekLabel(w.weekOf), y: w.count, legend: 'Opened', color: getColorFromToken(DataVizPalette.color5) }))}
            yAxisTickValues={wholeTicks(d.openedPerWeek.map((w) => w.count))}
            height={280}
            hideLegend
          />
          {d.openedWithoutDate > 0 && (
            <Caption1 className={styles.muted}>
              {d.openedWithoutDate === 1 ? '1 requisition has' : `${d.openedWithoutDate} requisitions have`} no opened date and is not shown.
            </Caption1>
          )}
        </section>
      </div>
    </div>
  );
}

/** Horizontal bar charts draw the first point at the bottom; list order should read top down. */
function topDown<T>(rows: T[]): T[] {
  return [...rows].reverse();
}

/** Axis ticks on whole numbers only: these are counts of people and requisitions. */
function wholeTicks(values: number[]): number[] {
  const max = Math.max(1, ...values);
  const step = Math.max(1, Math.ceil(max / 5));
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

function weekLabel(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
