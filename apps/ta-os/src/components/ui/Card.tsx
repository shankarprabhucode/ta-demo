import { makeStyles, mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../../tokens';

const useStyles = makeStyles({
  card: { backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, minWidth: 0 },
  subtle: { backgroundColor: T.color.surfaceSubtle },
  padded: { padding: `20px ${T.space.cardPadding}` },
  head: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px 12px', padding: `18px ${T.space.cardPadding}` },
  headPadded: { padding: '0 0 12px' },
  title: { margin: 0, fontSize: T.type.sectionHeading, lineHeight: '22px', fontWeight: 700, color: T.color.ink },
  aside: { fontSize: T.type.meta, color: T.color.muted },
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '10px 16px',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: `${T.space.rowY} ${T.space.cardPadding}`,
    borderTop: `1px solid ${T.color.divider}`,
  },
  rowText: { flex: '1 1 320px', minWidth: 0 },
});

/**
 * A white card with a 1 px border. With a `title` it is a labelled region with a heading; `padded` is for a card of
 * prose or a form, and a card of rows (CardRow) runs its rows edge to edge under the heading.
 */
export function Card({
  title,
  aside,
  label,
  padded,
  subtle,
  className,
  children,
}: {
  title?: string;
  /** A short note at the right of the heading. */
  aside?: ReactNode;
  /** The region's accessible name when there is no title. */
  label?: string;
  padded?: boolean;
  subtle?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <section aria-label={title ?? label} className={mergeClasses(styles.card, padded && styles.padded, subtle && styles.subtle, className)}>
      {title && (
        <div className={mergeClasses(styles.head, padded && styles.headPadded)}>
          <h2 className={styles.title}>{title}</h2>
          {aside && <span className={styles.aside}>{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** One full-width row of a card's list: what it is on the left, its status and one action on the right. */
export function CardRow({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>{children}</div>
      {actions}
    </div>
  );
}
