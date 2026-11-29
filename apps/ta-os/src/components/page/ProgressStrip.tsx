import { Spinner, makeStyles, mergeClasses } from '@fluentui/react-components';
import { Checkmark16Filled, Warning16Filled } from '@fluentui/react-icons';
import { PROGRESS_TEXT, type Progress } from '../../domain/progress';
import { T } from '../../tokens';

const useStyles = makeStyles({
  box: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px 16px', backgroundColor: T.color.accentPanel, border: `1px solid ${T.color.accentPanelBorder}`, borderRadius: T.radius.card },
  boxAttention: { backgroundColor: T.color.warningPanel.bg, border: `1px solid ${T.color.warningPanel.border}` },
  boxReady: { backgroundColor: T.color.status.green.bg, border: `1px solid ${T.color.status.green.bg}` },
  compact: { padding: '10px 12px', gap: '8px' },
  head: { display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 },
  list: { display: 'flex', flexWrap: 'wrap', gap: '6px 18px', margin: 0, padding: 0, listStyleType: 'none' },
  listCompact: { flexDirection: 'column', gap: '6px' },
  step: { display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: T.type.meta, minWidth: 0 },
  mark: { width: '16px', height: '16px', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginTop: '2px' },
  dot: { width: '8px', height: '8px', borderRadius: '50%', border: `1.5px solid ${T.color.status.unclear.outline}`, boxSizing: 'border-box' },
  done: { color: T.color.status.green.text },
  attention: { color: T.color.status.amber.text },
  waiting: { color: T.color.muted },
  label: { fontWeight: 600 },
  note: { color: T.color.muted, overflowWrap: 'anywhere' },
});

/**
 * Where the chain from a job description to its first drafts is (ADR 0019): each step done, running, waiting or
 * stopped, and one line saying what is happening now. The state is said in words as well as by its mark.
 */
export function ProgressStrip({ progress, compact }: { progress: Progress; /** For the chat panel: the steps one under the other. */ compact?: boolean }) {
  const styles = useStyles();
  const { overall } = progress;
  return (
    <div className={mergeClasses(styles.box, overall === 'attention' && styles.boxAttention, overall === 'ready' && styles.boxReady, compact && styles.compact)} role="status" aria-label="Progress">
      <div className={styles.head}>
        {overall === 'processing' && <Spinner size="tiny" />}
        <span>{overall === 'processing' ? `Working on it: ${progress.headline}` : overall === 'idle' ? 'Nothing is running' : progress.headline}</span>
      </div>
      <ol className={mergeClasses(styles.list, compact && styles.listCompact)}>
        {progress.steps.map((s) => (
          <li key={s.key} className={styles.step} aria-label={`${s.label}: ${PROGRESS_TEXT[s.status]}${s.note ? `. ${s.note}` : ''}`}>
            <span className={mergeClasses(styles.mark, s.status === 'done' && styles.done, s.status === 'attention' && styles.attention)} aria-hidden>
              {s.status === 'done' ? <Checkmark16Filled /> : s.status === 'attention' ? <Warning16Filled /> : s.status === 'running' ? <Spinner size="extra-tiny" /> : <span className={styles.dot} />}
            </span>
            <span>
              <span className={mergeClasses(styles.label, s.status === 'waiting' && styles.waiting)}>{s.label}</span>{' '}
              <span className={styles.note}>
                {PROGRESS_TEXT[s.status]}
                {s.status === 'attention' && s.note ? `: ${s.note}` : ''}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
