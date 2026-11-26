import { Button, Caption1, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Checkmark16Filled } from '@fluentui/react-icons';
import type { AiAction } from '../../data/types';
import type { Stage, StepTab, WorkflowStep } from '../../domain/workflow';
import { STEP_STATE } from '../../domain/workflow';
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
  // Beside a page (Overview's left pane): the action under the text, the step that is open marked.
  compactRow: { gridTemplateColumns: '28px 1fr', gap: tokens.spacingHorizontalS, padding: '12px 8px', margin: '0 -8px', borderRadius: '6px' },
  compactAction: { gridColumn: '2' },
  selected: { backgroundColor: C.selectedRow, boxShadow: `inset 3px 0 0 ${C.text}` },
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
  stage: {
    display: 'flex',
    alignItems: 'baseline',
    gap: tokens.spacingHorizontalS,
    padding: '16px 0 6px',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none', paddingTop: 0 },
  },
  firstInStage: { borderTop: 'none', paddingTop: '6px' },
  stageName: { fontSize: '12px', fontWeight: tokens.fontWeightSemibold, letterSpacing: '0.04em', textTransform: 'uppercase', color: C.muted },
});

const STAGE_NOTE: Partial<Record<Stage, string>> = {
  'Define the role': 'One process: locking the criteria starts the JD rewrite.',
};

const STATE = STEP_STATE;

/**
 * The hiring workflow as a checklist in stages, in the order a recruiter walks it, numbered within each stage: each step
 * says where it stands and offers the one thing to do next. AI drafts; nothing goes live without the human decision.
 */
export function HiringWorkflow({
  steps,
  running,
  busy,
  onRun,
  onOpen,
  compact = false,
  selected = null,
}: {
  steps: WorkflowStep[];
  /** The AI action running now, if any; every other AI action waits for it. */
  running: AiAction | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
  onOpen: (tab: StepTab) => void;
  /** Laid out for a narrow pane beside a page. */
  compact?: boolean;
  /** The step whose page is open beside the list. */
  selected?: StepTab | null;
}) {
  const styles = useStyles();
  return (
    <ol className={styles.list} aria-label="Hiring workflow">
      {steps.map((s, i) => {
        const runningHere = s.action?.kind === 'ai' && running === s.action.action;
        const opens = i === 0 || steps[i - 1]!.stage !== s.stage;
        const inStage = steps.filter((x) => x.stage === s.stage);
        const n = inStage.indexOf(s) + 1;
        return [
          opens && (
            <li key={`stage-${s.stage}`} className={styles.stage} aria-label={s.stage}>
              <span className={styles.stageName}>{s.stage}</span>
              <Caption1 className={styles.muted}>
                {inStage.length > 1 ? `${inStage.filter((x) => x.state === 'done').length} of ${inStage.length} done` : ''}
                {inStage.length > 1 && STAGE_NOTE[s.stage] ? ' · ' : ''}
                {STAGE_NOTE[s.stage] ?? ''}
              </Caption1>
            </li>
          ),
          <li
            key={s.tab}
            className={mergeClasses(styles.row, opens && styles.firstInStage, compact && styles.compactRow, selected === s.tab && styles.selected)}
            aria-label={s.title}
            aria-current={selected === s.tab ? 'step' : undefined}
          >
            <span
              className={mergeClasses(
                styles.badge,
                s.state === 'done' && styles.badgeDone,
                s.state === 'waiting' && styles.badgeWaiting,
                s.state === 'ready' && styles.badgeReady,
              )}
              aria-hidden
            >
              {s.state === 'done' ? <Checkmark16Filled /> : n}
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
            <div className={mergeClasses(styles.action, compact && styles.compactAction)}>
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
          </li>,
        ];
      })}
    </ol>
  );
}
