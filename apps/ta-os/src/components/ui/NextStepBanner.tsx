import { makeStyles, mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../../tokens';

const useStyles = makeStyles({
  banner: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '16px',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 20px',
    borderRadius: T.radius.card,
    border: `1px solid ${T.color.accentPanelBorder}`,
    backgroundColor: T.color.accentPanel,
    color: T.color.ink,
  },
  warning: { border: `1px solid ${T.color.warningPanel.border}`, backgroundColor: T.color.warningPanel.bg },
  danger: { border: `1px solid ${T.color.dangerPanel.border}`, backgroundColor: T.color.dangerPanel.bg },
  text: { flex: '1 1 380px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' },
  label: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.status.info.text },
  labelWarning: { color: T.color.status.amber.text },
  labelDanger: { color: T.color.status.red.text },
  title: { fontSize: '15px', lineHeight: '21px', fontWeight: 600 },
  detail: { fontSize: T.type.meta, lineHeight: '19px', color: T.color.muted },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
});

/**
 * The next step, said once: a short label, one sentence, and the action (one primary). Indigo by default; `warning`
 * (amber) when something has to change first and `danger` (red) when it is overdue. The label carries the meaning in
 * words, so the tone never rests on colour alone.
 */
export function NextStepBanner({
  tone = 'info',
  label,
  title,
  detail,
  children,
}: {
  tone?: 'info' | 'warning' | 'danger';
  /** A few words, shown in capitals: "Step 1 · waiting for your approval". */
  label?: string;
  title: ReactNode;
  detail?: ReactNode;
  /** The buttons. */
  children?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div role="status" className={mergeClasses(styles.banner, tone === 'warning' && styles.warning, tone === 'danger' && styles.danger)}>
      <div className={styles.text}>
        {label && <span className={mergeClasses(styles.label, tone === 'warning' && styles.labelWarning, tone === 'danger' && styles.labelDanger)}>{label}</span>}
        <span className={styles.title}>{title}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}
