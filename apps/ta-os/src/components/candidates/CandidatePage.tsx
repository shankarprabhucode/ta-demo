import {
  Body1,
  Button,
  Caption1,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Spinner,
  Tab,
  TabList,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ArrowLeft16Regular, ArrowUpload16Regular, ChevronLeft16Regular, ChevronRight16Regular, Delete16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { HomeData, QueueAction, ScorecardSummary, TaOsData, VideoInterview } from '../../data/types';
import { ACTION_LABELS, BOARD_COLUMNS, moveCandidate, offeredActions, type Board } from '../../domain/board';
import { removeBlocker, scorecardStatus, type ApplicationLine, type ListedApplication } from '../../domain/candidates';
import { formatDue, formatWhen } from '../../domain/format';
import { publishedKitVersion } from '../../domain/work';
import { SectionCard } from '../page/Page';
import { usePage } from '../page/styles';
import { CandidateRatings } from '../ratings/CandidateRatings';
import { ResumeTab } from './ResumeTab';
import { WatchlistPanel } from './WatchlistPanel';
import { ActivityList } from '../ui/ActivityList';
import { Chip, QueueChip, VerdictChip } from '../ui/Chip';
import { C } from '../ui/colors';
import { EvidenceItem } from '../ui/EvidenceItem';
import { VideoChip, VideoInterviewSection } from '../video/VideoInterviewSection';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  crumbs: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  spacer: { flex: 1 },
  header: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, padding: '20px 24px 0' },
  top: { display: 'flex', alignItems: 'flex-start', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  identity: { display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 320px', minWidth: 0 },
  title: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  tabs: { marginTop: tokens.spacingVerticalS, marginLeft: '-10px' },
  // Overview and Screening: the main matter wide, the people and the history beside it; stacks on narrow screens.
  columns: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 3fr) minmax(300px, 2fr)',
    gap: '20px',
    alignItems: 'start',
    '@media (max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  column: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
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
  verdicts: { display: 'flex', flexDirection: 'column', gap: '6px' },
  verdict: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM },
  decide: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  reasonField: { flex: '1 1 260px' },
  reason: { whiteSpace: 'pre-wrap' },
  link: {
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
  mine: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    padding: '10px 12px',
    borderRadius: '8px',
    backgroundColor: C.selectedRow,
    flexWrap: 'wrap',
  },
  muted: { color: C.muted },
});

export const CANDIDATE_TABS = ['overview', 'resume', 'screening', 'video', 'ratings', 'activity'] as const;
export type CandidateTab = (typeof CANDIDATE_TABS)[number];
const TAB_LABEL: Record<CandidateTab, string> = {
  overview: 'Overview',
  resume: 'Resume',
  screening: 'Screening',
  video: 'Video interview',
  ratings: 'Interviews',
  activity: 'Activity',
};

/**
 * One application on a requisition, as its own page: who they are on this requisition, and a tab for each part of
 * their journey. Screening and Ratings for this one candidate live here; the requisition's Screening tab keeps the
 * matrix across candidates.
 */
