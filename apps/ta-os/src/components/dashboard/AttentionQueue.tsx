import { Avatar, Badge, Body1, Caption1, Subtitle2, Tab, TabList, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ChevronRight16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import { ATTENTION_DAYS, ATTENTION_ROWS, type AttentionRow } from '../../domain/dashboard';
import type { PendingTarget } from '../../domain/home';
import { days, useCardStyles } from './styles';

export type OpenAt = (reqId: string, target?: PendingTarget) => void;

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', flexGrow: 1 },
  list: { listStyleType: 'none', margin: 0, padding: 0, flexGrow: 1 },
  item: { borderTop: `1px solid ${tokens.colorNeutralStroke3}` },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
    border: 'none',
    background: 'none',
    textAlign: 'left',
    font: 'inherit',
    color: tokens.colorNeutralForeground1,
    cursor: 'pointer',
    ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover },
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}`, outlineOffset: '-2px' },
  },
  age: { flex: '0 0 64px', display: 'flex', justifyContent: 'center' },
  what: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  kind: { color: tokens.colorBrandForeground1 },
  detail: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  who: { flex: '0 0 190px', display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, minWidth: 0 },
  whoText: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  foot: { borderTop: `1px solid ${tokens.colorNeutralStroke3}`, padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalXL}` },
  empty: { padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalXL}`, flexGrow: 1 },
});

type Who = 'all' | 'Hiring manager' | 'Recruiter';

/** Decisions waiting on people, oldest first, as a work queue: each row opens the page where the decision is made. */
export function AttentionQueue({ rows, onOpen }: { rows: AttentionRow[]; onOpen: OpenAt }) {
  const card = useCardStyles();
  const styles = useStyles();
  const [who, setWho] = useState<Who>('all');
  const count = (w: Who) => (w === 'all' ? rows.length : rows.filter((r) => r.role === w).length);
  const matching = who === 'all' ? rows : rows.filter((r) => r.role === who);
  const shown = matching.slice(0, ATTENTION_ROWS);

  return (
    <section aria-label="Needs attention" className={mergeClasses(card.card, styles.card)}>
      <div className={card.head}>
        <div className={card.titles}>
          <Subtitle2>Needs attention</Subtitle2>
          <Caption1 className={card.muted}>Oldest first. Over {ATTENTION_DAYS} days is marked. Select a decision to open it.</Caption1>
        </div>
        <TabList size="small" selectedValue={who} onTabSelect={(_, d) => setWho(d.value as Who)} aria-label="Waiting on">
          <Tab value="all">All {count('all')}</Tab>
          <Tab value="Hiring manager">Hiring managers {count('Hiring manager')}</Tab>
          <Tab value="Recruiter">Recruiters {count('Recruiter')}</Tab>
        </TabList>
      </div>
      {shown.length === 0 ? (
        <Body1 className={mergeClasses(card.muted, styles.empty)}>Nothing is waiting on anyone.</Body1>
      ) : (
        <ul className={styles.list} aria-label="Decisions waiting">
          {shown.map((r, i) => {
            const late = r.days !== null && r.days > ATTENTION_DAYS;
            return (
              <li key={`${r.reqId}-${r.kind}-${i}`} className={styles.item}>
                <button type="button" className={styles.row} onClick={() => onOpen(r.reqId, r.target)}>
                  <span className={styles.age}>
                    <Badge appearance={late ? 'filled' : 'tint'} color={late ? 'warning' : 'informative'}>
                      {days(r.days)}
                    </Badge>
                  </span>
                  <span className={styles.what}>
                    <Text>
                      <Text weight="semibold" className={styles.kind}>
                        {r.kind}
                      </Text>
                      <span className={card.muted}> · </span>
                      {r.label}
                    </Text>
                    <Caption1 className={mergeClasses(card.muted, styles.detail)}>{r.text}</Caption1>
                  </span>
                  <span className={styles.who}>
                    <Avatar name={r.person} size={28} color={r.role === 'Recruiter' ? 'lavender' : 'teal'} />
                    <span className={styles.whoText}>
                      <Caption1>{r.person}</Caption1>
                      <Caption1 className={card.muted}>{r.role}</Caption1>
                    </span>
                  </span>
                  <ChevronRight16Regular aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {matching.length > 0 && (
        <Caption1 className={mergeClasses(card.muted, styles.foot)}>
          {matching.length <= ATTENTION_ROWS
            ? `All ${matching.length === 1 ? '1 decision' : `${matching.length} decisions`} shown.`
            : `The ${ATTENTION_ROWS} oldest of ${matching.length} decisions are shown.`}
        </Caption1>
      )}
    </section>
  );
}
