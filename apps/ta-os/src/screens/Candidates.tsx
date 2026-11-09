import { Body1, Button, Caption1, Field, MessageBar, MessageBarBody, Select, Spinner, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ArrowLeft16Regular, ArrowUpload16Regular, ChevronLeft16Regular, ChevronRight16Regular, Delete16Regular, PersonAdd20Regular, PersonArrowRight20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddCandidateDialog, AddExistingDialog, NewResumeDialog, RemoveApplicationDialog } from '../components/candidates/AddCandidateDialog';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { ActivityList } from '../components/ui/ActivityList';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { EvidenceItem } from '../components/ui/EvidenceItem';
import { VideoChip, VideoInterviewSection, WithdrawVideoDialog } from '../components/video/VideoInterviewSection';
import type { HomeData, TaOsData, VideoInterview } from '../data/types';
import { BOARD_COLUMNS, buildBoard, type Board } from '../domain/board';
import {
  CANDIDATE_SORTS,
  addableCandidates,
  applicationLines,
  listedApplications,
  otherApplications,
  removeBlocker,
  scorecardStatus,
  sortApplications,
  timeInQueue,
  type ApplicationLine,
  type CandidateSort,
  type ListedApplication,
} from '../domain/candidates';
import { formatDue, formatWhen } from '../domain/format';
import { latestByApplication } from '../domain/video';
import { publishedKitVersion } from '../domain/work';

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
  onOpenScreening,
  onOpenRatings,
  onOpenApplication,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  initialApplicationId: string | null;
  onOpenScreening: (applicationId: string) => void;
  onOpenRatings: () => void;
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [sort, setSort] = useState<CandidateSort>('Candidate ID');
  const [open, setOpen] = useState<string | null>(initialApplicationId);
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
  const chosen = lines.find((l) => l.id === open) ?? null;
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
          <CandidateRecord
            line={chosen}
            home={home}
            board={board}
            position={{ index: lines.indexOf(chosen), total: lines.length }}
            onStep={(step) => setOpen(lines[lines.indexOf(chosen) + step]?.id ?? chosen.id)}
            others={otherApplications(all, chosen.candidateId, requisitionId)}
            videos={videos.filter((v) => v.applicationId === chosen.id)}
            busy={busy}
            onWithdrawVideo={(v) => (setAddError(null), setWithdrawing(v), setAdding('withdraw'))}
            onUploadResume={() => (setAddError(null), setAdding('resume'))}
            onRemove={() => (setAddError(null), setAdding('remove'))}
            onOpenApplication={onOpenApplication}
            onClose={() => setOpen(null)}
            onOpenScreening={() => onOpenScreening(chosen.id)}
            onOpenRatings={onOpenRatings}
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
              Candidates are shown by ID until the hiring manager records an outcome. Move candidates in Screening; record outcomes in Ratings.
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

