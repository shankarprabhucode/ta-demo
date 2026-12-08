import { Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, MessageBar, MessageBarBody, makeStyles } from '@fluentui/react-components';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HomeData, InterviewRow, TaOsData, VideoInterview, WatchlistFlag } from '../../data/types';
import { BOARD_COLUMNS, type Board } from '../../domain/board';
import { removeBlocker, type ApplicationLine } from '../../domain/candidates';
import { columnOf, outcomeWord } from '../../domain/pipeline';
import { T } from '../../tokens';
import { ActivityList } from '../ui/ActivityList';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { BackLink, PageHead } from '../ui/PageHead';
import { VideoInterviewSection } from '../video/VideoInterviewSection';
import { CandidateJourney } from './CandidateJourney';
import { fitSummary } from '../../domain/fitSummary';
import { EvidencePage } from './EvidencePage';
import { FitSummaryCard } from './FitSummaryCard';
import { InterviewForm } from './InterviewForm';
import { InterviewStep } from './InterviewStep';
import { OutcomePage } from './OutcomePage';
import { RecruiterScreen } from './RecruiterScreen';
import { ResumeTab } from './ResumeTab';
import { WatchlistReview } from './WatchlistReview';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: T.space.cardGap, minWidth: 0, scrollMarginTop: '28px' },
});

/** The pages of one candidate on one requisition: the journey, and the task pages its steps open. */
export const CANDIDATE_VIEWS = ['journey', 'resume', 'watchlist', 'evidence', 'screen', 'outcome', 'form', 'video', 'activity'] as const;
export type CandidateView = (typeof CANDIDATE_VIEWS)[number];

/**
 * One application on a requisition (design D and the task pages L, M, N, S and I). The journey is the way in; each
 * step opens its own page and comes back here. Every move is a person's and goes through the kernel.
 */
