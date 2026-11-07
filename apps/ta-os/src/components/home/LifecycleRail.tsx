import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STAGES, stageOf } from '../../domain/stages';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  rail: { display: 'grid', gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))`, gap: '4px', listStyle: 'none', margin: 0, padding: 0 },
  step: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 },
  bar: { height: '6px', borderRadius: '3px', backgroundColor: '#E1E1E1' },
  done: { backgroundColor: C.stage },
  current: { backgroundColor: C.stage, outline: `2px solid ${C.stage}`, outlineOffset: '2px' },
  label: { fontSize: '12px', color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  currentLabel: { color: C.text, fontWeight: tokens.fontWeightSemibold },
  doneLabel: { color: C.text },
});

/** Display only: the status changes through ta_Transition, never from here. Six stages everywhere. */
export function LifecycleRail({ status, day }: { status: string | null; day: number | null }) {
  const styles = useStyles();
  const at = STAGES.indexOf(stageOf(status));
  return (
    <ol className={styles.rail} aria-label="Requisition stage">
      {STAGES.map((s, i) => (
        <li key={s} className={styles.step} aria-current={i === at ? 'step' : undefined}>
          <span className={mergeClasses(styles.bar, i < at && styles.done, i === at && styles.current)} />
          <span className={mergeClasses(styles.label, i < at && styles.doneLabel, i === at && styles.currentLabel)}>
            {s}
            {i === at && day !== null && s !== 'Closed' ? ` · day ${day + 1}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}
