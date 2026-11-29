import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { Chat20Regular } from '@fluentui/react-icons';
import { initialsOf } from '../../domain/format';
import { T } from '../../tokens';
import { Chip } from './Chip';

const useStyles = makeStyles({
  bar: { flexShrink: 0, backgroundColor: T.color.surface, borderBottom: `1px solid ${T.color.border}` },
  inner: {
    maxWidth: T.space.barMax,
    margin: '0 auto',
    boxSizing: 'border-box',
    minHeight: T.size.topBar,
    padding: `8px ${T.space.gutter}`,
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '8px 24px',
  },
  brand: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '10px',
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '17px',
    fontWeight: 700,
    color: T.color.ink,
    cursor: 'pointer',
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '4px', borderRadius: '4px' },
  },
  mark: { width: '26px', height: '26px', borderRadius: '8px', backgroundColor: T.color.accent },
  nav: { display: 'flex', flexWrap: 'wrap', gap: '2px', flex: 1 },
  item: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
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
  ask: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    minHeight: T.size.compactControl,
    padding: '0 14px',
    borderRadius: T.radius.control,
    border: `1px solid ${T.color.inputBorder}`,
    backgroundColor: T.color.surface,
    font: 'inherit',
    fontSize: T.type.body.size,
    fontWeight: 600,
    color: T.color.ink,
    cursor: 'pointer',
    ':hover': { backgroundColor: T.color.navHover },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '1px' },
  },
  askOn: { backgroundColor: T.color.accentTint, border: `1px solid ${T.color.accentPanelBorder}`, color: T.color.status.info.text },
  on: { backgroundColor: T.color.accentTint, color: T.color.status.info.text, ':hover': { backgroundColor: T.color.accentTint, color: T.color.status.info.text } },
  user: { display: 'inline-flex', alignItems: 'center', gap: '10px', fontWeight: 500, minWidth: 0 },
  initials: {
    width: '32px',
    height: '32px',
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
  name: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
});

export interface NavItem<K extends string> {
  key: K;
  label: string;
  /** Items waiting for a person; shown as a chip and said in the button's name. */
  count?: number;
}

/**
 * The top bar: the mark and "TA OS" (which opens Today), the main sections, Ask TA OS (the assistant), Settings, and
 * who is signed in. The open
 * section is marked by `aria-current` as well as its tint.
 */
export function TopBar<K extends string>({
  items,
  current,
  onNavigate,
  onHome,
  settingsOpen,
  onSettings,
  onAsk,
  asking,
  user,
}: {
  items: NavItem<K>[];
  current: K | null;
  onNavigate: (key: K) => void;
  onHome: () => void;
  settingsOpen: boolean;
  onSettings: () => void;
  /** Opens or closes the assistant's chat panel (ADR 0018); the button is absent without it. */
  onAsk?: () => void;
  asking?: boolean;
  /** The signed-in person and the roles they hold on open requisitions (labels, not permissions). */
  user: { name: string; role: string } | null;
}) {
  const styles = useStyles();
  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <button type="button" className={styles.brand} onClick={onHome} aria-label="TA OS, open Today">
          <span className={styles.mark} aria-hidden />
          TA OS
        </button>
        <nav className={styles.nav} aria-label="TA OS">
          {items.map((i) => (
            <button
              key={i.key}
              type="button"
              className={mergeClasses(styles.item, current === i.key && styles.on)}
              aria-current={current === i.key ? 'page' : undefined}
              aria-label={i.count ? `${i.label}, ${i.count} waiting for a person` : i.label}
              onClick={() => onNavigate(i.key)}
            >
              {i.label}
              {!!i.count && (
                <Chip kind="partly" size="small">
                  {i.count}
                </Chip>
              )}
            </button>
          ))}
        </nav>
        {onAsk && (
          <button id="ask-ta-os" type="button" className={mergeClasses(styles.ask, asking && styles.askOn)} aria-expanded={!!asking} aria-haspopup="dialog" onClick={onAsk}>
            <Chat20Regular aria-hidden />
            Ask TA OS
          </button>
        )}
        <button type="button" className={mergeClasses(styles.item, settingsOpen && styles.on)} aria-current={settingsOpen ? 'page' : undefined} onClick={onSettings}>
          Settings
        </button>
        {user && (
          <div className={styles.user} title={`Signed in as ${user.name} · ${user.role}`}>
            <span className={styles.initials} aria-hidden>
              {initialsOf(user.name)}
            </span>
            <span className={styles.name}>{user.name}</span>
          </div>
        )}
      </div>
    </header>
  );
}
