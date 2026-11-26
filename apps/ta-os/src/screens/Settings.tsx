import { makeStyles, mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../tokens';

const useStyles = makeStyles({
  root: { flex: 1, minHeight: 0, display: 'flex', width: '100%', maxWidth: T.space.contentMax, margin: '0 auto', boxSizing: 'border-box', '@media (max-width: 860px)': { flexDirection: 'column' } },
  aside: { width: '220px', flexShrink: 0, padding: `32px 0 24px ${T.space.gutter}`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '2px', '@media (max-width: 860px)': { width: 'auto', padding: `20px ${T.space.gutter} 0` } },
  title: { margin: '0 0 12px', fontSize: '20px', lineHeight: '26px', fontWeight: 700, color: T.color.ink },
  item: {
    textAlign: 'left',
    padding: '10px 12px',
    borderRadius: '8px',
    background: 'none',
    border: 'none',
    font: 'inherit',
    fontSize: T.type.body.size,
    fontWeight: 500,
    color: T.color.navText,
    cursor: 'pointer',
    ':hover': { backgroundColor: T.color.navHover, color: T.color.ink },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '1px' },
  },
  on: { backgroundColor: T.color.accentTint, color: T.color.status.info.text, fontWeight: 600, ':hover': { backgroundColor: T.color.accentTint, color: T.color.status.info.text } },
  body: { flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' },
});

export const SETTINGS_PAGES = ['watchlists', 'screening', 'connections'] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];
const LABEL: Record<SettingsPage, string> = { watchlists: 'Watchlists', screening: 'Screening questions', connections: 'Connections' };

/** Settings: the pages a TA team sets up once, listed down the left with the open one beside them. */
export function Settings({ page, onPage, children }: { page: SettingsPage; onPage: (page: SettingsPage) => void; children: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <nav className={styles.aside} aria-label="Settings">
        <h1 className={styles.title}>Settings</h1>
        {SETTINGS_PAGES.map((p) => (
          <button key={p} type="button" className={mergeClasses(styles.item, page === p && styles.on)} aria-current={page === p ? 'page' : undefined} onClick={() => onPage(p)}>
            {LABEL[p]}
          </button>
        ))}
      </nav>
      <div className={styles.body}>{children}</div>
    </div>
  );
}
