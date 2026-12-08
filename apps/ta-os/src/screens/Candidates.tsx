import { MessageBar, MessageBarBody, Spinner } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { NewResumeDialog, RemoveApplicationDialog } from '../components/candidates/AddCandidateDialog';
import { CandidatePage, type CandidateView } from '../components/candidates/CandidatePage';
import { PipelineBoard } from '../components/candidates/PipelineBoard';
import { usePage } from '../components/page/styles';
import { WithdrawVideoDialog } from '../components/video/VideoInterviewSection';
import { readableTimes } from '../domain/format';
import type { HomeData, TaOsData, VideoInterview, WatchlistFlag } from '../data/types';
import { buildBoard, type Board } from '../domain/board';
import { applicationLines, arriving, listedApplications, otherApplications, sortApplications, type ListedApplication } from '../domain/candidates';
import { allFeedbackIn } from '../domain/interviews';
import { aiActionStates, startAction } from '../domain/home';
import { needsWatchlistReview, pipeline } from '../domain/pipeline';

type Adding = 'resume' | 'remove' | 'withdraw' | null;
type Message = { intent: 'success' | 'error' | 'warning'; text: string };

/**
 * The requisition's Candidates tab: the pipeline board (designs C and W), and one candidate's journey and task pages
 * (designs D, L, M, N, S and I) when a card is opened. The AI match is started here; every move is a person's and goes through
 * ta_Transition.
 */
const MATCH_POLL_MS = 10_000;
const MATCH_LIMIT_MS = 10 * 60_000;

