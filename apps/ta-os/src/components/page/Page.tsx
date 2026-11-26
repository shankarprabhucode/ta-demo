import {
  Caption1,
  Dropdown,
  Option,
  Subtitle1,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useContext, type ReactElement, type ReactNode } from 'react';
import { Chip } from '../ui/Chip';
import { OneCard, usePage } from './styles';
import { C } from '../ui/colors';

/** A white card with an icon heading; `aside` sits at the right of the heading. */
export function SectionCard({
  title,
  icon,
  label,
  aside,
  className,
  id,
  children,
}: {
  title: ReactNode;
  icon?: ReactElement;
  /** The region's accessible name when the title is not plain text. */
  label?: string;
  aside?: ReactNode;
  className?: string;
  /** For a link or button that scrolls to the card. */
  id?: string;
  children: ReactNode;
}) {
  const page = usePage();
  const styles = useStyles();
  const one = useContext(OneCard);
  return (
    <section id={id} aria-label={label ?? (typeof title === 'string' ? title : undefined)} className={mergeClasses(page.card, page.section, className)}>
      <div className={page.heading}>
        {icon && !one && (
          <span className={page.headingIcon} aria-hidden>
            {icon}
          </span>
        )}
        <h2 className={mergeClasses(page.h2, styles.title)}>{title}</h2>
        {aside && <div className={styles.aside}>{aside}</div>}
      </div>
      {children}
    </section>
  );
}

const useStyles = makeStyles({
  title: { flexShrink: 1, minWidth: 0 },
  aside: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  header: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL, flexWrap: 'wrap', padding: '16px 20px' },
  headerFlat: { padding: 0 },
  callout: { display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap', padding: '14px 16px', borderRadius: '8px', backgroundColor: '#FDF3E3', color: '#5C3A06' },
  calloutInfo: { backgroundColor: '#EEF5FA', color: '#12384F' },
  calloutText: { flex: '1 1 320px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' },
  calloutTitle: { fontSize: '14px', lineHeight: '20px', fontWeight: tokens.fontWeightSemibold },
  calloutBody: { fontSize: '13px', lineHeight: '19px' },
  calloutAction: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' },
  iconBadge: {
    flexShrink: 0,
    width: '40px',
    height: '40px',
    borderRadius: '8px',
    backgroundColor: '#F3F4F6',
    color: '#404040',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '24px',
  },
  headerText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  headerLine: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  dropdown: { minWidth: '200px' },
  meta: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  model: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS, color: '#5C5C5C' },
  actions: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  // Fixed to the bottom of the screen, edge to edge: explanation left, inputs and buttons right, one primary.
  bar: {
    position: 'sticky',
    bottom: 0,
    zIndex: 2,
    marginTop: 'auto',
    marginLeft: '-24px',
    marginRight: '-24px',
    backgroundColor: '#FFFFFF',
    borderTop: '1px solid #E1E1E1',
    boxShadow: '0 -4px 16px rgba(0,0,0,.08)',
  },
  dark: { backgroundColor: C.appBar, color: '#FFFFFF', borderTop: `1px solid ${C.appBar}` },
  barInner: {
    width: '100%',
    maxWidth: '1440px',
    margin: '0 auto',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap',
    padding: '14px 24px',
  },
  barText: { flex: '1 1 280px', minWidth: 0, fontSize: '14px', lineHeight: '20px' },
});

const DECIDED = new Set(['Approved', 'Locked', 'Acknowledged', 'Published', 'Submitted']);

/** The top of a versioned page: what it is, which version, its status, who decided and when, and which prompt made it. */
export function VersionHeader({
  icon,
  title,
  label,
  value,
  selected,
  options,
  onSelect,
  status,
  open,
  decided,
  promptVersion,
  model,
  actions,
}: {
  icon: ReactElement;
  title: string;
  /** The version dropdown's accessible name. */
  label: string;
  value: string;
  selected: string;
  options: { id: string; text: string; detail: string }[];
  onSelect: (id: string) => void;
  status: string | null;
  /** Waiting for a person's decision: the badge is drawn as a warning. */
  open: boolean;
  decided?: string | null;
  promptVersion?: string | null;
  model?: string | null;
  actions?: ReactNode;
}) {
  const page = usePage();
  const styles = useStyles();
  const one = useContext(OneCard);
  const made = promptVersion ?? '';
  return (
    <header className={mergeClasses(page.card, styles.header, one && styles.headerFlat)}>
      {!one && (
        <span className={styles.iconBadge} aria-hidden>
          {icon}
        </span>
      )}
      <div className={styles.headerText}>
        <div className={styles.headerLine}>
          <Subtitle1>{title}</Subtitle1>
          <Dropdown className={styles.dropdown} aria-label={label} value={value} selectedOptions={[selected]} onOptionSelect={(_, d) => d.optionValue && onSelect(d.optionValue)}>
            {options.map((o) => (
              <Option key={o.id} value={o.id} text={o.text}>
                {o.detail}
              </Option>
            ))}
          </Dropdown>
          {open ? (
            <Chip kind="partly">Awaiting decision</Chip>
          ) : status && DECIDED.has(status) ? (
            <Chip kind="human">{status}</Chip>
          ) : status || !one ? (
            <Chip kind="neutral">{status ?? 'No status'}</Chip>
          ) : null}
        </div>
        {(decided || made) && (
          <div className={styles.meta}>
            {decided && <Caption1 className={page.muted}>{decided}</Caption1>}
            {made && (
              <Tooltip content={`Drafted by the prompt ${made}${model ? ` on ${model}` : ''}`} relationship="description">
                <span className={styles.model}>
                  <Chip kind="aiDraft" size="small">AI draft</Chip>
                  <Caption1>{made}</Caption1>
                </span>
              </Tooltip>
            )}
          </div>
        )}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

/** One soft banner at the top of a step: what stands in the way in a sentence, and the one action that moves it on. */
export function Callout({ tone = 'warning', title, children, action }: { tone?: 'warning' | 'info'; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const styles = useStyles();
  return (
    <div role="status" className={mergeClasses(styles.callout, tone === 'info' && styles.calloutInfo)}>
      <div className={styles.calloutText}>
        <span className={styles.calloutTitle}>{title}</span>
        {children && <span className={styles.calloutBody}>{children}</span>}
      </div>
      {action && <div className={styles.calloutAction}>{action}</div>}
    </div>
  );
}

/** The sticky action bar: the decision buttons, held at the bottom of the screen while the page scrolls. */
export function DecisionBar({ text, children, dark, label }: { text: ReactNode; children?: ReactNode; dark?: boolean; label?: string }) {
  const styles = useStyles();
  return (
    <div className={mergeClasses(styles.bar, dark && styles.dark)} role="region" aria-label={label ?? 'Decision'}>
      <div className={styles.barInner}>
        <div className={styles.barText}>{text}</div>
        {children}
      </div>
    </div>
  );
}