export function CandidatePage({
  data,
  requisitionId,
  actorId,
  reloadKey,
  line,
  home,
  board,
  flag,
  interviews,
  view,
  videos,
  busy,
  applications,
  nextMatch,
  alsoReady,
  onView,
  onClose,
  onChanged,
  onNextMatch,
  onWithdrawVideo,
  onUploadResume,
  onRemove,
  onOpenBrief,
  match,
  onRunMatch,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  line: ApplicationLine;
  home: HomeData;
  board: Board | null;
  flag: WatchlistFlag | null;
  /** Every interview on the requisition. */
  interviews: InterviewRow[];
  view: CandidateView;
  videos: VideoInterview[];
  busy: boolean;
  /** The requisition's AI match: running, or why it cannot run. It is run for every candidate not matched yet. */
  match: { running: boolean; blocked: string | null; arriving: boolean };
  onRunMatch: () => void;
  /** How many applications this candidate has, across requisitions. */
  applications: number;
  /** The next candidate here with a watchlist match to review. */
  nextMatch: { code: string; hits: number } | null;
  /** Other candidates here whose scorecards are all in. */
  alsoReady: string[];
  onView: (view: CandidateView) => void;
  /** Back to the pipeline. */
  onClose: () => void;
  /** After a move, a schedule or a decision, so the pipeline and this page reload. */
  onChanged: () => void;
  onNextMatch: () => void;
  onWithdrawVideo: (v: VideoInterview) => void;
  onUploadResume: () => void;
  onRemove: () => void;
  onOpenBrief: () => void;
}) {
  const styles = useStyles();
  const [now] = useState(() => new Date());
  const [message, setMessage] = useState<string | null>(null);
  const [formId, setFormId] = useState<string | null>(null);
  const screened = useMemo(() => (board ? (BOARD_COLUMNS.flatMap((q) => board[q]).find((c) => c.id === line.id) ?? null) : null), [board, line.id]);
  // What the AI match found, in one place (ADR 0021): a summary of the evidence, never a score.
  const fit = useMemo(() => (screened ? fitSummary(screened.evidence, line.queue, screened.triageReason) : null), [screened, line.queue]);
  const log = useMemo(() => home.log.filter((l) => l.applicationId === line.id), [home, line.id]);
  const mine = interviews.filter((v) => v.applicationId === line.id && v.status !== 'Cancelled');
  const column = columnOf(line.queue, !!line.outcome);
  const blocker = removeBlocker(line);
  const pipelineName = `${home.requisition.name} pipeline`;
  const top = useRef<HTMLDivElement>(null);
  // Each page starts at its top, not where the last one was scrolled.
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start' });
  }, [line.id, view]);

  const said = (text: string, to: CandidateView = 'journey') => {
    setMessage(text);
    onView(to);
    onChanged();
  };
  const back = () => onView('journey');
  const openForm = mine.find((v) => v.id === formId) ?? mine.find((v) => v.status === 'Scheduled' && v.interviewerId === actorId) ?? null;

  return (
    <div ref={top} className={styles.root}>
      {message && view === 'journey' && (
        <MessageBar intent="success">
          <MessageBarBody>{message}</MessageBarBody>
        </MessageBar>
      )}
      {view === 'journey' && (
        <div className={styles.root} role="region" aria-label={`Candidate ${line.code}`}>
          <BackLink to={pipelineName} onClick={onClose} />
          <PageHead
            title={`Candidate ${line.code}`}
            chip={line.outcome ? <Chip kind="human">{outcomeWord(line.outcome.action)}</Chip> : <Chip kind={line.queue === 'Hold' ? 'partly' : 'info'}>{line.queue === 'Hold' ? 'On hold' : column}</Chip>}
            sub={`${home.requisition.code} ${home.requisition.name} · shown by ID`}
          >
            <Button onClick={() => onView('resume')}>Open resume</Button>
            {column === 'Recruiter screen' && line.queue !== 'Hold' && <Button onClick={() => onView('screen')}>Hold</Button>}
            <Menu>
              <MenuTrigger disableButtonEnhancement>
                <Button aria-label={`More actions for ${line.code}`}>More</Button>
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  <MenuItem onClick={onUploadResume}>Upload new resume</MenuItem>
                  {videos.length > 0 && <MenuItem onClick={() => onView('video')}>Video interview</MenuItem>}
                  <MenuItem disabled={!!blocker} title={blocker ?? undefined} onClick={onRemove}>
                    Remove from this requisition
                  </MenuItem>
                </MenuList>
              </MenuPopover>
            </Menu>
          </PageHead>
          {fit && <FitSummaryCard code={line.code} fit={fit} onOpenEvidence={() => onView('evidence')} />}
          <CandidateJourney
            line={line}
            home={home}
            screened={screened}
            flag={flag}
            interviews={interviews}
            now={now}
            interviewStep={
              <InterviewStep
                data={data}
                requisitionId={requisitionId}
                applicationId={line.id}
                home={home}
                interviews={mine}
                actorId={actorId}
                open={line.queue === 'Interview' && !line.outcome}
                onChanged={(text) => said(text)}
                onOpenForm={(id) => (setFormId(id), onView('form'))}
              />
            }
            onOpen={(what) => onView(what)}
            match={match}
            busy={busy}
            onRunMatch={onRunMatch}
            onOpenBrief={onOpenBrief}
            onOpenActivity={() => onView('activity')}
          />
        </div>
      )}

      {view === 'resume' && (
        <div className={styles.root}>
          <BackLink to={`Candidate ${line.code}`} onClick={back} />
          <ResumeTab data={data} requisitionId={requisitionId} applicationId={line.id} actorId={actorId} code={line.code} reloadKey={reloadKey} />
        </div>
      )}

      {view === 'watchlist' && line.candidateId && (
        <WatchlistReview
          data={data}
          candidateId={line.candidateId}
          code={line.code}
          backTo={`Candidate ${line.code}`}
          actorId={actorId}
          flag={flag}
          applications={applications}
          next={nextMatch}
          onBack={back}
          onOpenResume={() => onView('resume')}
          onRefresh={onChanged}
          onDecided={(toNext) => {
            onChanged();
            if (toNext) onNextMatch();
            else said(`Your watchlist decision for ${line.code} is recorded in the activity log.`);
          }}
        />
      )}

      {view === 'evidence' && <EvidencePage code={line.code} home={home} screened={screened} onBack={back} onOpenResume={() => onView('resume')} />}

      {view === 'screen' && (
        <RecruiterScreen
          data={data}
          requisitionId={requisitionId}
          line={line}
          home={home}
          screened={screened}
          flag={flag}
          actorId={actorId}
          now={now}
          onBack={onClose}
          onOpenResume={() => onView('resume')}
          onOpenEvidence={() => onView('evidence')}
          onMoved={(to) => said(to === 'Interview' ? `${line.code} moved to Interview. Scheduling is the next step.` : `${line.code} is now ${to === 'Hold' ? 'on hold' : `in ${to}`}. The move is in the activity log with your name and reason.`)}
        />
      )}

      {view === 'outcome' && (
        <OutcomePage
          data={data}
          line={line}
          home={home}
          screened={screened}
          flag={flag}
          interviews={interviews}
          video={videos[0] ?? null}
          actorId={actorId}
          now={now}
          alsoReady={alsoReady}
          onBack={onClose}
          onOpenResume={() => onView('resume')}
          onOpenJourney={back}
          onOpenVideo={() => onView('video')}
          onRecorded={(text) => said(text)}
        />
      )}

      {view === 'form' &&
        (openForm ? (
          <InterviewForm
            data={data}
            interview={openForm}
            code={line.code}
            requisition={`${home.requisition.name} · ${home.requisition.code}`}
            interviewer={(openForm.interviewerId && home.users[openForm.interviewerId]) || 'the interviewer'}
            evidence={screened?.evidence ?? []}
            actorId={actorId}
            backTo={`Candidate ${line.code}`}
            onBack={back}
            onOpenResume={() => onView('resume')}
            onSubmitted={(text) => said(text)}
          />
        ) : (
          <div className={styles.root}>
            <BackLink to={`Candidate ${line.code}`} onClick={back} />
            <Card padded label="No interview form">
              There is no interview of yours waiting for a scorecard on this candidate.
            </Card>
          </div>
        ))}

      {view === 'video' && (
        <div className={styles.root}>
          <BackLink to={`Candidate ${line.code}`} onClick={back} />
          <Card padded title="Video interview">
            <VideoInterviewSection interviews={videos} users={home.users} busy={busy} onWithdraw={onWithdrawVideo} />
          </Card>
        </div>
      )}

      {view === 'activity' && (
        <div className={styles.root}>
          <BackLink to={`Candidate ${line.code}`} onClick={back} />
          <Card padded title={`Activity for ${line.code}`}>
            <ActivityList log={log} users={home.users} codes={{ [line.id]: line.code }} />
          </Card>
        </div>
      )}
    </div>
  );
}