function CandidateRecord({
  line,
  home,
  board,
  position,
  onStep,
  others,
  videos,
  busy,
  onWithdrawVideo,
  onOpenApplication,
  onUploadResume,
  onRemove,
  onClose,
  onOpenScreening,
  onOpenRatings,
}: {
  line: ApplicationLine;
  home: HomeData;
  board: Board | null;
  /** Where this candidate is in the list as sorted, for Previous and Next. */
  position: { index: number; total: number };
  onStep: (step: -1 | 1) => void;
  others: ListedApplication[];
  videos: VideoInterview[];
  busy: boolean;
  onWithdrawVideo: (v: VideoInterview) => void;
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
  onUploadResume: () => void;
  onRemove: () => void;
  onClose: () => void;
  onOpenScreening: () => void;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const screened = board ? BOARD_COLUMNS.flatMap((q) => board[q]).find((c) => c.id === line.id) : undefined;
  const published = publishedKitVersion(home);
  const log = useMemo(() => home.log.filter((l) => l.applicationId === line.id), [home, line.id]);
  const codes = { [line.id]: line.code };
  const blocker = removeBlocker(line);
  const latestVideo = videos[0] ?? null;
  const page = usePage();
  const top = useRef<HTMLDivElement>(null);
  // Opening a candidate, or stepping to the next one, starts at the top of the page, not where the list was scrolled.
  useEffect(() => {
    // A block body: newer browsers return a Promise from scrollIntoView, and an effect may only return a clean-up.
    top.current?.scrollIntoView?.({ block: 'start' });
  }, [line.id]);

  return (
    <div ref={top} className={styles.detail} role="region" aria-label={`Candidate ${line.code}`}>
      <nav className={styles.crumbs} aria-label="Candidate navigation">
        <Button appearance="subtle" icon={<ArrowLeft16Regular />} onClick={onClose}>
          Back to candidates
        </Button>
        <span className={styles.spacer} />
        <Caption1 className={styles.muted}>
          {position.index + 1} of {position.total}
        </Caption1>
        <Button appearance="subtle" icon={<ChevronLeft16Regular />} aria-label="Previous candidate" disabled={position.index <= 0} onClick={() => onStep(-1)} />
        <Button
          appearance="subtle"
          icon={<ChevronRight16Regular />}
          aria-label="Next candidate"
          disabled={position.index >= position.total - 1}
          onClick={() => onStep(1)}
        />
      </nav>
      <section className={mergeClasses(page.card, styles.header)} aria-label={`${line.code} summary`}>
        <div className={styles.detailHead}>
          <h2 className={styles.h1}>{line.code}</h2>
          <QueueChip queue={line.queue} />
          {latestVideo && <VideoChip status={latestVideo.status} />}
          {line.outcome && <Chip kind="human">{line.outcome.action}</Chip>}
        </div>
        <Caption1 className={styles.muted}>
          {[home.requisition.code, home.requisition.name, `scorecards ${scorecardStatus(line.cards).toLowerCase()}`, line.latest && `last activity ${formatWhen(line.latest.at)}`]
            .filter(Boolean)
            .join(' · ')}
        </Caption1>
        <div className={styles.actions}>
          <Button appearance="secondary" onClick={onOpenScreening}>
            Open in Screening
          </Button>
          {line.queue === 'Interview' && (
            <Button appearance="secondary" onClick={onOpenRatings}>
              Open Ratings
            </Button>
          )}
          <Button appearance="secondary" icon={<ArrowUpload16Regular />} onClick={onUploadResume}>
            Upload new resume
          </Button>
          {!blocker && (
            <Button appearance="secondary" icon={<Delete16Regular />} onClick={onRemove}>
              Remove application
            </Button>
          )}
        </div>
        {blocker && <Caption1 className={styles.muted}>Not removable: {blocker}</Caption1>}
      </section>

      <div className={styles.columns}>
        <div className={styles.column}>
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

          <SectionCard title="Video interview">
            <VideoInterviewSection interviews={videos} users={home.users} busy={busy} onWithdraw={onWithdrawVideo} />
          </SectionCard>
        </div>
        <div className={styles.column}>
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

          <SectionCard title="Other applications">
            <Caption1 className={styles.muted}>
              The same candidate on other requisitions. Each is screened and decided on its own; nothing from it is used here.
            </Caption1>
            {others.length === 0 ? (
              <Body1 className={styles.muted}>None. Only this requisition.</Body1>
            ) : (
              <ul className={styles.list} aria-label="Other applications">
                {others.map((a) => (
                  <li key={a.id} className={styles.item}>
                    <button type="button" className={mergeClasses(styles.open, styles.grow)} onClick={() => onOpenApplication(a.requisition.id, a.id)}>
                      {a.requisition.code} {a.requisition.name}
                    </button>
                    <QueueChip queue={a.queue} size="small" />
                    {a.outcome && (
                      <Chip kind="human" size="small">
                        {a.outcome.action}
                      </Chip>
                    )}
                    {a.requisition.status === 'Closed' && (
                      <Chip kind="neutral" size="small">
                        Closed
                      </Chip>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Activity">
            <ActivityList log={log} users={home.users} codes={codes} />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
