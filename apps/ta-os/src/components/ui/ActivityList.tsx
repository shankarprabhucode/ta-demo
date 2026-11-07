import { Body1, Caption1, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import type { LogRow } from '../../data/types';
import { ACTIVITY_FILTERS, activity, type ActivityFilter } from '../../domain/activity';
import { formatWhen } from '../../domain/format';
import { Chip } from './Chip';
import { C } from './colors';
import { Segmented } from './Parts';

const useStyles = makeStyles({
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '120px 96px minmax(0, 1fr)',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalM,
    padding: '10px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
  },
  error: { backgroundColor: C.notMet.fill },
  muted: { color: C.muted },
  note: { display: 'block', color: C.muted, whiteSpace: 'pre-wrap', marginTop: '2px' },
  flag: { marginLeft: tokens.spacingHorizontalS },
});

const CHIP = { human: ['human', 'Person'], automated: ['aiDraft', 'Automated'], error: ['notMet', 'Error'] } as const;

/** The case file's activity as sentences with who did it, newest first. `limit` shows the latest few with no filter. */
export function ActivityList({
  log,
  users,
  codes,
  limit,
  aside,
}: {
  log: LogRow[];
  users: Record<string, string>;
  codes: Record<string, string>;
  limit?: number;
  aside?: React.ReactNode;
}) {
  const styles = useStyles();
  const [filter, setFilter] = useState<ActivityFilter>('All');
  const lines = activity(log, filter, users, codes);
  const shown = limit ? lines.slice(0, limit) : lines;
  return (
    <>
      <div className={styles.head}>
        <Segmented label="Show" options={ACTIVITY_FILTERS} value={filter} onChange={setFilter} />
        {aside}
      </div>
      {shown.length === 0 && <Body1 className={styles.muted}>No entries.</Body1>}
      <ol className={styles.list} aria-label="Activity">
        {shown.map((l) => {
          const [kind, word] = CHIP[l.provenance];
          return (
            <li key={l.id} className={mergeClasses(styles.row, l.provenance === 'error' && styles.error)}>
              <Caption1 className={styles.muted}>{formatWhen(l.at)}</Caption1>
              <span>
                <Chip kind={kind} size="small">
                  {word}
                </Chip>
              </span>
              <div>
                <Text>{l.sentence}</Text>
                {l.missingReason && (
                  <span className={styles.flag}>
                    <Chip kind="partly" size="small">
                      No reason recorded
                    </Chip>
                  </span>
                )}
                {l.note && <Caption1 className={styles.note}>{l.note}</Caption1>}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