export function CandidatePage({
  data,
  requisitionId,
  actorId,
  reloadKey,
  line,
  home,
  board,
  position,
  tab,
  others,
  videos,
  busy,
  onTab,
  onStep,
  onClose,
  onChanged,
  onWithdrawVideo,
  onUploadResume,
  onRemove,
  onOpenApplication,
  onOpenScorecard,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  line: ApplicationLine;
  home: HomeData;
  board: Board | null;
  /** Where this candidate is in the list as sorted, for Previous and Next. */
  position: { index: number; total: number };
  tab: CandidateTab;
  others: ListedApplication[];
  videos: VideoInterview[];
  busy: boolean;
  onTab: (tab: CandidateTab) => void;
  onStep: (step: -1 | 1) => void;
  onClose: () => void;
  /** After a move, an interviewer change or an outcome, so the list and this page reload. */
  onChanged: () => void;
  onWithdrawVideo: (v: VideoInterview) => void;
  onUploadResume: () => void;
  onRemove: () => void;
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
  onOpenScorecard: (scorecardId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  // The viewer's own scorecard for this candidate, if they are one of its interviewers.
  const mine = actorId ? (line.cards.find((c) => c.interviewerId === actorId) ?? null) : null;
  const screened = board ? BOARD_COLUMNS.flatMap((q) => board[q]).find((c) => c.id === line.id) : undefined;
  const log = useMemo(() => home.log.filter((l) => l.applicationId === line.id), [home, line.id]);
  const codes = { [line.id]: line.code };
  const blocker = removeBlocker(line);
  const latestVideo = videos[0] ?? null;
  const top = useRef<HTMLDivElement>(null);
  // Opening a candidate, or stepping to the next one, starts at the top of the page, not where the list was scrolled.
  useEffect(() => {
    // A block body: newer browsers return a Promise from scrollIntoView, and an effect may only return a clean-up.
    top.current?.scrollIntoView?.({ block: 'start' });
  }, [line.id]);

  return (
    <div ref={top} className={styles.root} role="region" aria-label={`Candidate ${line.code}`}>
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
        <div className={styles.top}>
          <div className={styles.identity}>
            <div className={styles.title}>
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
          </div>
          <div className={styles.actions}>
            <Button appearance="secondary" icon={<ArrowUpload16Regular />} onClick={onUploadResume}>
              Upload new resume
            </Button>
            <Button appearance="secondary" icon={<Delete16Regular />} disabled={!!blocker} title={blocker ?? undefined} onClick={onRemove}>
              Remove
            </Button>
          </div>
        </div>
        <TabList className={styles.tabs} selectedValue={tab} onTabSelect={(_, d) => onTab(d.value as CandidateTab)} aria-label={`${line.code} sections`}>
          {CANDIDATE_TABS.map((t) => (
            <Tab key={t} value={t}>
              {TAB_LABEL[t]}
            </Tab>
          ))}
        </TabList>
      </section>

      {tab === 'overview' && (
        <div className={styles.columns}>
          <div className={styles.column}>
            <SectionCard title="Screening" aside={<TabLink label="Open screening" onClick={() => onTab('screening')} />}>
              {screened?.triageReason && (
                <Text>
                  <Text weight="semibold">Sorted into {screened.queue ?? 'Unscreened'}:</Text> {screened.triageReason}
                </Text>
              )}
              {!screened || screened.evidence.length === 0 ? (
                <Body1 className={styles.muted}>No evidence yet. Run matching for this requisition.</Body1>
              ) : (
                <div className={styles.verdicts} aria-label="Evidence by criterion">
                  {screened.evidence.map((e) => (
                    <div key={e.criterionId ?? e.criterion} className={styles.verdict}>
                      <Text>{e.criterion}</Text>
                      <VerdictChip verdict={e.verdict} size="small" />
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
            <SectionCard title="Video interview" aside={latestVideo ? <TabLink label="Open video interview" onClick={() => onTab('video')} /> : undefined}>
              {latestVideo ? (
                <Text>
                  <VideoChip status={latestVideo.status} size="small" /> {latestVideo.answers.length === 1 ? '1 answer' : `${latestVideo.answers.length} answers`}
                  {latestVideo.submittedAt ? ` · submitted ${formatWhen(latestVideo.submittedAt)}` : ''}
                </Text>
              ) : (
                <Body1 className={styles.muted}>No video interview yet.</Body1>
              )}
            </SectionCard>
          </div>
          <div className={styles.column}>
            {line.candidateId && <WatchlistPanel data={data} candidateId={line.candidateId} actorId={actorId} reloadKey={reloadKey} onDecided={onChanged} />}
            <Scorecards line={line} home={home} mine={mine} onOpenScorecard={onOpenScorecard} onOpenRatings={() => onTab('ratings')} />
            <Outcome line={line} />
            <OtherApplications others={others} onOpenApplication={onOpenApplication} />
          </div>
        </div>
      )}

      {tab === 'resume' && <ResumeTab data={data} requisitionId={requisitionId} applicationId={line.id} actorId={actorId} code={line.code} reloadKey={reloadKey} />}

      {tab === 'screening' && (
        <div className={styles.columns}>
          <div className={styles.column}>
            <SectionCard title="Evidence against the locked criteria">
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
          </div>
          <div className={styles.column}>
            {line.candidateId && <WatchlistPanel data={data} candidateId={line.candidateId} actorId={actorId} reloadKey={reloadKey} onDecided={onChanged} />}
            <QueueDecision data={data} actorId={actorId} candidate={screened ?? null} code={line.code} onMoved={onChanged} />
          </div>
        </div>
      )}

      {tab === 'video' && (
        <SectionCard title="Video interview">
          <VideoInterviewSection interviews={videos} users={home.users} busy={busy} onWithdraw={onWithdrawVideo} />
        </SectionCard>
      )}

      {tab === 'ratings' && (
        <RatingsTab mine={mine} onOpenScorecard={onOpenScorecard}>
          <CandidateRatings data={data} requisitionId={requisitionId} applicationId={line.id} actorId={actorId} reloadKey={reloadKey} onChanged={onChanged} />
        </RatingsTab>
      )}

      {tab === 'activity' && (
        <SectionCard title="Activity">
          <ActivityList log={log} users={home.users} codes={codes} />
        </SectionCard>
      )}
    </div>
  );
}

function TabLink({ label, onClick }: { label: string; onClick: () => void }) {
  const styles = useStyles();
  return (
    <button type="button" className={styles.link} onClick={onClick}>
      {label}
    </button>
  );
}

/** This candidate's queue moves, each through ta_Transition with the person's name and reason. */
function QueueDecision({
  data,
  actorId,
  candidate,
  code,
  onMoved,
}: {
  data: TaOsData;
  actorId: string | null;
  candidate: Board[keyof Board][number] | null;
  code: string;
  onMoved: () => void;
}) {
  const styles = useStyles();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ intent: 'success' | 'error'; text: string } | null>(null);
  const actions = offeredActions(candidate?.queue ?? null);

  const move = async (action: QueueAction) => {
    if (!candidate) return;
    setBusy(true);
    setMessage(null);
    try {
      const out = await moveCandidate(data, candidate, action, { actorId, comment: reason });
      setMessage({ intent: 'success', text: `${code} moved from ${out.from || 'Unscreened'} to ${out.to}. The move is in the activity log with your name and reason.` });
      setReason('');
      onMoved();
    } catch (e) {
      setMessage({ intent: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard title="Queue">
      <div>
        <QueueChip queue={candidate?.queue ?? null} />
      </div>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      {actions.length === 0 ? (
        <Body1 className={styles.muted}>
          {candidate?.queue ? 'Nothing to move from here.' : 'Not screened yet: run matching for this requisition, then decide here.'}
        </Body1>
      ) : (
        <>
          <Field label="Reason" required hint="Kept in the activity log with your name." className={styles.reasonField}>
            <Input value={reason} maxLength={2000} onChange={(_, d) => setReason(d.value)} />
          </Field>
          <div className={styles.actions}>
            {actions.map((a, i) => (
              <Button key={a} appearance={i === 0 ? 'primary' : 'secondary'} disabled={busy || !reason.trim()} onClick={() => void move(a)}>
                {ACTION_LABELS[a]}
              </Button>
            ))}
          </div>
        </>
      )}
      <Caption1 className={styles.muted}>Evidence, not scores: a person decides every move. There is no reject; the outcome is recorded on the Ratings tab.</Caption1>
    </SectionCard>
  );
}

/**
 * Rule 4 and independent ratings: an interviewer whose own scorecard is not in yet is asked to submit it before seeing
 * the others'. They can still look (the hiring manager may decide without their own), but it is a choice, not a default.
 */
function RatingsTab({ mine, onOpenScorecard, children }: { mine: ScorecardSummary | null; onOpenScorecard: (id: string) => void; children: ReactNode }) {
  const styles = useStyles();
  const [showAnyway, setShowAnyway] = useState(false);
  if (!mine || mine.submitted || showAnyway) return <>{children}</>;
  return (
    <SectionCard title="Submit your scorecard first">
      <Body1>
        You are interviewing this candidate and your scorecard is not in yet{mine.dueAt ? ` (due ${formatDue(mine.dueAt)})` : ''}. Rate on your own first, so
        your ratings stay independent; the other interviewers&apos; ratings are here once yours is submitted.
      </Body1>
      <div className={styles.actions}>
        <Button appearance="primary" onClick={() => onOpenScorecard(mine.id)}>
          Open your scorecard
        </Button>
        <Button appearance="secondary" onClick={() => setShowAnyway(true)}>
          Show ratings anyway
        </Button>
      </div>
    </SectionCard>
  );
}

function Scorecards({
  line,
  home,
  mine,
  onOpenScorecard,
  onOpenRatings,
}: {
  line: ApplicationLine;
  home: HomeData;
  mine: ScorecardSummary | null;
  onOpenScorecard: (id: string) => void;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const published = publishedKitVersion(home);
  return (
    <SectionCard title="Scorecards" aside={line.cards.length > 0 ? <TabLink label="Open ratings" onClick={onOpenRatings} /> : undefined}>
      {mine && (
        <div className={styles.mine} role="group" aria-label="Your scorecard">
          <Text weight="semibold" className={styles.grow}>
            Your scorecard
          </Text>
          {mine.submitted ? (
            <Chip kind="human" size="small">
              Submitted
            </Chip>
          ) : (
            <Chip kind="onTime" size="small">
              {mine.dueAt ? `Due ${formatDue(mine.dueAt)}` : 'Not submitted'}
            </Chip>
          )}
          <Button size="small" appearance={mine.submitted ? 'secondary' : 'primary'} onClick={() => onOpenScorecard(mine.id)}>
            {mine.submitted ? 'View' : 'Open'}
          </Button>
        </div>
      )}
      {line.cards.length === 0 ? (
        <Body1 className={styles.muted}>No interviewers assigned. Add them on the Ratings tab once the candidate is in Interview.</Body1>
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
  );
}

function Outcome({ line }: { line: ApplicationLine }) {
  const styles = useStyles();
  return (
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
        <Body1 className={styles.muted}>No outcome yet. The hiring manager records it on the Ratings tab once the scorecards are in.</Body1>
      )}
    </SectionCard>
  );
}

function OtherApplications({ others, onOpenApplication }: { others: ListedApplication[]; onOpenApplication: (requisitionId: string, applicationId: string) => void }) {
  const styles = useStyles();
  return (
    <SectionCard title="Other applications">
      <Caption1 className={styles.muted}>The same candidate on other requisitions. Each is screened and decided on its own; nothing from it is used here.</Caption1>
      {others.length === 0 ? (
        <Body1 className={styles.muted}>None. Only this requisition.</Body1>
      ) : (
        <ul className={styles.list} aria-label="Other applications">
          {others.map((a) => (
            <li key={a.id} className={styles.item}>
              <button type="button" className={mergeClasses(styles.link, styles.grow)} onClick={() => onOpenApplication(a.requisition.id, a.id)}>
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
  );
}
