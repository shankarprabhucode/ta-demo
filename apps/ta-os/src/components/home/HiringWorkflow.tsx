import { Button, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Checkmark16Filled } from '@fluentui/react-icons';
import type { AiAction } from '../../data/types';
import type { StepTab, WorkflowStep } from '../../domain/workflow';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' },
  row: {
    display: 'grid',
    gridTemplateColumns: '20px 1fr',
    columnGap: '10px',
    padding: '12px 14px',
    borderRadius: '10px',
    border: '1px solid transparent',
  },
  selected: { backgroundColor: '#FFFFFF', border: '1px solid #E4E6EA' },
  mark: { width: '18px', height: '18px', marginTop: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' },
  ring: { borderRadius: '50%', border: '2px solid #C7C7C7' },
  ringOn: { border: `2px solid ${C.link}` },
  ringWaiting: { border: `2px solid ${C.partly.text}` },
  check: { color: C.met.text },
  text: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, alignItems: 'flex-start' },
  title: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '14px',
    fontWeight: tokens.fontWeightSemibold,
    color: C.text,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { textDecoration: 'underline' },
    ':focus-visible': { outline: `2px solid ${C.stage}`, outlineOffset: '2px', borderRadius: '2px' },
  },
  titleOff: { color: '#767676' },
  summary: { fontSize: '13px', lineHeight: '18px', color: C.muted },
  waiting: { color: C.partly.text, fontWeight: tokens.fontWeightSemibold },
  action: { marginTop: '6px' },
});

/**
 * The hiring workflow as a plain list, in the order a recruiter walks it: each step says where it stands in one line,
 * and choosing a step opens it beside the list. A step whose page does not offer its AI action offers it here. Nothing
 * goes live without a person's decision.
 */
export function HiringWorkflow({
  steps,
  running,
  busy,
  onRun,
  onOpen,
  selected = null,
}: {
  steps: WorkflowStep[];
  /** The AI action running now, if any; every other AI action waits for it. */
  running: AiAction | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
  onOpen: (tab: StepTab) => void;
  /** The step whose page is open beside the list. */
  selected?: StepTab | null;
}) {
  const styles = useStyles();
  return (
    <ol className={styles.list} aria-label="Hiring workflow">
      {steps.map((s) => {
        const ai = s.action?.kind === 'ai' ? s.action : null;
        const runningHere = !!ai && running === ai.action;
        // The job description and the criteria offer their AI action on their own page, beside this list.
        const offerHere = !!ai && (s.tab === 'market' || s.tab === 'queues');
        return (
          <li key={s.tab} className={mergeClasses(styles.row, selected === s.tab && styles.selected)} aria-label={s.title} aria-current={selected === s.tab ? 'step' : undefined}>
            <span
              className={mergeClasses(
                styles.mark,
                s.state === 'done' ? styles.check : styles.ring,
                s.state === 'ready' && styles.ringOn,
                s.state === 'waiting' && styles.ringWaiting,
              )}
              aria-hidden
            >
              {s.state === 'done' && <Checkmark16Filled />}
            </span>
            <div className={styles.text}>
              <button type="button" className={mergeClasses(styles.title, s.state === 'blocked' && styles.titleOff)} onClick={() => onOpen(s.tab)}>
                {s.title}
              </button>
              <span className={styles.summary}>
                {s.state === 'waiting' && <span className={styles.waiting}>Needs your review · </span>}
                {runningHere ? 'AI running…' : s.summary}
              </span>
              {offerHere && ai && (
                <Button className={styles.action} size="small" appearance="secondary" disabled={busy || running !== null} onClick={() => onRun(ai.action)} aria-label={ai.action}>
                  {runningHere ? <Spinner size="tiny" label="Running…" /> : ai.label}
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
