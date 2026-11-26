import { makeStyles } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../../tokens';

const useStyles = makeStyles({
  head: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px' },
  title: { margin: 0, fontSize: T.type.pageTitle.size, lineHeight: T.type.pageTitle.lineHeight, letterSpacing: T.type.pageTitle.letterSpacing, fontWeight: 700, color: T.color.ink },
  titleRow: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' },
  sub: { marginTop: '4px', color: T.color.muted },
  text: { flex: '1 1 420px', minWidth: 0 },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap', flexShrink: 0 },
  back: {
    alignSelf: 'flex-start',
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: T.type.meta,
    fontWeight: 500,
    color: T.color.accent,
    cursor: 'pointer',
    ':hover': { color: T.color.accentHover, textDecoration: 'underline' },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' },
  },
});

/** The top of a page: its title, one line under it, and its actions (one primary). */
export function PageHead({ title, chip, sub, children }: { title: string; /** A status chip beside the title. */ chip?: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.head}>
      <div className={styles.text}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{title}</h1>
          {chip}
        </div>
        {sub && <div className={styles.sub}>{sub}</div>}
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}

/** "← Brief": the way back from a task page to the page it was opened from. */
export function BackLink({ to, onClick }: { to: string; onClick: () => void }) {
  const styles = useStyles();
  return (
    <button type="button" className={styles.back} onClick={onClick}>
      ← {to}
    </button>
  );
}
