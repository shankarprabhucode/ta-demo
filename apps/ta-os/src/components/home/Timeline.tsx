import { Body1, Caption1, Subtitle2, Text, ToggleButton, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Clock20Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { useHomeCard } from './card';
import { LOG_KINDS, type LogKind, type LogRow } from '../../data/types';
import { describe, timeline } from '../../domain/home';
import { formatTime } from './format';

const useStyles = makeStyles({
  filters: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', marginLeft: 'auto' },
  list: { listStyle: 'none', margin: 0, padding: 0, borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  row: {
    display: 'grid',
    gridTemplateColumns: '12px 170px minmax(0, 1fr)',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} 0`,
  },
  dot: { width: '10px', height: '10px', borderRadius: tokens.borderRadiusCircular, backgroundColor: tokens.colorBrandBackground, alignSelf: 'center' },
  errorDot: { backgroundColor: tokens.colorPaletteRedBackground3 },
  error: { backgroundColor: tokens.colorPaletteRedBackground1 },
  comment: { whiteSpace: 'pre-wrap', color: tokens.colorNeutralForeground2 },
});

export function Timeline({ log, users, codes }: { log: LogRow[]; users: Record<string, string>; codes: Record<string, string> }) {
  const styles = useStyles();
  const card = useHomeCard();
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
    <section aria-label="Timeline" className={mergeClasses(card.card, card.section)}>
      <div className={card.heading}>
        <span className={card.headingIcon} aria-hidden>
          <Clock20Regular />
        </span>
        <Subtitle2>Timeline</Subtitle2>
        <div className={styles.filters}>
          {LOG_KINDS.map((kind) => (
            <ToggleButton key={kind} size="small" checked={kinds.has(kind)} onClick={() => toggle(kind)}>
              {kind}
            </ToggleButton>
          ))}
        </div>
      </div>
      {rows.length === 0 && <Body1 className={card.muted}>No entries.</Body1>}
      <ol className={styles.list}>
        {rows.map((row) => (
          <li key={row.id} className={mergeClasses(styles.row, row.kind === 'Error' && styles.error)}>
            <span className={mergeClasses(styles.dot, row.kind === 'Error' && styles.errorDot)} aria-hidden />
            <Caption1 className={card.muted}>{formatTime(row.occurredAt)}</Caption1>
            <div>
              <Text weight="semibold">
                {row.kind === 'Error' ? 'Error · ' : ''}
                {describe(row)}
                {row.candidateId && codes[row.candidateId] ? ` · ${codes[row.candidateId]}` : ''}
              </Text>
              <Caption1 className={card.muted}>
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
