import { Body1, Caption1, Subtitle2, ToggleButton, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import { LOG_KINDS, type LogKind, type LogRow } from '../../data/types';
import { describe, timeline } from '../../domain/home';
import { formatTime } from './format';

const useStyles = makeStyles({
  filters: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', margin: `${tokens.spacingVerticalS} 0` },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '160px 1fr',
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} 0`,
    borderBottom: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  error: { backgroundColor: tokens.colorPaletteRedBackground1 },
  muted: { color: tokens.colorNeutralForeground3 },
  comment: { whiteSpace: 'pre-wrap' },
});

export function Timeline({ log, users, codes }: { log: LogRow[]; users: Record<string, string>; codes: Record<string, string> }) {
  const styles = useStyles();
  const [kinds, setKinds] = useState<Set<LogKind>>(new Set());
  const rows = timeline(log, kinds);

  const toggle = (kind: LogKind) =>
    setKinds((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  return (
    <section aria-label="Timeline">
      <Subtitle2>Timeline</Subtitle2>
      <div className={styles.filters}>
        {LOG_KINDS.map((kind) => (
          <ToggleButton key={kind} size="small" checked={kinds.has(kind)} onClick={() => toggle(kind)}>
            {kind}
          </ToggleButton>
        ))}
      </div>
      {rows.length === 0 && <Body1 className={styles.muted}>No entries.</Body1>}
      <ol className={styles.list}>
        {rows.map((row) => (
          <li key={row.id} className={mergeClasses(styles.row, row.kind === 'Error' && styles.error)}>
            <Caption1 className={styles.muted}>{formatTime(row.occurredAt)}</Caption1>
            <div>
              <Body1>
                {row.kind === 'Error' ? 'Error · ' : ''}
                {describe(row)}
                {row.candidateId && codes[row.candidateId] ? ` · ${codes[row.candidateId]}` : ''}
              </Body1>
              <Caption1 className={styles.muted}>
                {' '}
                · {(row.actorId && users[row.actorId]) || 'Flow or kernel'}
                {row.source ? ` · ${row.source}` : ''}
              </Caption1>
              {row.comment && <Caption1 className={mergeClasses(styles.comment)} as="p">{row.comment}</Caption1>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
