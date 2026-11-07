import { Caption1, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Checkmark16Filled } from '@fluentui/react-icons';
import { STATUSES, type RequisitionStatus } from '../../data/types';
import { stageIndex } from '../../domain/home';

const useStyles = makeStyles({
  track: { display: 'flex', listStyle: 'none', margin: 0, padding: 0, overflowX: 'auto' },
  step: {
    flex: '1 1 0',
    minWidth: '96px',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalS,
    color: tokens.colorNeutralForeground3,
    // The line to the next stage, drawn from this circle's centre.
    '::after': {
      content: '""',
      position: 'absolute',
      top: '12px',
      left: 'calc(50% + 14px)',
      width: 'calc(100% - 28px)',
      height: '2px',
      backgroundColor: tokens.colorNeutralStroke1,
    },
    ':last-child::after': { display: 'none' },
  },
  doneLine: { '::after': { backgroundColor: tokens.colorBrandStroke1 } },
  circle: {
    width: '26px',
    height: '26px',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusCircular,
    border: `2px solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  done: { border: `2px solid ${tokens.colorBrandStroke1}`, color: tokens.colorBrandForeground1 },
  current: { border: `2px solid ${tokens.colorBrandBackground}`, backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand },
  label: { textAlign: 'center', padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`, borderRadius: tokens.borderRadiusCircular },
  doneLabel: { color: tokens.colorNeutralForeground1 },
  currentLabel: { backgroundColor: tokens.colorBrandBackground2, color: tokens.colorBrandForeground1, fontWeight: tokens.fontWeightSemibold },
});

/** Display only: the status changes through ta_Transition, never from here. */
export function StageTrack({ status }: { status: RequisitionStatus | null }) {
  const styles = useStyles();
  const at = stageIndex(status);
  return (
    <ol className={styles.track} aria-label="Requisition status">
      {STATUSES.map((s, i) => (
        <li key={s} className={mergeClasses(styles.step, i < at && styles.doneLine)} aria-current={i === at ? 'step' : undefined}>
          <span className={mergeClasses(styles.circle, i < at && styles.done, i === at && styles.current)} aria-hidden>
            {i <= at && <Checkmark16Filled />}
          </span>
          <Caption1 className={mergeClasses(styles.label, i < at && styles.doneLabel, i === at && styles.currentLabel)}>{s}</Caption1>
        </li>
      ))}
    </ol>
  );
}
