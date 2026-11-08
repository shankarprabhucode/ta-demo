import { Body1, Button, Caption1, Field, MessageBar, MessageBarBody, Select, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Dismiss16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { ActivityList } from '../components/ui/ActivityList';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { EvidenceItem } from '../components/ui/EvidenceItem';
import type { HomeData, TaOsData } from '../data/types';
import { BOARD_COLUMNS, buildBoard, type Board } from '../domain/board';
import { CANDIDATE_SORTS, candidateLines, scorecardStatus, sortCandidates, timeInQueue, type CandidateLine, type CandidateSort } from '../domain/candidates';
import { formatDue, formatWhen } from '../domain/format';
import { publishedKitVersion } from '../domain/work';

const useStyles = makeStyles({
  toolbar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  split: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '20px', alignItems: 'start' },
  splitOpen: { gridTemplateColumns: 'minmax(0, 1fr) minmax(360px, 460px)', '@media (max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)' } },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '10px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  selected: { backgroundColor: C.selectedRow },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  open: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    color: C.link,
    fontWeight: tokens.fontWeightSemibold,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { textDecoration: 'underline' },
  },
  detail: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  detailHead: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h2: { fontSize: '20px', lineHeight: '28px', fontWeight: tokens.fontWeightBold, margin: 0 },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    padding: '10px 0',
    borderTop: `1px solid ${C.divider}`,
    flexWrap: 'wrap',
    ':first-child': { borderTop: 'none' },
  },
  grow: { flex: '1 1 160px', minWidth: 0 },
  evidence: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  reason: { whiteSpace: 'pre-wrap' },
  muted: { color: C.muted },
  footer: { color: C.muted, fontSize: '13px' },
});

/**
 * Every candidate on one requisition, and one candidate's record: evidence, scorecards, outcome and activity.
 * Read only: queue moves happen in Screening and outcomes in Ratings.
 */
