import { makeStyles } from '@fluentui/react-components';
import { useState } from 'react';
import type { HomeData, InterviewRow, Outcome, TaOsData, VideoInterview, WatchlistFlag } from '../../data/types';
import type { BoardApplication } from '../../domain/board';
import type { ApplicationLine } from '../../domain/candidates';
import { daysSince, formatDay, formatWhen, plural } from '../../domain/format';
import { RECOMMENDATION_WORD, outcomeWord, watchlistChip } from '../../domain/pipeline';
import { recordOutcome } from '../../domain/ratings';
import { T } from '../../tokens';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip, type ChipKind } from '../ui/Chip';
import { DecisionForm } from '../ui/DecisionForm';
import { BackLink, PageHead } from '../ui/PageHead';
import { useTask } from './taskStyles';

const useStyles = makeStyles({
  card: { padding: '12px 0', borderTop: `1px solid ${T.color.divider}`, display: 'flex', flexDirection: 'column', gap: '6px' },
  feedback: { margin: 0, fontSize: T.type.meta, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
});

const RECOMMENDATION_CHIP: Record<string, ChipKind> = { 'Move ahead': 'met', Hold: 'partly', Reject: 'notMet' };

/**
 * Record outcome (design N): each interviewer's recommendation and feedback as they wrote them, side by side and
 * never counted or totalled, then the hiring manager's Proceed, Hold or Do not proceed with a reason. The outcome goes
 * through the "TA - App record outcome" flow, which logs it with their name.
 */
export function OutcomePage({
  data,
  line,
  home,
  screened,
  flag,
  interviews,
  video,
  actorId,
  now,
  alsoReady,
  onBack,
  onOpenResume,
  onOpenJourney,
  onOpenVideo,
  onRecorded,
}: {
  data: TaOsData;
  line: ApplicationLine;
  home: HomeData;
  screened: BoardApplication | null;
  flag: WatchlistFlag | null;
  interviews: InterviewRow[];
  video: VideoInterview | null;
  actorId: string | null;
  now: Date;
  /** Other candidates on the requisition whose scorecards are all in. */
  alsoReady: string[];
  onBack: () => void;
  onOpenResume: () => void;
  onOpenJourney: () => void;
  onOpenVideo: () => void;
  onRecorded: (text: string) => void;
}) {
  const task = useTask();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = interviews.filter((v) => v.applicationId === line.id && v.status !== 'Cancelled');
  const fedBack = live.filter((v) => v.status === 'Feedback submitted');
  const older = line.cards.filter((c) => c.submitted).length;
  const who = (id: string | null) => (id && home.users[id]) || 'Interviewer';
  const hmId = home.requisition.hiringManagerId;
  const must = (screened?.evidence ?? []).filter((e) => e.mustHave);
  const count = (v: string) => must.filter((e) => e.verdict === v).length;
  const partly = must.filter((e) => e.verdict !== 'Met');
  const move = home.log.filter((l) => l.applicationId === line.id && l.action === 'MoveToInterview').sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))[0];
  const lastIn = fedBack.map((v) => v.submittedAt).filter(Boolean).sort().pop();
  const waitedDays = daysSince(lastIn, now);
  const ready = fedBack.length > 0 || older > 0;
  const allIn = live.length > 0 && fedBack.length === live.length;

  const record = async (decision: Outcome, reason: string) => {
    setBusy(true);
    setError(null);
    try {
      await recordOutcome(data, { applicationId: line.id, kitId: home.kit?.status === 'Published' ? home.kit.id : null, decision, reason, actorId });
      onRecorded(`${outcomeWord(decision)} recorded for ${line.code}. It is in the activity log with your name and reason.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className={task.root} role="region" aria-label={`Record outcome for ${line.code}`}>
      <BackLink to={`${home.requisition.name} pipeline`} onClick={onBack} />
      <PageHead
        title={`Record outcome · ${line.code}`}
        chip={
          line.outcome ? (
            <Chip kind="human">{outcomeWord(line.outcome.action)}</Chip>
          ) : allIn ? (
            <Chip kind="met">{live.length === 1 ? 'Scorecard in' : `All ${live.length} scorecards in`}</Chip>
          ) : (
            <Chip kind="partly">{`${fedBack.length} of ${live.length} ${live.length === 1 ? 'scorecard' : 'scorecards'} in`}</Chip>
          )
        }
        sub={[
          `${home.requisition.code} ${home.requisition.name}`,
          `this is the hiring manager's decision${hmId && home.users[hmId] ? ` (${home.users[hmId]}${hmId === actorId ? ', you' : ''})` : ''}`,
          !line.outcome && allIn && waitedDays !== null && waitedDays > 0 ? `waiting ${plural(waitedDays, 'day')}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <Button onClick={onOpenResume}>Open resume</Button>
      </PageHead>
      <div className={task.columns}>
        <div className={task.main}>
          <Card padded className={task.stack} label="Scorecards">
            <p className={task.label}>Scorecards</p>
            {live.length === 0 && older === 0 && <p className={task.text}>No interview yet. Schedule one on the candidate&apos;s journey; the outcome follows the interviewer&apos;s scorecard.</p>}
            {live.map((v) => (
              <div key={v.id} className={styles.card}>
                <div className={task.row} style={{ borderTop: 'none', padding: 0 }}>
                  <span className={task.grow}>
                    <span className={task.strong}>{who(v.interviewerId)}</span>
                    <span className={task.k}>
                      {' · '}
                      {v.status === 'Feedback submitted' ? `submitted ${formatWhen(v.submittedAt)}` : v.scheduledAt ? `interview ${formatWhen(v.scheduledAt)}` : 'no date'}
                    </span>
                  </span>
                  {v.status === 'Feedback submitted' ? (
                    v.recommendation ? (
                      <Chip kind={RECOMMENDATION_CHIP[v.recommendation] ?? 'neutral'}>Recommends: {RECOMMENDATION_WORD[v.recommendation]}</Chip>
                    ) : (
                      <Chip kind="neutral">No recommendation given</Chip>
                    )
                  ) : (
                    <Chip kind="partly">Scorecard not in yet</Chip>
                  )}
                </div>
                {v.feedback && <p className={styles.feedback}>{v.feedback}</p>}
              </div>
            ))}
            {older > 0 && <p className={task.text}>{plural(older, 'older scorecard')} on an interview kit {older === 1 ? 'was' : 'were'} submitted before interviews used this form.</p>}
            {video && (
              <div className={task.row}>
                <span className={task.grow}>
                  <span className={task.strong}>Video interview</span>
                  <span className={task.k}> · {video.status === 'Submitted' || video.status === 'Reviewed' ? 'submitted by the candidate' : (video.status ?? 'invited').toLowerCase()}</span>
                </span>
                <button type="button" className={task.link} onClick={onOpenVideo}>
                  View
                </button>
              </div>
            )}
            <p className={task.text}>Recommendations are shown as each interviewer gave them. They are never counted, averaged or ranked.</p>
          </Card>
          <Card padded className={task.stack} label="Outcome">
            {line.outcome ? (
              <>
                <p className={task.label}>Outcome</p>
                <p className={task.text}>
                  <span className={task.strong}>
                    {line.outcome.by ?? 'Someone'} recorded {outcomeWord(line.outcome.action)}
                  </span>
                  {line.outcome.at ? ` on ${formatDay(line.outcome.at)}` : ''}
                  {line.outcome.reason ? `. Reason given: “${line.outcome.reason}”` : ''}.
                </p>
              </>
            ) : !ready ? (
              <>
                <p className={task.label}>Outcome</p>
                <p className={task.text}>The outcome is recorded once at least one interviewer&apos;s scorecard is in.</p>
              </>
            ) : (
              <DecisionForm<Outcome>
                legend="Outcome"
                options={[
                  { value: 'Proceed', label: 'Proceed', detail: 'Move forward with this candidate.' },
                  { value: 'Hold', label: 'Hold', detail: 'Keep in the pipeline for now.' },
                  { value: 'Close', label: 'Do not proceed', detail: 'Close this application.' },
                ]}
                note={`${allIn || live.length === 0 ? '' : `${live.length - fedBack.length === 1 ? '1 scorecard is' : `${live.length - fedBack.length} scorecards are`} not in yet; you can still decide. `}Recording the outcome is written to the activity log with your name. The candidate stays shown by ID: TA OS holds no names.`}
                aside={alsoReady.length ? `Also ready for an outcome: ${alsoReady.join(', ')}.` : undefined}
                submitLabel="Record outcome"
                busy={busy}
                error={error}
                onSubmit={(d, reason) => void record(d, reason)}
                onLater={onBack}
              />
            )}
          </Card>
        </div>
        <Card padded title="The journey so far" className={task.side}>
          <dl>
            {(
              [
                ['Watchlist', (watchlistChip(flag)?.text ?? 'Not checked').replace(/^Watchlist /, '').replace(/^./, (c) => c.toUpperCase())],
                ['AI match', must.length ? [[count('Met'), 'met'], [count('Partly met'), 'partly'], [count('Unclear'), 'unclear']].filter(([n]) => (n as number) > 0).map(([n, w]) => `${n} ${w}`).join(' · ') : 'Not run'],
                ...partly.map((e) => [e.verdict === 'Partly met' ? 'Partly met' : 'Unclear', e.criterion] as const),
                ['Recruiter screen', move ? `To interview · ${formatDay(move.occurredAt)}` : '—'],
                ['Interview', live.length ? plural(new Set(live.map((v) => v.interviewerId)).size, 'interviewer') : 'None'],
              ] as (readonly [string, string])[]
            ).map(([k, v], i) => (
              <div key={`${k}${i}`} className={task.kv}>
                <dt className={task.k}>{k}</dt>
                <dd className={task.v}>{v}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className={task.link} onClick={onOpenJourney}>
            Open the full journey
          </button>
        </Card>
      </div>
    </div>
  );
}
