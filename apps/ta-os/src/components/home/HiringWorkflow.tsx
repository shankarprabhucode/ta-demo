import { Button, Caption1, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Checkmark16Filled } from '@fluentui/react-icons';
import type { AiAction } from '../../data/types';
import type { StepState, StepTab, WorkflowStep } from '../../domain/workflow';
import { Chip, QueueChip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '32px 1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'start',
    padding: '14px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
  },
  badge: {
    width: '28px',
    height: '28px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '13px',
    fontWeight: tokens.fontWeightSemibold,
    border: `2px solid ${C.border}`,
    color: C.muted,
    backgroundColor: '#FFFFFF',
  },
  badgeDone: { backgroundColor: C.met.fill, borderTopColor: C.met.border, borderRightColor: C.met.border, borderBottomColor: C.met.border, borderLeftColor: C.met.border, color: C.met.text },
  badgeWaiting: { borderTopColor: C.partly.border, borderRightColor: C.partly.border, borderBottomColor: C.partly.border, borderLeftColor: C.partly.border, color: C.partly.text },
  badgeReady: { borderTopColor: C.link, borderRightColor: C.link, borderBottomColor: C.link, borderLeftColor: C.link, color: C.link },
  text: { display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  title: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '15px',
    fontWeight: tokens.fontWeightSemibold,
    color: C.link,
    cursor: 'pointer',
    ':hover': { textDecoration: 'underline' },
  },
  muted: { color: C.muted },
  blocked: { color: '#767676' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  action: { paddingTop: '2px' },
});

const STATE: Record<StepState, { chip: 'met' | 'partly' | 'stage' | 'neutral'; text: string }> = {
  done: { chip: 'met', text: 'Done' },
  waiting: { chip: 'partly', text: 'Needs your review' },
  ready: { chip: 'stage', text: 'Ready for AI' },
  blocked: { chip: 'neutral', text: 'Not yet' },
};

/**
 * The hiring workflow as a numbered checklist, in the order a recruiter walks it: each step says where it stands and
 * offers the one thing to do next. AI drafts; nothing goes live without the human decision.
 */
export function HiringWorkflow({
  steps,
  running,
  busy,
  onRun,
  onOpen,
}: {
  steps: WorkflowStep[];
  /** The AI action running now, if any; every other AI action waits for it. */
  running: AiAction | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
  onOpen: (tab: StepTab) => void;
}) {
  const styles = useStyles();
  return (
    <ol className={styles.list} aria-label="Hiring workflow">
      {steps.map((s, i) => {
        const runningHere = s.action?.kind === 'ai' && running === s.action.action;
        return (
          <li key={s.tab} className={styles.row} aria-label={s.title}>
            <span
              className={mergeClasses(
                styles.badge,
                s.state === 'done' && styles.badgeDone,
                s.state === 'waiting' && styles.badgeWaiting,
                s.state === 'ready' && styles.badgeReady,
              )}
              aria-hidden
            >
              {s.state === 'done' ? <Checkmark16Filled /> : i + 1}
            </span>
            <div className={styles.text}>
              <div className={styles.head}>
                <button type="button" className={styles.title} onClick={() => onOpen(s.tab)}>
                  {s.title}
                </button>
                <Chip kind={STATE[s.state].chip} size="small">
                  {runningHere ? 'AI running' : STATE[s.state].text}
                </Chip>
              </div>
              <Text className={s.state === 'blocked' ? styles.blocked : undefined}>{s.summary}</Text>
              {s.queues && s.queues.length > 0 && (
                <div className={styles.chips}>
                  {s.queues.map((q) => (
                    <QueueChip key={q.queue} queue={q.queue} count={q.count} size="small" />
                  ))}
                </div>
              )}
              {s.detail && <Caption1 className={styles.muted}>{s.detail}</Caption1>}
            </div>
            <div className={styles.action}>
              {s.action?.kind === 'ai' && (
                <Button
                  size="small"
                  appearance={s.primary ? 'primary' : 'secondary'}
                  disabled={busy || running !== null}
                  onClick={() => onRun((s.action as { action: AiAction }).action)}
                  aria-label={s.action.action}
                >
                  {runningHere ? <Spinner size="tiny" label="Running…" /> : s.action.label}
                </Button>
              )}
              {s.action?.kind === 'open' && (
                <Button size="small" appearance={s.primary ? 'primary' : s.state === 'done' ? 'transparent' : 'secondary'} onClick={() => onOpen(s.tab)}>
                  {s.action.label}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
