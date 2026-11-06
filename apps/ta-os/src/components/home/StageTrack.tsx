import { Caption1, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STATUSES, type RequisitionStatus } from '../../data/types';
import { stageIndex } from '../../domain/home';

const useStyles = makeStyles({
  track: { display: 'flex', gap: tokens.spacingHorizontalXS, listStyle: 'none', margin: 0, padding: 0, flexWrap: 'wrap' },
  step: {
    flex: '1 1 110px',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderTop: `4px solid ${tokens.colorNeutralStroke2}`,
    color: tokens.colorNeutralForeground3,
  },
  done: { borderTopColor: tokens.colorBrandStroke2, color: tokens.colorNeutralForeground2 },
  current: { borderTopColor: tokens.colorBrandStroke1, color: tokens.colorNeutralForeground1, fontWeight: tokens.fontWeightSemibold },
});

/** Display only: the status changes through ta_Transition, never from here. */
export function StageTrack({ status }: { status: RequisitionStatus | null }) {
  const styles = useStyles();
  const at = stageIndex(status);
  return (
    <ol className={styles.track} aria-label="Requisition status">
      {STATUSES.map((s, i) => (
        <li
          key={s}
          className={mergeClasses(styles.step, i < at && styles.done, i === at && styles.current)}
          aria-current={i === at ? 'step' : undefined}
        >
          <Caption1>{s}</Caption1>
        </li>
      ))}
    </ol>
  );
}
