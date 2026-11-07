import {
  Badge,
  Body1,
  Caption1,
  Link,
  Subtitle2,
  Tab,
  TabList,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import { STALLED_DAYS, type Dashboard, type WatchRow } from '../../domain/dashboard';
import type { OpenAt } from './AttentionQueue';
import { barWidth, days, useCardStyles } from './styles';

const useStyles = makeStyles({
  card: { flexGrow: 1 },
  scroll: { overflowX: 'auto' },
  table: { minWidth: '820px', tableLayout: 'auto' },
  name: { width: '30%' },
  nowrap: { whiteSpace: 'nowrap' },
  first: { paddingLeft: tokens.spacingHorizontalXL },
  waiting: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  bar: { width: '80px', flexShrink: 0 },
  stage: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: tokens.spacingVerticalXXS },
  empty: { padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalL}` },
});

type Which = 'busiest' | 'recent' | 'stalled';
const TITLE: Record<Which, string> = { busiest: 'Most candidates waiting', recent: 'Recently opened', stalled: 'Stalled' };
const EMPTY: Record<Which, string> = {
  busiest: 'No screened candidates are waiting for review.',
  recent: 'No requisitions opened yet.',
  stalled: `No open requisition has been in one stage for ${STALLED_DAYS} days or more.`,
};

/** Requisitions worth a look: the most candidates waiting, the most recently opened, and those stalled in one stage. */
export function WatchList({ lists, onOpen, onShowAll }: { lists: Pick<Dashboard, 'busiest' | 'recent' | 'stalled'>; onOpen: OpenAt; onShowAll: () => void }) {
  const card = useCardStyles();
  const styles = useStyles();
  const [which, setWhich] = useState<Which>('busiest');
  const rows = lists[which];
  const max = Math.max(0, ...rows.map((r) => r.waiting));

  return (
    <section aria-label="Requisitions to watch" className={mergeClasses(card.card, styles.card)}>
      <div className={card.head}>
        <div className={card.titles}>
          <Subtitle2>Requisitions to watch</Subtitle2>
        </div>
        <TabList size="small" selectedValue={which} onTabSelect={(_, d) => setWhich(d.value as Which)} aria-label="Which requisitions">
          <Tab value="busiest">{TITLE.busiest}</Tab>
          <Tab value="recent">{TITLE.recent}</Tab>
          <Tab value="stalled">
            {TITLE.stalled} {lists.stalled.length}
          </Tab>
        </TabList>
        <Link onClick={onShowAll}>All requisitions</Link>
      </div>
      {rows.length === 0 ? (
        <Body1 className={mergeClasses(card.muted, styles.empty)}>{EMPTY[which]}</Body1>
      ) : (
        <div className={styles.scroll}>
          <Table aria-label={TITLE[which]} size="small" className={styles.table}>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className={mergeClasses(styles.first, styles.name)}>Requisition</TableHeaderCell>
                <TableHeaderCell>Stage</TableHeaderCell>
                <TableHeaderCell>Waiting for review</TableHeaderCell>
                <TableHeaderCell>Next decision</TableHeaderCell>
                <TableHeaderCell>Recruiter</TableHeaderCell>
                <TableHeaderCell>Opened</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <WatchLine key={r.id} row={r} max={max} onOpen={onOpen} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateFormat.format(date);
}

function WatchLine({ row: r, max, onOpen }: { row: WatchRow; max: number; onOpen: OpenAt }) {
  const card = useCardStyles();
  const styles = useStyles();
  return (
    <TableRow>
      <TableCell className={styles.first}>
        <Link onClick={() => onOpen(r.id)}>
          {r.code} {r.name}
        </Link>
      </TableCell>
      <TableCell>
        <span className={styles.stage}>
          <Badge appearance="tint" color={r.status === 'Closed' || !r.status ? 'informative' : 'brand'}>
            {r.status ?? 'Not opened'}
          </Badge>
          {r.daysInStage !== null && r.status !== 'Closed' && <Caption1 className={card.muted}>{days(r.daysInStage)} in stage</Caption1>}
        </span>
      </TableCell>
      <TableCell>
        <span className={styles.waiting}>
          <span className={mergeClasses(card.track, styles.bar)}>
            <span className={card.fill} style={{ width: barWidth(r.waiting, max) }} />
          </span>
          {r.waiting}
        </span>
      </TableCell>
      <TableCell>
        {r.next ? (
          <Link className={styles.nowrap} onClick={() => onOpen(r.id, r.next!.target)}>
            {r.next.kind} · {days(r.next.days)}
          </Link>
        ) : (
          <Caption1 className={card.muted}>Nothing waiting</Caption1>
        )}
      </TableCell>
      <TableCell>{r.recruiter ?? <Caption1 className={card.muted}>Not set</Caption1>}</TableCell>
      <TableCell>
        <Caption1 className={styles.nowrap}>{r.openedAt ? formatDate(r.openedAt) : 'Not opened'}</Caption1>
      </TableCell>
    </TableRow>
  );
}
