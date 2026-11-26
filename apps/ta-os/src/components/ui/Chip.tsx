import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { T } from '../../tokens';
import { C } from './colors';

const { status } = T.color;

export type ChipKind =
  | 'stage'
  | 'info'
  | 'met'
  | 'partly'
  | 'unclear'
  | 'notMet'
  | 'aiDraft'
  | 'human'
  | 'onTime'
  | 'dueSoon'
  | 'overdue'
  | 'mustHave'
  | 'niceToHave'
  | 'neutral'
  | 'compliance'
  | 'scope'
  | 'clarity';

const useStyles = makeStyles({
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minHeight: '24px',
    padding: '3px 10px',
    borderRadius: T.radius.chip,
    fontSize: T.type.label,
    fontWeight: 600,
    lineHeight: '16px',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
    border: '1px solid transparent',
    flexShrink: 0,
  },
  small: { minHeight: '20px', padding: '1px 8px', fontSize: '11px' },
  stage: { backgroundColor: status.info.bg, color: status.info.text },
  info: { backgroundColor: status.info.bg, color: status.info.text },
  met: { backgroundColor: status.green.bg, color: status.green.text },
  partly: { backgroundColor: status.amber.bg, color: status.amber.text },
  // White with an outline, so Unclear differs from Met and Partly by more than hue.
  unclear: { backgroundColor: status.unclear.bg, color: status.unclear.text, border: `1px solid ${status.unclear.outline}` },
  notMet: { backgroundColor: status.red.bg, color: status.red.text },
  aiDraft: { backgroundColor: status.info.bg, color: status.info.text },
  human: { backgroundColor: C.human.fill, color: C.human.text },
  onTime: { backgroundColor: status.neutral.bg, color: status.neutral.text },
  dueSoon: { backgroundColor: status.amber.bg, color: status.amber.text },
  overdue: { backgroundColor: status.red.bg, color: status.red.text },
  mustHave: { backgroundColor: 'transparent', color: C.text, border: `1px solid ${C.text}` },
  niceToHave: { backgroundColor: 'transparent', color: C.muted, border: `1px solid ${status.unclear.outline}`, fontWeight: tokens.fontWeightMedium },
  neutral: { backgroundColor: status.neutral.bg, color: status.neutral.text },
  compliance: { backgroundColor: status.red.bg, color: status.red.text },
  scope: { backgroundColor: status.info.bg, color: status.info.text },
  clarity: { backgroundColor: status.neutral.bg, color: status.neutral.text },
});

/** The one chip: its kind sets the colour, its text always says the meaning (never colour alone). */
export function Chip({ kind, size, title, children }: { kind: ChipKind; size?: 'small'; title?: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <span className={mergeClasses(styles.chip, styles[kind], size === 'small' && styles.small)} title={title}>
      {children}
    </span>
  );
}

/** Evidence verdicts as chips. The kernel gives Met, Partly met or Unclear; there is no "not met" verdict. */
export function VerdictChip({ verdict, size }: { verdict: string | null; size?: 'small' }) {
  if (verdict === 'Met') return <Chip kind="met" size={size}>Met</Chip>;
  if (verdict === 'Partly met') return <Chip kind="partly" size={size}>Partly</Chip>;
  if (verdict === 'Unclear') return <Chip kind="unclear" size={size}>Unclear</Chip>;
  return <Chip kind="neutral" size={size}>Not assessed</Chip>;
}

/** Queue chips: Interview and Hold are decisions people made; the rest are where matching sorted a candidate. */
export function QueueChip({ queue, count, size }: { queue: string | null; count?: number; size?: 'small' }) {
  const q = queue ?? 'Unscreened';
  const kind: ChipKind = q === 'Interview' ? 'met' : q === 'Hold' ? 'partly' : q === 'Unclear' ? 'unclear' : 'neutral';
  return (
    <Chip kind={kind} size={size}>
      {q}
      {count !== undefined && ` ${count}`}
    </Chip>
  );
}

export function PriorityChip({ mustHave, size }: { mustHave: boolean; size?: 'small' }) {
  return (
    <Chip kind={mustHave ? 'mustHave' : 'niceToHave'} size={size}>
      {mustHave ? 'Must have' : 'Nice to have'}
    </Chip>
  );
}
