import { Body1, Button, Field, MessageBar, MessageBarBody, Select, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { PersonAdd20Regular, PersonArrowRight20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { AddCandidateDialog, AddExistingDialog, NewResumeDialog, RemoveApplicationDialog } from '../components/candidates/AddCandidateDialog';
import { usePage } from '../components/page/styles';
import { C } from '../components/ui/colors';
import { CandidatePage, type CandidateTab } from '../components/candidates/CandidatePage';
import { WithdrawVideoDialog } from '../components/video/VideoInterviewSection';
import type { HomeData, KitVersionRow, QueueAction, TaOsData, VideoInterview } from '../data/types';
import { buildBoard, moveCandidate, type Board } from '../domain/board';
import { candidateRows, requisitionRecruiters, type CandidateRow } from '../domain/candidateGrid';
import { aiActionStates, startAction } from '../domain/home';
import { CandidateGrid, MoveDialog } from '../components/candidates/CandidateGrid';
import { AssignDialog } from '../components/ratings/AssignDialog';
import {
  CANDIDATE_SORTS,
  addableCandidates,
  applicationLines,
  listedApplications,
  otherApplications,
  sortApplications,
  type CandidateSort,
  type ListedApplication,
} from '../domain/candidates';
import { latestByApplication } from '../domain/video';

const useStyles = makeStyles({
  toolbar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  add: { marginLeft: 'auto', display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  // The evidence and the video interview get the room; the people and the history sit beside them.
  h2: { fontSize: '20px', lineHeight: '28px', fontWeight: tokens.fontWeightBold, margin: 0 },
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
  // The grid's own actions: interview kits to send, people to send them to, a move waiting for its reason.
  const [kits, setKits] = useState<KitVersionRow[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [assigning, setAssigning] = useState<CandidateRow | null>(null);
  const [moving, setMoving] = useState<{ row: CandidateRow; action: QueueAction } | null>(null);
  const [matchingStarted, setMatchingStarted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadHome(requisitionId), data.loadBoard(requisitionId)])
      .then(([h, b]) => {
        if (cancelled) return;
        setHome(h);
        setBoard(buildBoard(b));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    data
      .listKits(requisitionId)
      .then((k) => !cancelled && setKits(k))
      .catch(() => !cancelled && setKits([]));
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
  const publishedKit = useMemo(() => kits.filter((k) => k.status === 'Published').sort((a, b) => b.version - a.version)[0] ?? null, [kits]);
  const rows = useMemo(() => (home ? candidateRows(home, lines, !!publishedKit, now) : []), [home, lines, publishedKit, now]);
  const recruiters = useMemo(() => (home ? requisitionRecruiters(home) : []), [home]);
  const matchingState = home ? aiActionStates(home).find((a) => a.action === 'Run matching') : undefined;
  const matching = matchingStarted || home?.requisition.requestedAction === 'Run matching' ? 'Running…' : matchingState?.available ? null : (matchingState?.context.replace(/^Not available · /, '') ?? null);
  const openOn = (id: string, on?: CandidateTab) => {
    if (on) setTab(on);
    setOpen(id);
  };

  const grid = async (run: () => Promise<void>, done: string) => {
    setBusy(true);
    setAddError(null);
    setMessage(null);
    try {
      await run();
      setAssigning(null);
      setMoving(null);
      setMessage({ intent: 'success', text: done });
      setLoads((n) => n + 1);
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      if (assigning || moving) setAddError(text);
      else setMessage({ intent: 'error', text });
    } finally {
      setBusy(false);
    }
  };

  const runMatching = () =>
    void grid(async () => {
      const r = home!.requisition;
      await startAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, 'Run matching');
      setMatchingStarted(true);
    }, 'Run matching started for every candidate not matched yet. Their screening shows here in a few minutes; Refresh to see it.');

  const boardRow = (id: string) => (board ? Object.values(board).flat().find((a) => a.id === id) : undefined) ?? null;

  const assignInterviewer = (row: CandidateRow, person: { id: string; name: string } | null, dueDate: string) =>
    void grid(async () => {
      if (!publishedKit) throw new Error('Publish the interview kit before adding interviewers.');
      if (!person) throw new Error('Choose an interviewer.');
      if (row.line.cards.some((c) => c.interviewerId === person.id && c.kitVersion === publishedKit.version)) {
        throw new Error(`${person.name} already has a scorecard for ${row.line.code}.`);
      }
      await data.createScorecard({
        requisitionId,
        applicationId: row.line.id,
        candidateCode: row.line.code,
        kitId: publishedKit.id,
        interviewerId: person.id,
        interviewerName: person.name,
        dueAt: dueDate ? new Date(`${dueDate}T17:00:00`).toISOString() : null,
      });
    }, `${person?.name ?? 'The interviewer'} added for ${row.line.code}: interview kit v${publishedKit?.version ?? ''} sent to them in Teams, and it is on their My tasks.`);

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
                <CandidateGrid
                  rows={rows}
                  selectedId={open}
                  recruiters={recruiters}
                  videos={latestVideo}
                  matching={matching}
                  busy={busy}
                  now={now}
                  actions={{
                    open: (id, on) => openOn(id, on),
                    runMatching,
                    move: (row, action) => (setAddError(null), setMoving({ row, action })),
                    assignRecruiter: (row, recruiterId) =>
                      void grid(
                        () => data.setApplicationRecruiter(row.line.id, recruiterId),
                        recruiterId
                          ? `${recruiters.find((r) => r.id === recruiterId)?.name ?? 'The recruiter'} now owns ${row.line.code}.`
                          : `${row.line.code} has no recruiter now.`,
                      ),
                    addInterviewer: (row) => {
                      setAddError(null);
                      setAssigning(row);
                      if (people.length === 0) void data.listPeople().then(setPeople).catch(() => undefined);
                    },
                  }}
                />
              )}
            </section>
            <p className={styles.footer}>
              Candidates are shown by ID until the hiring manager records an outcome. Each row's highlighted button is its next step. Adding an interviewer sends them the published interview kit in Teams; open a candidate for its evidence, scorecards and outcome.
            </p>
          </>
        )}
        {assigning && (
          <AssignDialog
            code={assigning.line.code}
            kitVersion={publishedKit?.version ?? null}
            people={people}
            busy={busy}
            error={addError}
            onAssign={(person, due) => assignInterviewer(assigning, person, due)}
            onCancel={() => setAssigning(null)}
          />
        )}
        {moving && (
          <MoveDialog
            code={moving.row.line.code}
            action={moving.action}
            busy={busy}
            error={addError}
            onCancel={() => setMoving(null)}
            onMove={(reason) =>
              void grid(async () => {
                const candidate = boardRow(moving.row.line.id);
                if (!candidate) throw new Error(`${moving.row.line.code} was not found on the board; refresh and try again.`);
                await moveCandidate(data, candidate, moving.action, { actorId, comment: reason });
              }, `${moving.row.line.code}: ${moving.action === 'MoveToInterview' ? 'moved to Interview' : moving.action === 'PutOnHold' ? 'put on hold' : 'returned to review'}. The move is in the activity log with your name and reason.`)
            }
          />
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
