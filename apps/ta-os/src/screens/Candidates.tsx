import { Body1, Button, Caption1, Field, MessageBar, MessageBarBody, Select, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { PersonAdd20Regular, PersonArrowRight20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { AddCandidateDialog, AddExistingDialog, NewResumeDialog, RemoveApplicationDialog } from '../components/candidates/AddCandidateDialog';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { CandidatePage, type CandidateTab } from '../components/candidates/CandidatePage';
import { VideoChip, WithdrawVideoDialog } from '../components/video/VideoInterviewSection';
import type { HomeData, TaOsData, VideoInterview } from '../data/types';
import { buildBoard, type Board } from '../domain/board';
import {
  CANDIDATE_SORTS,
  addableCandidates,
  applicationLines,
  listedApplications,
  otherApplications,
  scorecardStatus,
  sortApplications,
  timeInQueue,
  type CandidateSort,
  type ListedApplication,
} from '../domain/candidates';
import { formatWhen } from '../domain/format';
import { latestByApplication } from '../domain/video';

const useStyles = makeStyles({
  toolbar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  add: { marginLeft: 'auto', display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  crumbs: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  spacer: { flex: 1 },
  header: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, padding: '20px 24px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  // The evidence and the video interview get the room; the people and the history sit beside them.
  columns: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 3fr) minmax(320px, 2fr)',
    gap: '20px',
    alignItems: 'start',
    '@media (max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  column: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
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

type Adding = 'new' | 'existing' | 'resume' | 'remove' | 'withdraw' | null;
type Message = { intent: 'success' | 'error'; text: string };

/**
 * Every candidate on one requisition (their applications, ADR 0005), and one candidate's record here: evidence,
 * scorecards, outcome, activity and their other applications. Adds a new candidate with a resume, or one who applied
 * elsewhere. Queue moves happen in Screening and outcomes in Ratings.
 */
export function Candidates({
  data,
  requisitionId,
  actorId,
  reloadKey,
  initialApplicationId,
  initialTab,
  onOpenApplication,
  onOpenScorecard,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  initialApplicationId: string | null;
  /** Ratings links open a candidate on this tab; with no candidate given, the first one waiting for an outcome. */
  initialTab?: CandidateTab;
  /** The signed-in interviewer's own scorecard for a candidate. */
  onOpenScorecard: (scorecardId: string) => void;
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [sort, setSort] = useState<CandidateSort>('Candidate ID');
  const [open, setOpenState] = useState<string | null>(initialApplicationId);
  // Once a person opens or closes a candidate, the "first waiting for an outcome" default no longer applies.
  const [picked, setPicked] = useState(false);
  const setOpen = (id: string | null) => {
    setPicked(true);
    setOpenState(id);
  };
  const [all, setAll] = useState<ListedApplication[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<Adding>(null);
  const [busy, setBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);
  const [now] = useState(() => new Date());
  const [videos, setVideos] = useState<VideoInterview[]>([]);
  const [withdrawing, setWithdrawing] = useState<VideoInterview | null>(null);
  const [tab, setTab] = useState<CandidateTab>(initialTab ?? 'overview');

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadHome(requisitionId), data.loadBoard(requisitionId)])
      .then(([h, b]) => {
        if (cancelled) return;
        setHome(h);
        setBoard(buildBoard(b));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    // Video interviews (ADR 0003): optional, so the page still works where the tables are missing.
    data
      .listVideoInterviews(requisitionId)
      .then((v) => !cancelled && setVideos(v))
      .catch(() => !cancelled && setVideos([]));
    // Every requisition's applications: for "also applied to" and Add existing candidate. Optional.
    data
      .loadAllRequisitions()
      .then((homes) => !cancelled && setAll(listedApplications(homes)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const lines = useMemo(() => (home ? sortApplications(applicationLines(home), sort) : []), [home, sort]);
  const waiting = initialTab === 'ratings' && !initialApplicationId ? (lines.find((l) => l.queue === 'Interview' && !l.outcome) ?? null) : null;
  const chosen = lines.find((l) => l.id === open) ?? (open === null && !picked ? waiting : null);
  const addable = useMemo(() => addableCandidates(all, requisitionId), [all, requisitionId]);
  const reqLabel = home?.requisition.code ?? 'this requisition';
  const latestVideo = useMemo(() => latestByApplication(videos), [videos]);

  const act = async (run: () => Promise<void>, done: string, close = false) => {
    setBusy(true);
    setAddError(null);
    try {
      await run();
      setAdding(null);
      if (close) setOpen(null);
      setMessage({ intent: 'success', text: done });
      setLoads((n) => n + 1);
    } catch (e) {
      setAddError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const add = async (run: () => Promise<string>, what: string) => {
    setBusy(true);
    setAddError(null);
    try {
      const code = await run();
      setAdding(null);
      setMessage({ intent: 'success', text: `${code} ${what}. Their resume is being read and redacted; run matching from Overview to screen them.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setAddError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {!home && !error && <Spinner label="Loading candidates" />}
        {home && chosen && (
          <CandidatePage
            // One page per candidate: Next starts clean (no reason, decision, message or "show ratings anyway" carried over).
            key={chosen.id}
            data={data}
            requisitionId={requisitionId}
            actorId={actorId}
            reloadKey={reloadKey + loads}
            line={chosen}
            home={home}
            board={board}
            position={{ index: lines.indexOf(chosen), total: lines.length }}
            tab={tab}
            others={otherApplications(all, chosen.candidateId, requisitionId)}
            videos={videos.filter((v) => v.applicationId === chosen.id)}
            busy={busy}
            onTab={setTab}
            onStep={(step) => setOpen(lines[lines.indexOf(chosen) + step]?.id ?? chosen.id)}
            onClose={() => setOpen(null)}
            onChanged={() => setLoads((n) => n + 1)}
            onWithdrawVideo={(v) => (setAddError(null), setWithdrawing(v), setAdding('withdraw'))}
            onUploadResume={() => (setAddError(null), setAdding('resume'))}
            onRemove={() => (setAddError(null), setAdding('remove'))}
            onOpenApplication={onOpenApplication}
            onOpenScorecard={onOpenScorecard}
          />
        )}
        {home && !chosen && (
          <>
            <div className={styles.toolbar}>
              <Field label="Sort">
                <Select value={sort} onChange={(_, d) => setSort(d.value as CandidateSort)}>
                  {CANDIDATE_SORTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </Field>
              <div className={styles.add}>
                <Button icon={<PersonArrowRight20Regular />} onClick={() => (setAddError(null), setAdding('existing'))}>
                  Add existing candidate
                </Button>
                <Button appearance="primary" icon={<PersonAdd20Regular />} onClick={() => (setAddError(null), setAdding('new'))}>
                  Add candidate
                </Button>
              </div>
            </div>
          <section className={page.card} aria-label="Candidates">
              {lines.length === 0 ? (
                <Body1 style={{ padding: '20px' }}>No candidates yet. Add a candidate with their resume, or one who applied to another requisition.</Body1>
              ) : (
                <div className={styles.scroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        {['Candidate', 'Queue', 'In queue', 'Scorecards', 'Video', 'Outcome', 'Latest activity'].map((h) => (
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
                            {latestVideo[l.id] ? <VideoChip status={latestVideo[l.id].status} size="small" /> : <Caption1 className={styles.muted}>—</Caption1>}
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
            <p className={styles.footer}>
              Candidates are shown by ID until the hiring manager records an outcome. Open a candidate to move them on its Screening tab and record the outcome on its Ratings tab; the requisition's Screening tab compares every candidate.
            </p>
          </>
        )}
        {adding === 'new' && (
          <AddCandidateDialog
            requisition={reqLabel}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onAdd={(file) => void add(() => data.addCandidate(requisitionId, file), `added to ${reqLabel}`)}
          />
        )}
        {adding === 'resume' && chosen && (
          <NewResumeDialog
            code={chosen.code}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onUpload={(file) =>
              void act(() => data.uploadResume(requisitionId, chosen.id, file), `New resume uploaded for ${chosen.code}. It is being read and redacted; run matching from Overview to screen it again.`)
            }
          />
        )}
        {adding === 'remove' && chosen && (
          <RemoveApplicationDialog
            code={chosen.code}
            requisition={reqLabel}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onRemove={() => void act(() => data.removeApplication(chosen.id), `${chosen.code} was removed from ${reqLabel}.`, true)}
          />
        )}
        {adding === 'withdraw' && chosen && withdrawing && (
          <WithdrawVideoDialog
            code={chosen.code}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onWithdraw={(reason) =>
              void act(() => data.withdrawVideoInterview(withdrawing.id, actorId, reason), `${chosen.code}'s video interview was withdrawn. Their link no longer works.`)
            }
          />
        )}
        {adding === 'existing' && (
          <AddExistingDialog
            requisition={reqLabel}
            candidates={addable}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onAdd={(candidateId) => void add(() => data.addExistingCandidate(requisitionId, candidateId), `now applies to ${reqLabel} as well`)}
          />
        )}
      </div>
    </div>
  );
}
