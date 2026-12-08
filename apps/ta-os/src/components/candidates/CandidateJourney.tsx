import { makeStyles, mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import type { HomeData, InterviewRow, WatchlistFlag } from '../../data/types';
import type { BoardApplication } from '../../domain/board';
import { timeInQueue, type ApplicationLine } from '../../domain/candidates';
import { formatDay, formatWhen, plural } from '../../domain/format';
import { columnOf, outcomeWord, watchlistChip } from '../../domain/pipeline';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip, VerdictChip, type ChipKind } from '../ui/Chip';

const useStyles = makeStyles({
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  steps: { flex: '999 1 560px', minWidth: 0, listStyle: 'none', margin: 0, padding: 0 },
  step: { display: 'grid', gridTemplateColumns: '32px minmax(0, 1fr)', gap: '16px' },
  railCol: { display: 'flex', flexDirection: 'column' },
  dot: { width: '32px', height: '32px', borderRadius: '50%', backgroundColor: T.color.accent, color: '#FFFFFF', fontWeight: 700, fontSize: T.type.meta, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  dotOff: { backgroundColor: T.color.status.neutral.bg, color: T.color.status.neutral.text },
  rail: { width: '2px', flex: 1, backgroundColor: '#D5D8EE', margin: '4px auto 0' },
  box: { padding: '16px 20px', marginBottom: '14px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card },
  boxNext: { border: `1px solid ${T.color.accentPanelBorder}`, backgroundColor: T.color.accentPanel },
  head: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' },
  title: { margin: 0, fontSize: T.type.sectionHeading, fontWeight: 700 },
  text: { fontSize: T.type.meta, color: T.color.muted, margin: '6px 0 0' },
  crit: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between', padding: '9px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta },
  critText: { flex: '1 1 260px' },
  critRight: { display: 'inline-flex', gap: '10px', alignItems: 'center' },
  list: { listStyle: 'none', margin: '10px 0 0', padding: 0 },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
  aside: { flex: '1 1 280px' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '9px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta, margin: 0 },
  k: { color: T.color.muted },
  v: { margin: 0, fontWeight: 600, textAlign: 'right' },
  note: { fontSize: T.type.label, color: T.color.muted, margin: '12px 0 8px' },
});

/** The page a step opens: the AI's evidence, the recruiter screen, the outcome, or the watchlist match. */
export type JourneyOpen = 'evidence' | 'screen' | 'outcome' | 'watchlist';

function Step({ n, last, done, next, title, chip, children }: { n: number; last?: boolean; done: boolean; next?: boolean; title: string; chip: { kind: ChipKind; text: string }; children: ReactNode }) {
  const styles = useStyles();
  return (
    <li className={styles.step} aria-label={`Step ${n}: ${title}, ${chip.text}`} aria-current={next ? 'step' : undefined}>
      <div className={styles.railCol}>
        <span className={mergeClasses(styles.dot, !done && !next && styles.dotOff)} aria-hidden>
          {n}
        </span>
        {!last && <span className={styles.rail} aria-hidden />}
      </div>
      <div className={mergeClasses(styles.box, next && styles.boxNext)}>
        <div className={styles.head}>
          <h3 className={styles.title}>{title}</h3>
          <Chip kind={chip.kind}>{chip.text}</Chip>
        </div>
        {children}
      </div>
    </li>
  );
}

/**
 * One candidate's journey on one requisition (design D): received, watchlist check, AI match, recruiter screen,
 * interview, outcome. Each step says where it stands; the one that is next is marked and offers its action. The AI
 * sorts and flags; a person makes every move, with a name and a reason in the activity log.
 */
export function CandidateJourney({
  line,
  home,
  screened,
  flag,
  interviews,
  now,
  interviewStep,
  onOpen,
  onOpenBrief,
  onOpenActivity,
  match,
  busy,
  onRunMatch,
}: {
  line: ApplicationLine;
  home: HomeData;
  /** The application with its current evidence, once the AI match has run. */
  screened: BoardApplication | null;
  flag: WatchlistFlag | null;
  interviews: InterviewRow[];
  now: Date;
  /** The scheduling part of step 5, shown once the candidate is in Interview. */
  interviewStep: ReactNode;
  onOpen: (what: JourneyOpen) => void;
  onOpenBrief: () => void;
  onOpenActivity: () => void;
  /** The requisition's AI match: running, or why it cannot run yet (criteria not locked). */
  /** `arriving`: this candidate has just been added and is matched by itself (ADR 0022). */
  match: { running: boolean; blocked: string | null; arriving: boolean };
  busy: boolean;
  onRunMatch: () => void;
}) {
  const styles = useStyles();
  const column = columnOf(line.queue, !!line.outcome);
  const watch = watchlistChip(flag);
  const hit = !!flag && flag.status !== null && flag.status !== 'Clear';
  const undecided = hit && !flag?.decision;
  const must = (screened?.evidence ?? []).filter((e) => e.mustHave);
  const count = (v: string) => must.filter((e) => e.verdict === v).length;
  const matchText = must.length === 0 ? 'Not run yet' : count('Unclear') > 0 ? `${count('Unclear')} unclear` : count('Partly met') > 0 ? `${count('Partly met')} partly met` : 'All met';
  const mustSummary = must.length === 0 ? 'Not matched yet' : [[count('Met'), 'met'], [count('Partly met'), 'partly'], [count('Unclear'), 'unclear']].filter(([n]) => (n as number) > 0).map(([n, w]) => `${n} ${w}`).join(' · ');
  // The recruiter's move, from the activity log: who, when and the reason they gave.
  const moves = home.log.filter((l) => l.applicationId === line.id && l.kind === 'Transition' && (l.action === 'MoveToInterview' || l.action === 'PutOnHold')).sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''));
  const move = moves[0] ?? null;
  const who = (id: string | null) => (id && home.users[id]) || 'Someone';
  const live = interviews.filter((v) => v.applicationId === line.id && v.status !== 'Cancelled');
  const fedBack = live.filter((v) => v.status === 'Feedback submitted').length;
  const recruiter = line.recruiterId ? (home.users[line.recruiterId] ?? null) : null;
  const next: 'watchlist' | 'match' | 'screen' | 'interview' | 'outcome' | null = line.outcome
    ? null
    : undecided
      ? 'watchlist'
      : column === 'New'
        ? 'match'
        : column === 'Recruiter screen'
          ? 'screen'
          : live.length === 0 || fedBack < live.length
            ? 'interview'
            : 'outcome';

  return (
    <div className={styles.columns}>
      <ol className={styles.steps} aria-label="Candidate journey">
        <Step n={1} done title="Received" chip={{ kind: 'met', text: 'Done' }}>
          <p className={styles.text}>Application on file{line.since && column === 'New' ? ` since ${formatDay(line.since)}` : ''}. Candidates arrive from the watched inbox or are added by hand.</p>
        </Step>
        <Step n={2} done={!!flag && flag.status !== null && !undecided} next={next === 'watchlist'} title="Watchlist check" chip={watch ?? { kind: 'neutral', text: 'Not checked' }}>
          <p className={styles.text}>
            {!flag || flag.status === null
              ? 'The resume has not been checked yet: it is checked as soon as it has been read.'
              : !hit
                ? 'No employer or university on the watchlists appears in the resume.'
                : flag.decision
                  ? `${flag.decidedBy ?? 'Someone'} ${flag.decision === 'Cleared' ? 'cleared' : 'confirmed'} the match${flag.decidedAt ? ` on ${formatDay(flag.decidedAt)}` : ''}. Reason given: “${flag.reason ?? ''}”.${flag.decision === 'Confirmed' ? ' A confirmed match cannot be moved to Interview.' : ''}`
                  : `${plural(flag.hits.length, 'watchlist entry appears', 'watchlist entries appear')} in the resume.`}{' '}
            A hit is only a flag: a person clears or confirms it, and nobody is rejected by the check.
          </p>
          {hit && (
            <div className={styles.actions}>
              <Button appearance={undecided ? 'primary' : 'secondary'} compact onClick={() => onOpen('watchlist')}>
                {undecided ? 'Review match' : 'See the match'}
              </Button>
            </div>
          )}
        </Step>
        <Step n={3} done={must.length > 0} next={next === 'match'} title={`AI match${home.criteria ? ` against criteria v${home.criteria.version}` : ''}`} chip={{ kind: must.length === 0 ? 'neutral' : count('Unclear') > 0 ? 'unclear' : count('Partly met') > 0 ? 'partly' : 'met', text: matchText }}>
          {must.length === 0 ? (
            <>
              <p className={styles.text}>
                {match.running
                  ? 'The AI match is running. This resume is matched in a few minutes; the result appears here when it is done.'
                  : match.arriving && !match.blocked
                    ? 'The resume is being read and matched to the criteria. This runs by itself; the result appears here when it is done.'
                    : (match.blocked ?? 'The AI match has not run for this resume yet. It runs for every candidate here who is not matched yet. It sorts; it moves nobody.')}
              </p>
              {!(match.arriving && !match.running && !match.blocked) && (
                <div className={styles.actions}>
                  <Button appearance="primary" compact disabled={busy || match.running || !!match.blocked} onClick={onRunMatch}>
                    {match.running ? 'Running…' : 'Run AI match'}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <ul className={styles.list} aria-label="Must-haves">
              {must.map((e) => (
                <li key={e.criterionId ?? e.criterion} className={styles.crit}>
                  <span className={styles.critText}>{e.criterion}</span>
                  <span className={styles.critRight}>
                    <VerdictChip verdict={e.verdict} size="small" />
                    <button type="button" className={styles.link} onClick={() => onOpen('evidence')} aria-label={`Why: ${e.criterion}`}>
                      Why
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Step>
        <Step
          n={4}
          done={column === 'Interview' || column === 'Outcome'}
          next={next === 'screen'}
          title="Recruiter screen"
          chip={column === 'Interview' || column === 'Outcome' ? { kind: 'met', text: 'Moved to interview' } : line.queue === 'Hold' ? { kind: 'partly', text: 'On hold' } : next === 'screen' ? { kind: 'info', text: 'Your next step' } : { kind: 'neutral', text: 'Not yet' }}
        >
          <p className={styles.text}>
            {move
              ? `${who(move.actorId)} ${move.action === 'PutOnHold' ? 'put this candidate on hold' : 'moved this candidate to Interview'} on ${formatWhen(move.occurredAt)}. Reason given: “${move.comment ?? ''}”.`
              : column === 'Recruiter screen'
                ? 'The recruiter asks the screening questions and decides: move to interview, or hold, with a reason.'
                : column === 'New'
                  ? 'Comes after the AI match.'
                  : 'This candidate was moved to Interview.'}
          </p>
          {column === 'Recruiter screen' && (
            <div className={styles.actions}>
              <Button appearance={next === 'screen' ? 'primary' : 'secondary'} compact onClick={() => onOpen('screen')}>
                {line.queue === 'Hold' ? 'Review the hold' : 'Screen'}
              </Button>
            </div>
          )}
        </Step>
        <Step
          n={5}
          done={live.length > 0 && fedBack === live.length}
          next={next === 'interview'}
          title="Interview"
          chip={column !== 'Interview' && column !== 'Outcome' ? { kind: 'neutral', text: 'Not yet' } : live.length === 0 ? { kind: 'info', text: 'Your next step' } : { kind: fedBack === live.length ? 'met' : 'partly', text: `${fedBack} of ${live.length} ${live.length === 1 ? 'scorecard' : 'scorecards'} in` }}
        >
          {column !== 'Interview' && column !== 'Outcome' ? (
            <p className={styles.text}>Once the recruiter moves the candidate to Interview: a date, a time and an interviewer.</p>
          ) : (
            interviewStep
          )}
        </Step>
        <Step
          n={6}
          last
          done={!!line.outcome}
          next={next === 'outcome'}
          title="Outcome"
          chip={line.outcome ? { kind: 'human', text: outcomeWord(line.outcome.action) } : next === 'outcome' ? { kind: 'info', text: 'Ready for the outcome' } : { kind: 'neutral', text: live.length > 0 ? 'Waiting for the scorecard' : 'Not yet' }}
        >
          <p className={styles.text}>
            {line.outcome
              ? `${line.outcome.by ?? 'Someone'} recorded ${outcomeWord(line.outcome.action)}${line.outcome.at ? ` on ${formatDay(line.outcome.at)}` : ''}.${line.outcome.reason ? ` Reason given: “${line.outcome.reason}”.` : ''}`
              : 'Once the scorecard is in, the hiring manager records Proceed, Hold or Do not proceed with a reason.'}
          </p>
          {next !== 'outcome' && (line.outcome || fedBack > 0) && (
            <div className={styles.actions}>
              <Button compact onClick={() => onOpen('outcome')}>
                {line.outcome ? 'See the scorecards' : 'Record outcome'}
              </Button>
            </div>
          )}
          {next === 'outcome' && (
            <div className={styles.actions}>
              <Button compact appearance="primary" onClick={() => onOpen('outcome')}>
                Record outcome
              </Button>
            </div>
          )}
        </Step>
      </ol>
      <Card title="At a glance" padded className={styles.aside}>
        <dl>
          <div className={styles.kv}>
            <dt className={styles.k}>Requisition</dt>
            <dd className={styles.v}>
              <button type="button" className={styles.link} onClick={onOpenBrief}>
                {home.requisition.code}
              </button>
            </dd>
          </div>
          <div className={styles.kv}>
            <dt className={styles.k}>Stage</dt>
            <dd className={styles.v}>{[line.queue === 'Hold' && column !== 'Outcome' ? 'On hold' : column, timeInQueue(line.since, now)].filter(Boolean).join(' · ')}</dd>
          </div>
          <div className={styles.kv}>
            <dt className={styles.k}>Watchlist</dt>
            <dd className={styles.v}>{(watch?.text ?? 'Not checked').replace(/^Watchlist /, '').replace(/^./, (c) => c.toUpperCase())}</dd>
          </div>
          <div className={styles.kv}>
            <dt className={styles.k}>Must-haves</dt>
            <dd className={styles.v}>{mustSummary}</dd>
          </div>
          <div className={styles.kv}>
            <dt className={styles.k}>Interviewers</dt>
            <dd className={styles.v}>{live.length === 0 ? 'None yet' : [...new Set(live.map((v) => who(v.interviewerId)))].join(', ')}</dd>
          </div>
          <div className={styles.kv}>
            <dt className={styles.k}>Recruiter</dt>
            <dd className={styles.v}>{recruiter ?? 'Not assigned'}</dd>
          </div>
        </dl>
        <p className={styles.note}>Every move is written to the activity log with a name and a reason.</p>
        <button type="button" className={styles.link} onClick={onOpenActivity}>
          View activity
        </button>
      </Card>
    </div>
  );
}
