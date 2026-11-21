import { Button, Caption1, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import type { AiAction, ArtifactVersion, HomeData } from '../../data/types';
import { formatWhen } from '../../domain/format';
import { queueCounts, type AiActionState } from '../../domain/home';
import { publishedKitVersion } from '../../domain/work';
import { Chip, QueueChip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  action: { width: '220px' },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  muted: { color: C.muted },
  off: { color: '#767676' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  step: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontWeight: tokens.fontWeightSemibold,
    color: C.link,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { textDecoration: 'underline' },
  },
});

type Tab = 'jd' | 'criteria' | 'market' | 'kit' | 'queues';
const DECIDED: Record<string, string> = { jd: 'Approved', criteria: 'Locked', market: 'Acknowledged', kit: 'Published' };
const WAITING: Record<string, string> = { jd: 'Awaiting approval', criteria: 'Awaiting lock', market: 'Awaiting acknowledgement', kit: 'Awaiting publish' };

/** Why an AI action cannot run, without the "Not available ·" lead: the column already says it is the AI action. */
const reason = (context: string) => {
  const text = context.replace(/^Not available · /, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/**
 * One row per step of the hiring workflow, in the order a requisition needs them: what the AI drafted, what a person
 * decided, whether it is live, and the AI action that drafts the next version. AI drafts; nothing goes live without the
 * human decision.
 */
export function HiringWorkflow({
  home,
  leftOut,
  ai,
  running,
  busy,
  onRun,
  onOpen,
}: {
  home: HomeData;
  leftOut: string[];
  ai: AiActionState[];
  /** The AI action running now, if any; every Run waits for it. */
  running: AiAction | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
  onOpen: (tab: Tab) => void;
}) {
  const styles = useStyles();
  const name = (id: string | null) => (id && home.users[id]) || null;
  const kit = publishedKitVersion(home);
  const olderKit = kit === null ? 0 : home.cards.filter((c) => !c.submitted && c.kitVersion !== null && c.kitVersion < kit).length;
  const counts = queueCounts(home.applications).filter((q) => q.count > 0);
  const screened = home.applications.filter((c) => c.queue && c.queue !== 'Unscreened').length;
  const moved = home.applications.filter((c) => c.queue === 'Interview' || c.queue === 'Hold').length;

  const actionCell = (action: AiAction) => {
    const a = ai.find((x) => x.action === action);
    if (!a) return null;
    return (
      <div className={styles.cell}>
        {a.available ? (
          <Button
            size="small"
            appearance={a.primary ? 'primary' : 'secondary'}
            disabled={busy || running !== null}
            onClick={() => onRun(action)}
            aria-label={action}
          >
            {running === action ? <Spinner size="tiny" label="Running…" /> : action}
          </Button>
        ) : (
          <Caption1 className={styles.off}>{reason(a.context)}</Caption1>
        )}
        {a.available && running !== action && <Caption1 className={styles.muted}>{a.context}</Caption1>}
      </div>
    );
  };

  const stepCell = (tab: Tab, title: string, version: string) => (
    <td className={styles.td}>
      <div className={styles.cell}>
        <button type="button" className={styles.step} onClick={() => onOpen(tab)}>
          {title}
        </button>
        <Caption1 className={styles.muted}>{version}</Caption1>
      </div>
    </td>
  );

  const row = (tab: Tab, title: string, action: AiAction, a: ArtifactVersion | null, run: string, runNote: string | null, state: ReactNode, notes?: string | null) => (
    <tr key={tab}>
      {stepCell(tab, title, a ? `v${a.version}` : 'Not started')}
      <td className={styles.td}>
        {a ? (
          <div className={styles.cell}>
            {tab === 'jd' && a.version === 1 ? <Chip kind="neutral">Intake</Chip> : <Chip kind="aiDraft">AI draft</Chip>}
            <Caption1 className={styles.muted}>{[run, a.createdAt && formatWhen(a.createdAt), runNote].filter(Boolean).join(' · ')}</Caption1>
          </div>
        ) : (
          <Caption1 className={styles.muted}>Not drafted yet</Caption1>
        )}
      </td>
      <td className={styles.td}>
        {a ? (
          <div className={styles.cell}>
            {a.status === DECIDED[tab] ? (
              <Chip kind="human">{a.status}</Chip>
            ) : a.status === 'Proposed' ? (
              <Chip kind="partly">{WAITING[tab]}</Chip>
            ) : (
              <Chip kind="neutral">{a.status ?? 'No status'}</Chip>
            )}
            {(a.decidedById || a.decidedAt) && (
              <Caption1 className={styles.muted}>{[name(a.decidedById), a.decidedAt && formatWhen(a.decidedAt)].filter(Boolean).join(' · ')}</Caption1>
            )}
            {notes && <Caption1 className={styles.muted}>{notes}</Caption1>}
          </div>
        ) : (
          <Caption1 className={styles.muted}>—</Caption1>
        )}
      </td>
      <td className={styles.td}>{state}</td>
      <td className={mergeClasses(styles.td, styles.action)}>{actionCell(action)}</td>
    </tr>
  );
  const live = (a: ArtifactVersion | null, tab: string) => (a?.status === DECIDED[tab] ? <Chip kind="met">Live</Chip> : <Caption1 className={styles.muted}>Not live</Caption1>);

  return (
    <div className={styles.scroll}>
      <table className={styles.table} aria-label="Hiring workflow">
        <thead>
          <tr>
            {['Step', 'AI draft', 'Human decision', 'State', 'AI action'].map((h) => (
              <th key={h} className={styles.th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row(
            'criteria',
            'Criteria',
            'Extract criteria',
            home.criteria,
            'Extract criteria',
            null,
            live(home.criteria, 'criteria'),
            leftOut.length ? `${leftOut.length} left out of the lock: ${leftOut.map((t) => `"${t}"`).join(', ')}` : null,
          )}
          {row('jd', 'Job description', 'Optimize JD', home.jd, home.jd && home.jd.version > 1 ? 'Optimize JD' : 'Original JD', null, live(home.jd, 'jd'))}
          {row(
            'market',
            'Market brief',
            'Build market brief',
            home.brief,
            'Market brief',
            'role, level, location and criterion names only',
            home.brief?.status === 'Acknowledged' ? <Chip kind="neutral">Advisory</Chip> : <Caption1 className={styles.muted}>Not acknowledged</Caption1>,
          )}
          <tr>
            {stepCell('queues', 'Screening', `${home.applications.length} candidate${home.applications.length === 1 ? '' : 's'}`)}
            <td className={styles.td}>
              <div className={styles.cell}>
                <Chip kind="aiDraft">AI sorted</Chip>
                <Caption1 className={styles.muted}>
                  Run matching · {screened} of {home.applications.length} matched
                </Caption1>
              </div>
            </td>
            <td className={styles.td}>
              <div className={styles.cell}>{moved > 0 ? <Chip kind="human">{moved} moved by people</Chip> : <Chip kind="partly">No one moved yet</Chip>}</div>
            </td>
            <td className={styles.td}>
              <div className={styles.chips}>
                {counts.map((q) => (
                  <QueueChip key={q.queue} queue={q.queue} count={q.count} size="small" />
                ))}
                {counts.length === 0 && <Caption1 className={styles.muted}>No candidates</Caption1>}
              </div>
            </td>
            <td className={mergeClasses(styles.td, styles.action)}>{actionCell('Run matching')}</td>
          </tr>
          {row(
            'kit',
            'Interview kit',
            'Build interview kit',
            home.kit,
            'Interview kit',
            home.criteria ? `from criteria v${home.criteria.version}` : null,
            olderKit > 0 ? <Chip kind="partly">{olderKit} interviewer{olderKit === 1 ? '' : 's'} on an older kit</Chip> : live(home.kit, 'kit'),
          )}
        </tbody>
      </table>
    </div>
  );
}
