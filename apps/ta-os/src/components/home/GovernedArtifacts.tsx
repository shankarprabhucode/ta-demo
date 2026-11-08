import { Button, Caption1, Text, makeStyles, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import type { ArtifactVersion, HomeData } from '../../data/types';
import { formatWhen } from '../../domain/format';
import { queueCounts } from '../../domain/home';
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
  },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  muted: { color: C.muted },
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
});

type Tab = 'jd' | 'criteria' | 'market' | 'kit' | 'queues';
const DECIDED: Record<string, string> = { jd: 'Approved', criteria: 'Locked', market: 'Acknowledged', kit: 'Published' };
const WAITING: Record<string, string> = { jd: 'Awaiting approval', criteria: 'Awaiting lock', market: 'Awaiting acknowledgement', kit: 'Awaiting publish' };

/** The governance story: every artifact was drafted by AI and decided by a person, with names and times. */
export function GovernedArtifacts({ home, leftOut, onOpen }: { home: HomeData; leftOut: string[]; onOpen: (tab: Tab) => void }) {
  const styles = useStyles();
  const name = (id: string | null) => (id && home.users[id]) || null;
  const kit = publishedKitVersion(home);
  const olderKit = kit === null ? 0 : home.cards.filter((c) => !c.submitted && c.kitVersion !== null && c.kitVersion < kit).length;
  const counts = queueCounts(home.applications).filter((q) => q.count > 0);
  const screened = home.applications.filter((c) => c.queue && c.queue !== 'Unscreened').length;
  const moved = home.applications.filter((c) => c.queue === 'Interview' || c.queue === 'Hold').length;

  const row = (tab: Tab, title: string, a: ArtifactVersion | null, run: string, runNote: string | null, state: ReactNode, notes?: string | null) => (
    <tr key={tab}>
      <td className={styles.td}>
        <Text weight="semibold">{title}</Text>
      </td>
      <td className={styles.td}>{a ? `v${a.version}` : '—'}</td>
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
        {a && (
          <div className={styles.cell}>
            {a.status === DECIDED[tab] ? <Chip kind="human">{a.status}</Chip> : a.status === 'Proposed' ? <Chip kind="partly">{WAITING[tab]}</Chip> : <Chip kind="neutral">{a.status ?? 'No status'}</Chip>}
            {(a.decidedById || a.decidedAt) && (
              <Caption1 className={styles.muted}>{[name(a.decidedById), a.decidedAt && formatWhen(a.decidedAt)].filter(Boolean).join(' · ')}</Caption1>
            )}
            {notes && <Caption1 className={styles.muted}>{notes}</Caption1>}
          </div>
        )}
      </td>
      <td className={styles.td}>{state}</td>
      <td className={styles.td}>
        <Button size="small" appearance="transparent" onClick={() => onOpen(tab)} aria-label={`Open ${title}`}>
          Open
        </Button>
      </td>
    </tr>
  );
  const live = (a: ArtifactVersion | null, tab: string) => (a?.status === DECIDED[tab] ? <Chip kind="met">Live</Chip> : <Caption1 className={styles.muted}>Not live</Caption1>);

  return (
    <div className={styles.scroll}>
      <table className={styles.table} aria-label="Governed artifacts">
        <thead>
          <tr>
            {['Artifact', 'Version', 'AI draft', 'Human decision', 'State', ''].map((h, i) => (
              <th key={i} className={styles.th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row('jd', 'Job description', home.jd, home.jd && home.jd.version > 1 ? 'Optimize JD' : 'Original JD', null, live(home.jd, 'jd'))}
          {row(
            'criteria',
            'Criteria',
            home.criteria,
            'Extract criteria',
            null,
            live(home.criteria, 'criteria'),
            leftOut.length ? `${leftOut.length} left out of the lock: ${leftOut.map((t) => `"${t}"`).join(', ')}` : null,
          )}
          {row('market', 'Market brief', home.brief, 'Market brief', 'role, level, location and criterion names only', home.brief?.status === 'Acknowledged' ? <Chip kind="neutral">Advisory</Chip> : <Caption1 className={styles.muted}>Not acknowledged</Caption1>)}
          {row(
            'kit',
            'Interview kit',
            home.kit,
            'Interview kit',
            home.criteria ? `from criteria v${home.criteria.version}` : null,
            olderKit > 0 ? <Chip kind="partly">{olderKit} interviewer{olderKit === 1 ? '' : 's'} on an older kit</Chip> : live(home.kit, 'kit'),
          )}
          <tr>
            <td className={styles.td}>
              <Text weight="semibold">Screening</Text>
            </td>
            <td className={styles.td}>—</td>
            <td className={styles.td}>
              <div className={styles.cell}>
                <Chip kind="aiDraft">AI sorted</Chip>
                <Caption1 className={styles.muted}>Run matching · {screened} of {home.applications.length} candidates matched</Caption1>
              </div>
            </td>
            <td className={styles.td}>
              <div className={styles.cell}>
                {moved > 0 ? <Chip kind="human">{moved} moved by people</Chip> : <Chip kind="partly">No one moved yet</Chip>}
              </div>
            </td>
            <td className={styles.td}>
              <div className={styles.chips}>
                {counts.map((q) => (
                  <QueueChip key={q.queue} queue={q.queue} count={q.count} size="small" />
                ))}
              </div>
            </td>
            <td className={styles.td}>
              <Button size="small" appearance="transparent" onClick={() => onOpen('queues')} aria-label="Open Screening">
                Open
              </Button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
