import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { STAGES, stageOf } from '../../domain/stages';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  rail: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 0', listStyle: 'none', margin: 0, padding: 0, fontSize: '13px' },
  step: {
    display: 'inline-flex',
    alignItems: 'center',
    color: C.muted,
    whiteSpace: 'nowrap',
    // The chevron between stages is drawn, not text, so a stage reads as its name alone.
    ':not(:first-child)::before': { content: '"›"', margin: '0 10px', color: '#9A9A9A', fontWeight: tokens.fontWeightRegular },
  },
  done: { color: '#404040' },
  current: { color: C.link, fontWeight: tokens.fontWeightSemibold },
  pill: { backgroundColor: '#E6F1F8', borderRadius: '999px', padding: '3px 10px' },
});

/** Display only: the status changes through ta_Transition, never from here. Six stages everywhere, as one line. */
export function LifecycleRail({ status, day }: { status: string | null; day: number | null }) {
  const styles = useStyles();
  const at = STAGES.indexOf(stageOf(status));
  return (
    <ol className={styles.rail} aria-label="Requisition stage">
      {STAGES.map((s, i) => (
        <li key={s} className={mergeClasses(styles.step, i < at && styles.done, i === at && styles.current)} aria-current={i === at ? 'step' : undefined}>
          <span className={i === at ? styles.pill : undefined}>
            {s}
            {i === at && day !== null && s !== 'Closed' ? ` · day ${day + 1}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}