export function Candidates({
  data,
  requisitionId,
  reloadKey,
  initialCandidateId,
  onOpenScreening,
  onOpenRatings,
}: {
  data: TaOsData;
  requisitionId: string;
  reloadKey: number;
  initialCandidateId: string | null;
  onOpenScreening: (candidateId: string) => void;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [sort, setSort] = useState<CandidateSort>('Candidate ID');
  const [open, setOpen] = useState<string | null>(initialCandidateId);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadHome(requisitionId), data.loadBoard(requisitionId)])
      .then(([h, b]) => {
        if (cancelled) return;
        setHome(h);
        setBoard(buildBoard(b));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey]);

  const lines = useMemo(() => (home ? sortCandidates(candidateLines(home), sort) : []), [home, sort]);
  const chosen = lines.find((l) => l.id === open) ?? null;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!home && !error && <Spinner label="Loading candidates" />}
        {home && (
          <>
            <div className={styles.toolbar}>
              <Field label="Sort">
                <Select value={sort} onChange={(_, d) => setSort(d.value as CandidateSort)}>
                  {CANDIDATE_SORTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className={mergeClasses(styles.split, chosen ? styles.splitOpen : undefined)}>
              <section className={page.card} aria-label="Candidates">
                {lines.length === 0 ? (
                  <Body1 style={{ padding: '20px' }}>No candidates yet. Upload resumes in the back office, then run matching from Overview.</Body1>
                ) : (
                  <div className={styles.scroll}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          {['Candidate', 'Queue', 'In queue', 'Scorecards', 'Outcome', 'Latest activity'].map((h) => (
                            <th key={h} className={styles.th}>
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l) => (
                          <tr key={l.id} className={mergeClasses(open === l.id && styles.selected)} aria-label={l.code}>
                            <td className={styles.td}>
                              <button type="button" className={styles.open} aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)}>
                                {l.code}
                              </button>
                            </td>
                            <td className={styles.td}>
                              <QueueChip queue={l.queue} size="small" />
                            </td>
                            <td className={styles.td}>
                              <Caption1>{timeInQueue(l.since, now) ?? '—'}</Caption1>
                            </td>
                            <td className={styles.td}>
                              <Caption1>{scorecardStatus(l.cards)}</Caption1>
                            </td>
                            <td className={styles.td}>
                              {l.outcome ? <Chip kind="human" size="small">{l.outcome.action}</Chip> : <Caption1 className={styles.muted}>None yet</Caption1>}
                            </td>
                            <td className={styles.td}>
                              {l.latest ? (
                                <div className={styles.cell}>
                                  <Caption1>{l.latest.sentence}</Caption1>
                                  <Caption1 className={styles.muted}>{formatWhen(l.latest.at)}</Caption1>
                                </div>
                              ) : (
                                <Caption1 className={styles.muted}>—</Caption1>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              {chosen && (
                <CandidateRecord
                  line={chosen}
                  home={home}
                  board={board}
                  onClose={() => setOpen(null)}
                  onOpenScreening={() => onOpenScreening(chosen.id)}
                  onOpenRatings={onOpenRatings}
                />
              )}
            </div>
            <p className={styles.footer}>
              Candidates are shown by ID until the hiring manager records an outcome. Move candidates in Screening; record outcomes in Ratings.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function CandidateRecord({
  line,
  home,
  board,
  onClose,
  onOpenScreening,
  onOpenRatings,
}: {
  line: CandidateLine;
  home: HomeData;
  board: Board | null;
  onClose: () => void;
  onOpenScreening: () => void;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const screened = board ? BOARD_COLUMNS.flatMap((q) => board[q]).find((c) => c.id === line.id) : undefined;
  const published = publishedKitVersion(home);
  const log = useMemo(() => home.log.filter((l) => l.candidateId === line.id), [home, line.id]);
  const codes = { [line.id]: line.code };

  return (
    <div className={styles.detail} role="region" aria-label={`Candidate ${line.code}`}>
      <SectionCard
        title={
          <span className={styles.detailHead}>
            <span className={styles.h2}>{line.code}</span>
            <QueueChip queue={line.queue} />
          </span>
        }
        label={`${line.code} summary`}
        aside={<Button appearance="subtle" size="small" icon={<Dismiss16Regular />} aria-label="Close candidate" onClick={onClose} />}
      >
        <div className={styles.actions}>
          <Button appearance="secondary" onClick={onOpenScreening}>
            Open in Screening
          </Button>
          {line.queue === 'Interview' && (
            <Button appearance="secondary" onClick={onOpenRatings}>
              Open Ratings
            </Button>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Screening evidence">
        {!board && <Spinner size="tiny" label="Loading evidence" />}
        {screened && (
          <>
            {screened.evidenceVersionName && <Caption1 className={styles.muted}>{screened.evidenceVersionName}</Caption1>}
            {screened.triageReason && (
              <Text>
                <Text weight="semibold">Sorted into {screened.queue ?? 'Unscreened'}:</Text> {screened.triageReason}
              </Text>
            )}
            {screened.evidence.length === 0 ? (
              <Body1 className={styles.muted}>No evidence yet. Run matching for this requisition.</Body1>
            ) : (
              <div className={styles.evidence}>
                {screened.evidence.map((e) => (
                  <EvidenceItem key={e.criterionId ?? e.criterion} e={e} />
                ))}
              </div>
            )}
          </>
        )}
      </SectionCard>

      <SectionCard title="Scorecards">
        <Caption1 className={styles.muted}>Who is interviewing and whether their scorecard is in. Ratings are in Ratings, side by side.</Caption1>
        {line.cards.length === 0 ? (
          <Body1 className={styles.muted}>No interviewers assigned.</Body1>
        ) : (
          <ul className={styles.list}>
            {line.cards.map((c) => (
              <li key={c.id} className={styles.item}>
                <Text className={styles.grow}>{(c.interviewerId && home.users[c.interviewerId]) || 'Interviewer not set'}</Text>
                <Caption1 className={styles.muted}>Kit v{c.kitVersion ?? '?'}</Caption1>
                {published !== null && c.kitVersion !== null && c.kitVersion !== published && (
                  <Chip kind="partly" size="small">
                    Older kit
                  </Chip>
                )}
                {c.submitted ? (
                  <Chip kind="human" size="small">
                    Submitted
                  </Chip>
                ) : (
                  <Chip kind="onTime" size="small">
                    {c.dueAt ? `Due ${formatDue(c.dueAt)}` : 'No due date'}
                  </Chip>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Outcome">
        {line.outcome ? (
          <>
            <Text>
              <Text weight="semibold">{line.outcome.action}</Text>, recorded by {line.outcome.by ?? 'the system'} · {formatWhen(line.outcome.at)}
            </Text>
            {line.outcome.reason ? (
              <Text className={styles.reason}>{line.outcome.reason}</Text>
            ) : (
              <Chip kind="partly" size="small">
                No reason recorded
              </Chip>
            )}
          </>
        ) : (
          <Body1 className={styles.muted}>No outcome yet. The hiring manager records it in Ratings once every scorecard is in.</Body1>
        )}
      </SectionCard>

      <SectionCard title="Activity">
        <ActivityList log={log} users={home.users} codes={codes} />
      </SectionCard>
    </div>
  );
}
