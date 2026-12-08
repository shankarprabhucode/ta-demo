import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { PersonAdd20Regular } from '@fluentui/react-icons';
import { COLUMN_NOTE, PIPELINE_COLUMNS, type PipelineColumn, type PipelineItem } from '../../domain/pipeline';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { NextStepBanner } from '../ui/NextStepBanner';
import { PipelineCard } from '../ui/PipelineCard';

const useStyles = makeStyles({
  top: { display: 'flex', flexWrap: 'wrap', gap: '10px 20px', alignItems: 'center', justifyContent: 'space-between' },
  note: { fontSize: T.type.meta, color: T.color.muted, flex: '1 1 320px' },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  legend: { fontSize: T.type.label, color: T.color.muted, display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' },
  key: { display: 'inline-flex', alignItems: 'center', gap: '6px' },
  bar: { width: '18px', height: '8px', borderRadius: '3px', boxSizing: 'border-box', display: 'inline-block' },
  met: { backgroundColor: T.color.matchBar.met },
  partly: { backgroundColor: T.color.matchBar.partly },
  unclear: { backgroundColor: T.color.surface, border: `1.5px solid ${T.color.matchBar.unclearOutline}` },
  columns: { display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'flex-start' },
  column: { flex: '1 1 260px', minWidth: 0, backgroundColor: T.color.boardColumn, borderRadius: T.radius.card, padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', minHeight: '120px' },
  head: { padding: '4px 6px 2px' },
  headRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' },
  h2: { margin: 0, fontSize: '15px', lineHeight: '21px', fontWeight: 700 },
  count: { fontWeight: 700, color: T.color.muted },
  colNote: { fontSize: T.type.label, color: T.color.muted, marginTop: '2px' },
  cards: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' },
  none: { fontSize: T.type.meta, color: T.color.muted, padding: '8px 6px' },
  empty: { backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, padding: '40px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px' },
  emptyIcon: { color: T.color.accent, fontSize: '40px', display: 'flex' },
  emptyTitle: { margin: '6px 0 0', fontSize: '18px', fontWeight: 700 },
  emptyText: { color: T.color.muted, maxWidth: '460px' },
  foot: { fontSize: T.type.meta, color: T.color.muted },
});

const NOBODY: Record<PipelineColumn, string> = {
  New: 'Nobody waiting here.',
  'Recruiter screen': 'Nobody to screen. A candidate lands here once the AI match has run.',
  Interview: 'Nobody yet. A candidate lands here when the recruiter moves them to Interview.',
  Outcome: 'Nobody yet. A candidate lands here when the hiring manager records Proceed, Hold or Do not proceed.',
};

/**
 * The candidate pipeline for one requisition (designs C and W): New, Recruiter screen, Interview and Outcome over the
 * existing queues, one card per application with its one next action. The watchlist check and the AI match sort and
 * flag; people make every move.
 */
export function PipelineBoard({
  board,
  criteriaNote,
  briefReady,
  match,
  busy,
  onRunMatch,
  onOpen,
  onAction,
  onAdd,
  onInbox,
  onBrief,
}: {
  board: Record<PipelineColumn, PipelineItem[]>;
  /** "criteria v11", or null while no criteria are locked. */
  criteriaNote: string | null;
  /** The criteria are locked, so the AI match can run. */
  briefReady: boolean;
  /**
   * The AI match: how many wait for it, how many of those have just arrived and are matched by themselves (ADR 0022), and
   * whether a person can start it now (`blocked` says why not; `running` while it runs).
   */
  match: { waiting: number; arriving: number; running: boolean; blocked: string | null };
  busy: boolean;
  onRunMatch: () => void;
  onOpen: (item: PipelineItem) => void;
  onAction: (item: PipelineItem) => void;
  onAdd: () => void;
  onInbox: () => void;
  onBrief: () => void;
}) {
  const styles = useStyles();
  const total = PIPELINE_COLUMNS.reduce((n, c) => n + board[c].length, 0);
  // Everyone waiting has just arrived: the match is on its way by itself, so there is no button. One who has waited
  // longer brings Run AI match back for all of them.
  const auto = !match.running && match.waiting > 0 && match.arriving === match.waiting;
  return (
    <>
      {!briefReady && (
        <NextStepBanner tone="warning" title="Finish the brief before candidates can be matched" detail="The AI match needs locked criteria. Candidates you add now wait in New until then.">
          <Button appearance="primary" onClick={onBrief}>
            Go to the brief
          </Button>
        </NextStepBanner>
      )}
      {briefReady && auto && (
        <NextStepBanner
          label="AI match"
          title={`${match.arriving} new ${match.arriving === 1 ? 'candidate is' : 'candidates are'} being read and matched to the criteria.`}
          detail="This runs by itself when a resume arrives. Each card moves to Recruiter screen when its match is done; nothing to press."
        />
      )}
      {briefReady && !auto && (match.waiting > 0 || match.running) && (
        <NextStepBanner
          label="AI match"
          title={match.running ? 'The AI match is running.' : `${match.waiting} new ${match.waiting === 1 ? 'candidate has' : 'candidates have'} not been matched to the criteria yet.`}
          detail={match.running ? 'Cards move to Recruiter screen as each resume is matched. This page updates when it is done.' : (match.blocked ?? 'It sorts each resume against the must-haves. It moves nobody on its own.')}
        >
          <Button appearance="primary" disabled={busy || match.running || !!match.blocked} onClick={onRunMatch} aria-label="Run matching">
            {match.running ? 'Running…' : 'Run AI match'}
          </Button>
        </NextStepBanner>
      )}
      <div className={styles.top}>
        <div className={styles.note}>
          Every resume is checked against the watchlists{criteriaNote ? ` and matched to ${criteriaNote}` : ''}. People make every move.
        </div>
        <div className={styles.legend} aria-hidden>
          Must-haves:
          <span className={styles.key}>
            <span className={mergeClasses(styles.bar, styles.met)} />
            Met
          </span>
          <span className={styles.key}>
            <span className={mergeClasses(styles.bar, styles.partly)} />
            Partly
          </span>
          <span className={styles.key}>
            <span className={mergeClasses(styles.bar, styles.unclear)} />
            Unclear
          </span>
        </div>
        <div className={styles.actions}>
          <Button onClick={onInbox}>From inbox</Button>
          <Button appearance={total === 0 ? 'secondary' : 'primary'} onClick={onAdd}>
            Add candidate
          </Button>
        </div>
      </div>
      <div className={styles.columns}>
        {PIPELINE_COLUMNS.map((c) => (
          <section key={c} className={styles.column} aria-label={c}>
            <div className={styles.head}>
              <div className={styles.headRow}>
                <h2 className={styles.h2}>{c}</h2>
                <span className={styles.count}>{board[c].length}</span>
              </div>
              <div className={styles.colNote}>{COLUMN_NOTE[c]}</div>
            </div>
            {board[c].length > 0 ? (
              <ul className={styles.cards}>
                {board[c].map((k) => (
                  <PipelineCard
                    key={k.id}
                    code={k.code}
                    watchlist={k.watchlist}
                    band={k.band}
                    bars={k.bars}
                    summary={k.summary}
                    sub={k.sub}
                    action={k.action ? { label: k.action.label, primary: k.action.primary, onClick: () => onAction(k) } : null}
                    onOpen={() => onOpen(k)}
                  />
                ))}
              </ul>
            ) : (
              total > 0 && <div className={styles.none}>{NOBODY[c]}</div>
            )}
          </section>
        ))}
      </div>
      {total === 0 ? (
        <section className={styles.empty} aria-label="No candidates yet">
          <span className={styles.emptyIcon} aria-hidden>
            <PersonAdd20Regular fontSize={40} />
          </span>
          <h2 className={styles.emptyTitle}>No candidates yet</h2>
          <div className={styles.emptyText}>
            They arrive two ways: an emailed application that matches this requisition, or a resume you add by hand. Each one is checked against the watchlists and
            matched to the criteria.
          </div>
          <div className={styles.actions}>
            <Button onClick={onInbox}>Check the inbox</Button>
            <Button appearance="primary" onClick={onAdd}>
              Add candidate
            </Button>
          </div>
        </section>
      ) : (
        <div className={styles.foot}>Candidates are shown by ID, so decisions rest on evidence against the locked criteria only.</div>
      )}
    </>
  );
}
