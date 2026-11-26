import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { T } from '../../tokens';
import { Chip } from './Chip';

const useStyles = makeStyles({
  group: { display: 'inline-flex', flexWrap: 'wrap', gap: '2px', padding: '4px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: '12px' },
  pill: {
    minHeight: T.size.control,
    padding: '0 14px',
    border: 0,
    background: 'none',
    borderRadius: '9px',
    font: 'inherit',
    fontSize: T.type.body.size,
    fontWeight: 400,
    color: T.color.navText,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    ':hover': { backgroundColor: T.color.navHover },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '1px' },
  },
  on: { backgroundColor: T.color.ink, color: '#FFFFFF', ':hover': { backgroundColor: T.color.ink } },
  count: { opacity: 0.75 },
});

/**
 * A row of filter pills, one chosen: "Open 23 · Waiting on me 4 · Closed". Each is a pressed-or-not button, so the
 * choice is said to a screen reader and does not rest on the dark fill.
 */
export function Pills<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** The group's accessible name. */
  label: string;
  options: { value: V; label: string; count?: number; attention?: boolean }[];
  value: V;
  onChange: (value: V) => void;
}) {
  const styles = useStyles();
  return (
    <div className={styles.group} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={mergeClasses(styles.pill, value === o.value && styles.on)} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined &&
            (o.attention && o.count > 0 && value !== o.value ? (
              <Chip kind="partly" size="small">
                {o.count}
              </Chip>
            ) : (
              <span className={styles.count}>{o.count}</span>
            ))}
        </button>
      ))}
    </div>
  );
}
