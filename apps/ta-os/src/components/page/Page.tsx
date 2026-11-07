import {
  Badge,
  Body1,
  Caption1,
  Dropdown,
  Option,
  Subtitle1,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { CheckmarkCircle16Filled, Info20Regular, Sparkle12Regular } from '@fluentui/react-icons';
import type { ReactElement, ReactNode } from 'react';
import { usePage } from './styles';

/** A white card with an icon heading; `aside` sits at the right of the heading. */
export function SectionCard({
  title,
  icon,
  label,
  aside,
  className,
  children,
}: {
  title: ReactNode;
  icon?: ReactElement;
  /** The region's accessible name when the title is not plain text. */
  label?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const page = usePage();
  const styles = useStyles();
  return (
    <section aria-label={label ?? (typeof title === 'string' ? title : undefined)} className={mergeClasses(page.card, page.section, className)}>
      <div className={page.heading}>
        {icon && (
          <span className={page.headingIcon} aria-hidden>
            {icon}
          </span>
        )}
        <Subtitle1 className={styles.title}>{title}</Subtitle1>
        {aside && <div className={styles.aside}>{aside}</div>}
      </div>
      {children}
    </section>
  );
}

const useStyles = makeStyles({
  title: { fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
  aside: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  header: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL, flexWrap: 'wrap', padding: tokens.spacingHorizontalL },
  iconBadge: {
    flexShrink: 0,
    width: '44px',
    height: '44px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '24px',
  },
  headerText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  headerLine: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  dropdown: { minWidth: '200px' },
  tick: { color: tokens.colorPaletteGreenForeground1, display: 'flex' },
  meta: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  model: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXXS,
    padding: `0 ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground3,
  },
  actions: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  bar: {
    position: 'sticky',
    bottom: 0,
    zIndex: 1,
    marginTop: 'auto',
    padding: `${tokens.spacingVerticalM} 0`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  barInner: {
    width: '100%',
    maxWidth: '1440px',
    margin: '0 auto',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap',
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
    boxShadow: tokens.shadow8,
  },
  barIcon: { color: tokens.colorBrandForeground1, display: 'flex' },
  barText: { flex: '1 1 240px', minWidth: 0 },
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
  const made = [promptVersion, model].filter(Boolean).join(' · ');
  return (
    <header className={mergeClasses(page.card, styles.header)}>
      <span className={styles.iconBadge} aria-hidden>
        {icon}
      </span>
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
          <Badge size="large" appearance="filled" color={open ? 'warning' : 'informative'}>
            {status ?? 'No status'}
          </Badge>
          {status && DECIDED.has(status) && <CheckmarkCircle16Filled className={styles.tick} aria-hidden />}
        </div>
        {(decided || made) && (
          <div className={styles.meta}>
            {decided && <Caption1 className={page.muted}>{decided}</Caption1>}
            {made && (
              <Tooltip content="The AI prompt version and model that drafted this version" relationship="description">
                <Caption1 className={styles.model}>
                  <Sparkle12Regular aria-hidden />
                  {made}
                </Caption1>
              </Tooltip>
            )}
          </div>
        )}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

/** The decision buttons, held at the bottom of the screen while the page scrolls. */
export function DecisionBar({ text, children }: { text: ReactNode; children: ReactNode }) {
  const styles = useStyles();
  return (
    <div className={styles.bar}>
      <div className={styles.barInner}>
        <Info20Regular className={styles.barIcon} aria-hidden />
        <Body1 className={styles.barText}>{text}</Body1>
        {children}
      </div>
    </div>
  );
}