export function Candidates({
  data,
  requisitionId,
  actorId,
  reloadKey,
  initialApplicationId,
  initialView,
  onAddCandidate,
  onOpenInbox,
  onOpenBrief,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  initialApplicationId: string | null;
  /** The page a link opens the candidate on; "outcome" with no candidate given opens the first one waiting for an outcome. */
  initialView?: CandidateView;
  /** Opens the Add candidate page for this requisition. */
  onAddCandidate: () => void;
  onOpenInbox: () => void;
  onOpenBrief: () => void;
}) {
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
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
  const [view, setView] = useState<CandidateView>(initialView ?? 'journey');
  const [matchingStarted, setMatchingStarted] = useState(false);
  // The time the page last looked, for telling a candidate who has just arrived (ADR 0022).
  const [clock, setClock] = useState(() => Date.now());
  // The watchlist check per candidate (ADR 0013), for the cards' chips; a candidate whose check cannot be read shows none.
  const [flags, setFlags] = useState<Record<string, WatchlistFlag | null>>({});
  const [mustHaves, setMustHaves] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadHome(requisitionId), data.loadBoard(requisitionId)])
      .then(([h, b]) => {
        if (cancelled) return;
        setHome(h);
        setBoard(buildBoard(b));
        setMustHaves(b.criteria.filter((c) => c.mustHave).length);
        const people = [...new Set(h.applications.map((a) => a.candidateId).filter((id): id is string => !!id))];
        void Promise.all(
          people.map((id) =>
            data.readWatchlistFlag(id).then(
              (f) => [id, f] as const,
              () => [id, null] as const,
            ),
          ),
        ).then((rows) => !cancelled && setFlags(Object.fromEntries(rows)));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    // Video interviews (ADR 0003): optional, so the page still works where the tables are missing.
    data
      .listVideoInterviews(requisitionId)
      .then((v) => !cancelled && setVideos(v))
      .catch(() => !cancelled && setVideos([]));
    // Every requisition's applications, for "also applied to". Optional.
    data
      .loadAllRequisitions()
      .then((homes) => !cancelled && setAll(listedApplications(homes)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const lines = useMemo(() => (home ? sortApplications(applicationLines(home), 'Candidate ID') : []), [home]);
  const waiting = initialView === 'outcome' && !initialApplicationId ? (lines.find((l) => l.queue === 'Interview' && !l.outcome) ?? null) : null;
  const chosen = lines.find((l) => l.id === open) ?? (open === null && !picked ? waiting : null);
  const reqLabel = home?.requisition.code ?? 'this requisition';
  const matchingState = home ? aiActionStates(home).find((a) => a.action === 'Run matching') : undefined;
  const match = home
    ? {
        waiting: lines.filter((l) => (!l.queue || l.queue === 'Unscreened') && !l.outcome).length,
        // Candidates added in the last few minutes: read, redacted and matched by themselves (ADR 0022).
        arriving: lines.filter((l) => arriving(l, clock)).length,
        running: matchingStarted || home.requisition.requestedAction === 'Run matching',
        blocked: matchingState?.available ? null : (matchingState?.context.replace(/^Not available · /, '').replace(/^./, (c) => c.toUpperCase()) ?? null),
      }
    : null;
  const openOn = (id: string, on: CandidateView = 'journey') => {
    setView(on);
    setOpen(id);
  };
  const interviews = home?.interviews ?? [];
  const flagOf = (candidateId: string | null) => (candidateId ? (flags[candidateId] ?? null) : null);
  // The other candidates here with a watchlist match still to review, starting after the open one.
  const at = chosen ? lines.indexOf(chosen) : -1;
  const nextMatch = chosen ? ([...lines.slice(at + 1), ...lines.slice(0, at)].find((l) => l.candidateId !== chosen.candidateId && !l.outcome && needsWatchlistReview(flagOf(l.candidateId))) ?? null) : null;

  // The AI match is followed to its end (ADR 0019): the page asks every 10 seconds, shows the new evidence when the
  // flow has finished, and says so. Nobody has to refresh, and "Running" never outlives the run.
  const matching = !!match?.running;
  useEffect(() => {
    if (!matching) return;
    const since = Date.now();
    const timer = setInterval(() => {
      data
        .readRun(requisitionId)
        .then((run) => {
          const waiting = run.requestedAction === 'Run matching';
          if (waiting && Date.now() - since < MATCH_LIMIT_MS) return;
          clearInterval(timer);
          setMatchingStarted(false);
          setMessage(
            waiting
              ? { intent: 'warning', text: 'The AI match is still waiting after 10 minutes. Its flow may be off; ask an admin to check TA - Run matching, then run it again.' }
              : run.lastRun?.includes('FAILED')
                ? { intent: 'error', text: readableTimes(run.lastRun) }
                : { intent: 'success', text: 'The AI match finished. Each candidate below shows what it found.' },
          );
          setLoads((n) => n + 1);
        })
        .catch(() => undefined);
    }, MATCH_POLL_MS);
    return () => clearInterval(timer);
  }, [matching, data, requisitionId]);

  // A candidate who has just arrived is matched by itself: the page looks again every 10 seconds until each one is
  // matched or has waited long enough for Run AI match to be offered.
  const arrivals = match?.arriving ?? 0;
  useEffect(() => {
    if (arrivals === 0 || matching) return;
    const timer = setInterval(() => {
      setClock(Date.now());
      setLoads((n) => n + 1);
    }, MATCH_POLL_MS);
    return () => clearInterval(timer);
  }, [arrivals, matching]);

  const runMatching = async () => {
    if (!home) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = home.requisition;
      await startAction(data, requisitionId, { requestedAction: r.requestedAction, lastRun: r.lastRun, rowVersion: r.rowVersion }, 'Run matching');
      setMatchingStarted(true);
      setMessage({ intent: 'success', text: 'The AI match started for every candidate not matched yet. It takes a few minutes; this page shows the result when it is done.' });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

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
            flag={flagOf(chosen.candidateId)}
            interviews={interviews}
            view={view}
            videos={videos.filter((v) => v.applicationId === chosen.id)}
            busy={busy}
            applications={otherApplications(all, chosen.candidateId, requisitionId).length + 1}
            nextMatch={nextMatch ? { code: nextMatch.code, hits: flagOf(nextMatch.candidateId)?.hits.length ?? 1 } : null}
            alsoReady={lines.filter((l) => l.id !== chosen.id && l.queue === 'Interview' && !l.outcome && allFeedbackIn(interviews.filter((v) => v.applicationId === l.id))).map((l) => l.code)}
            onView={setView}
            onClose={() => (setView('journey'), setOpen(null))}
            onChanged={() => setLoads((n) => n + 1)}
            onNextMatch={() => nextMatch && openOn(nextMatch.id, 'watchlist')}
            onWithdrawVideo={(v) => (setAddError(null), setWithdrawing(v), setAdding('withdraw'))}
            onUploadResume={() => (setAddError(null), setAdding('resume'))}
            onRemove={() => (setAddError(null), setAdding('remove'))}
            onOpenBrief={onOpenBrief}
            match={{ ...match!, arriving: arriving(chosen, clock) }}
            onRunMatch={() => void runMatching()}
          />
        )}
        {home && !chosen && (
          <PipelineBoard
            board={pipeline({
              lines,
              evidence: Object.fromEntries(Object.values(board ?? {}).flat().map((a) => [a.id, a.evidence])),
              mustHaves,
              flags,
              interviews,
              now,
            })}
            criteriaNote={home.criteria?.status === 'Locked' ? `criteria v${home.criteria.version}` : null}
            briefReady={home.criteria?.status === 'Locked'}
            match={match!}
            busy={busy}
            onRunMatch={() => void runMatching()}
            onOpen={(k) => openOn(k.id)}
            onAction={(k) => openOn(k.id, k.action?.kind === 'screen' ? 'screen' : k.action?.kind === 'outcome' ? 'outcome' : k.action?.kind === 'watchlist' ? 'watchlist' : 'journey')}
            onAdd={() => onAddCandidate()}
            onInbox={onOpenInbox}
            onBrief={onOpenBrief}
          />
        )}
        {adding === 'resume' && chosen && (
          <NewResumeDialog
            code={chosen.code}
            busy={busy}
            error={addError}
            onCancel={() => setAdding(null)}
            onUpload={(file) =>
              void act(() => data.uploadResume(requisitionId, chosen.id, file), `New resume uploaded for ${chosen.code}. It is being read and redacted, then matched to the criteria again by itself.`)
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
      </div>
    </div>
  );
}
