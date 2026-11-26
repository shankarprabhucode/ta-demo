import { Tab, TabList, makeStyles } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../../tokens';
import { Chip } from './Chip';

const useStyles = makeStyles({
  head: { flexShrink: 0, backgroundColor: T.color.surface, borderBottom: `1px solid ${T.color.border}` },
  inner: { maxWidth: T.space.barMax, margin: '0 auto', boxSizing: 'border-box', padding: `20px ${T.space.gutter} 0` },
  top: { display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-start', justifyContent: 'space-between' },
  titleRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' },
  title: { margin: 0, fontSize: T.type.detailTitle.size, lineHeight: T.type.detailTitle.lineHeight, letterSpacing: T.type.detailTitle.letterSpacing, fontWeight: 700, color: T.color.ink },
  meta: { marginTop: '6px', color: T.color.muted },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  tabs: { marginTop: '10px', marginLeft: '-10px', flexWrap: 'wrap' },
});

/**
 * The header of one requisition: its title, the stage as a chip, one line of facts, the actions, and the tabs. The
 * stage is display only: it changes through ta_Transition, never from here.
 */
export function RequisitionHeader<P extends string>({
  title,
  stage,
  meta,
  actions,
  tabs,
  selected,
  onSelect,
}: {
  title: string;
  stage: string | null;
  /** The code, level, location and people, as one line. */
  meta: string;
  actions?: ReactNode;
  tabs: readonly (readonly [P, string])[];
  selected: P;
  onSelect: (page: P) => void;
}) {
  const styles = useStyles();
  return (
    <div className={styles.head}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{title}</h1>
              {stage && <Chip kind="info">{stage}</Chip>}
            </div>
            {meta && <div className={styles.meta}>{meta}</div>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
        <TabList className={styles.tabs} selectedValue={selected} onTabSelect={(_, d) => onSelect(d.value as P)} aria-label="Requisition pages">
          {tabs.map(([value, label]) => (
            <Tab key={value} value={value}>
              {label}
            </Tab>
          ))}
        </TabList>
      </div>
    </div>
  );
}
