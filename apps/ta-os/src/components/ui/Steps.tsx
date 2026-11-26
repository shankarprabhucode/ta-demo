import { makeStyles } from '@fluentui/react-components';
import { T } from '../../tokens';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  item: { display: 'flex', gap: '12px', padding: '12px 0', borderTop: `1px solid ${T.color.divider}`, ':first-child': { borderTop: 'none' } },
  num: {
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    backgroundColor: T.color.accentTint,
    color: T.color.status.info.text,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: T.type.label,
    fontWeight: 700,
    flexShrink: 0,
  },
  title: { fontWeight: 600 },
  text: { fontSize: T.type.meta, color: T.color.muted },
});

/** "What happens next": the steps ahead, numbered, each with one sentence. */
export function Steps({ steps }: { steps: { title: string; text: string }[] }) {
  const styles = useStyles();
  return (
    <ol className={styles.list}>
      {steps.map((s, i) => (
        <li key={s.title} className={styles.item}>
          <span className={styles.num} aria-hidden>
            {i + 1}
          </span>
          <div>
            <div className={styles.title}>{s.title}</div>
            <div className={styles.text}>{s.text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}
