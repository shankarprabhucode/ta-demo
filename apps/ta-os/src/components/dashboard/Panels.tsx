import {
  Avatar,
  Body1,
  Caption1,
  Subtitle2,
  Tab,
  TabList,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { Dashboard } from '../../domain/dashboard';
import type { Queue } from '../../data/types';
import { barWidth, days, useCardStyles } from './styles';

const useStyles = makeStyles({
  stages: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  stage: { display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr) 28px', alignItems: 'center', gap: tokens.spacingHorizontalM },
  zero: { color: tokens.colorNeutralForeground4 },
  count: { textAlign: 'right' },
  split: { borderTop: `1px solid ${tokens.colorNeutralStroke3}`, marginTop: tokens.spacingVerticalL, paddingTop: tokens.spacingVerticalM, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  stack: { display: 'flex', height: '12px', gap: '2px', borderRadius: '6px', overflow: 'hidden' },
  legend: { display: 'flex', flexWrap: 'wrap', columnGap: tokens.spacingHorizontalL, rowGap: tokens.spacingVerticalXS },
  key: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  swatch: { width: '8px', height: '8px', borderRadius: '2px' },
  person: {
    display: 'grid',
    gridTemplateColumns: '28px minmax(0, 1fr) 28px',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
    padding: `${tokens.spacingVerticalS} 0`,
    border: 'none',
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    background: 'none',
    font: 'inherit',
    textAlign: 'left',
    color: tokens.colorNeutralForeground1,
    cursor: 'pointer',
    ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}` },
  },
  picked: { backgroundColor: tokens.colorBrandBackground2 },
  personText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  fill: { flexGrow: 1 },
  trends: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXL },
  trend: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  dayRow: { display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr) 76px', alignItems: 'center', gap: tokens.spacingHorizontalM },
});

/** Requisitions by stage, and candidates by queue on open requisitions. Counts only. */
export function PipelinePanel({ byStage, pipeline }: Pick<Dashboard, 'byStage' | 'pipeline'>) {
  const card = useCardStyles();
  const styles = useStyles();
  const stages = byStage.filter((s) => s.stage !== 'Closed');
  const closed = byStage.find((s) => s.stage === 'Closed')?.count ?? 0;
  const max = Math.max(...stages.map((s) => s.count));
  const queues = pipeline.filter((p) => p.count > 0);
  return (
    <section aria-label="Pipeline" className={card.card}>
      <div className={card.head}>
        <div className={card.titles}>
          <Subtitle2>Pipeline</Subtitle2>
          <Caption1 className={card.muted}>Requisitions by stage{closed > 0 ? `; ${closed} closed not shown` : ''}</Caption1>
        </div>
      </div>
      <div className={card.body}>
        <ol className={styles.stages} aria-label="Requisitions by stage">
          {stages.map((s) => (
            <li key={s.stage} className={mergeClasses(styles.stage, s.count === 0 && styles.zero)}>
              <Caption1>{s.stage}</Caption1>
              <span className={card.track}>
                <span className={card.fill} style={{ width: barWidth(s.count, max) }} />
              </span>
              <Text size={200} weight={s.count ? 'semibold' : 'regular'} className={styles.count}>
                {s.count}
              </Text>
            </li>
          ))}
        </ol>
        <div className={styles.split} role="group" aria-label="Candidates by queue">
          <Caption1 className={card.muted}>Candidates by queue, on open requisitions</Caption1>
          {queues.length === 0 ? (
            <Caption1>No candidates yet.</Caption1>
          ) : (
            <>
              <div className={styles.stack} aria-hidden>
                {queues.map((q) => (
                  <span key={q.queue} style={{ flexGrow: q.count, backgroundColor: queueColor(q.queue) }} />
                ))}
              </div>
              <div className={styles.legend}>
                {queues.map((q) => (
                  <Caption1 key={q.queue} className={styles.key}>
                    <span className={styles.swatch} style={{ backgroundColor: queueColor(q.queue) }} />
                    {q.queue} {q.count}
                  </Caption1>
                ))}
              </div>
              <Caption1 className={card.muted}>Empty queues are left out.</Caption1>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Screening queues stay grey, Interview is the brand colour and Hold amber, so the eye goes to where people are. */
function queueColor(queue: Queue): string {
  if (queue === 'Interview') return tokens.colorBrandBackground;
  if (queue === 'Hold') return tokens.colorPaletteMarigoldBackground3;
  if (queue === 'Unscreened') return tokens.colorNeutralStroke1;
  return tokens.colorNeutralForeground4;
}

type People = 'recruiters' | 'managers';

/** Open work per person: candidates waiting for review per recruiter, decisions waiting per hiring manager. Selecting a person filters the page. */
export function WorkloadPanel({
  workload,
  selected,
  onPick,
}: {
  workload: Dashboard['workload'];
  selected: { recruiterId: string | null; hiringManagerId: string | null };
  onPick: (kind: People, id: string) => void;
}) {
  const card = useCardStyles();
  const styles = useStyles();
  const [people, setPeople] = useState<People>('recruiters');
  const rows =
    people === 'recruiters'
      ? workload.recruiters.map((r) => ({ id: r.id, name: r.name, value: r.candidatesWaiting, note: r.openRequisitions === 1 ? '1 open requisition' : `${r.openRequisitions} open requisitions` }))
      : workload.hiringManagers.map((m) => ({ id: m.id, name: m.name, value: m.decisionsWaiting, note: m.decisionsWaiting === 1 ? '1 decision waiting' : `${m.decisionsWaiting} decisions waiting` }));
  const max = Math.max(0, ...rows.map((r) => r.value));
  const picked = people === 'recruiters' ? selected.recruiterId : selected.hiringManagerId;
  return (
    <section aria-label="Workload" className={card.card}>
      <div className={card.head}>
        <div className={card.titles}>
          <Subtitle2>Workload</Subtitle2>
          <Caption1 className={card.muted}>
            {people === 'recruiters' ? 'Candidates waiting for review' : 'Decisions waiting'}, on open requisitions. Select a person to filter.
          </Caption1>
        </div>
        <TabList size="small" selectedValue={people} onTabSelect={(_, d) => setPeople(d.value as People)} aria-label="People">
          <Tab value="recruiters">Recruiters</Tab>
          <Tab value="managers">Hiring managers</Tab>
        </TabList>
      </div>
      <div className={card.body}>
        {rows.length === 0 ? (
          <Body1 className={card.muted}>No {people === 'recruiters' ? 'recruiter' : 'hiring manager'} is set on the open requisitions.</Body1>
        ) : (
          rows.map((r) => (
            <button
              key={r.id}
              type="button"
              className={mergeClasses(styles.person, picked === r.id && styles.picked)}
              aria-pressed={picked === r.id}
              onClick={() => onPick(people, r.id)}
            >
              <Avatar name={r.name} size={28} color={people === 'recruiters' ? 'lavender' : 'teal'} />
              <span className={styles.personText}>
                <Caption1>
                  {r.name} <span className={card.muted}>· {r.note}</span>
                </Caption1>
                <span className={card.track}>
                  <span className={card.fill} style={{ width: barWidth(r.value, max) }} />
                </span>
              </span>
              <Text weight="semibold" className={styles.count}>
                {r.value}
              </Text>
            </button>
          ))
        )}
      </div>
    </section>
  );
}

/** Requisitions opened per week and average days in the current stage. */
export function TrendsPanel({ openedPerWeek, openedWithoutDate, stageDays }: Pick<Dashboard, 'openedPerWeek' | 'openedWithoutDate' | 'stageDays'>) {
  const card = useCardStyles();
  const styles = useStyles();
  const maxWeek = Math.max(0, ...openedPerWeek.map((w) => w.count));
  const maxDays = Math.max(0, ...stageDays.map((s) => s.avgDays));
  return (
    <section aria-label="Trends" className={mergeClasses(card.card, styles.fill)}>
      <div className={card.head}>
        <div className={card.titles}>
          <Subtitle2>Trends</Subtitle2>
        </div>
      </div>
      <div className={mergeClasses(card.body, styles.trends)}>
        <div className={styles.trend} role="group" aria-label="Requisitions opened per week">
          <Caption1>Requisitions opened per week</Caption1>
          {openedPerWeek.length === 0 ? (
            <Body1 className={card.muted}>None opened in the last 8 weeks.</Body1>
          ) : (
            openedPerWeek.map((w) => (
              <div key={w.weekOf} className={styles.dayRow}>
                <Caption1>Week of {weekLabel(w.weekOf)}</Caption1>
                <span className={card.track}>
                  <span className={card.fill} style={{ width: barWidth(w.count, maxWeek) }} />
                </span>
                <Caption1 className={styles.count}>{w.count}</Caption1>
              </div>
            ))
          )}
          {openedWithoutDate > 0 && (
            <Caption1 className={card.muted}>
              {openedWithoutDate === 1 ? '1 requisition has' : `${openedWithoutDate} requisitions have`} no opened date and is not shown.
            </Caption1>
          )}
        </div>
        <div className={styles.trend} role="group" aria-label="Average days in current stage">
          <Caption1>Average days in current stage, open requisitions</Caption1>
          {stageDays.length === 0 ? (
            <Body1 className={card.muted}>No stage changes recorded yet.</Body1>
          ) : (
            stageDays.map((s) => (
              <div key={s.stage} className={styles.dayRow}>
                <Caption1>
                  {s.stage} <span className={card.muted}>({s.requisitions})</span>
                </Caption1>
                <span className={card.track}>
                  <span className={card.fill} style={{ width: barWidth(s.avgDays, maxDays) }} />
                </span>
                <Caption1 className={styles.count}>{s.avgDays === 0 ? 'Under 1 day' : days(s.avgDays)}</Caption1>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

function weekLabel(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
