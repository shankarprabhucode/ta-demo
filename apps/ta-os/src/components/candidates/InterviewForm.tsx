import { useState } from 'react';
import type { InterviewRow, Recommendation, TaOsData } from '../../data/types';
import type { CriterionEvidence } from '../../domain/board';
import { formatWhen } from '../../domain/format';
import { submitFeedback } from '../../domain/interviews';
import { RECOMMENDATION_WORD, shortCriterion } from '../../domain/pipeline';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip, VerdictChip } from '../ui/Chip';
import { DecisionForm } from '../ui/DecisionForm';
import { BackLink, PageHead } from '../ui/PageHead';
import { useTask } from './taskStyles';

/**
 * The interviewer's form (design I, in ADR 0015's shape): what the resume showed per criterion, to know what to
 * probe, then the interviewer's own recommendation and written feedback. No rating per criterion and nothing filled
 * in by the AI. The same form goes out as a card in Teams; ta_Transition SubmitFeedback checks both parts.
 */
export function InterviewForm({
  data,
  interview,
  code,
  requisition,
  interviewer,
  evidence,
  actorId,
  backTo,
  onBack,
  onOpenResume,
  onSubmitted,
}: {
  data: TaOsData;
  interview: InterviewRow;
  code: string;
  /** "Senior data engineer · REQ-1000". */
  requisition: string;
  interviewer: string;
  /** The AI match per criterion, when the page has it. */
  evidence: CriterionEvidence[];
  actorId: string | null;
  backTo: string;
  onBack: () => void;
  onOpenResume?: () => void;
  onSubmitted: (text: string) => void;
}) {
  const task = useTask();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = !!actorId && actorId === interview.interviewerId;
  const done = interview.status === 'Feedback submitted';
  const today = !!interview.scheduledAt && new Date(interview.scheduledAt).toDateString() === new Date().toDateString();
  const must = evidence.filter((e) => e.mustHave);
  const nice = evidence.filter((e) => !e.mustHave);
  const probe = must.filter((e) => e.verdict !== 'Met');

  const submit = async (recommendation: Recommendation, feedback: string) => {
    setBusy(true);
    setError(null);
    try {
      await submitFeedback(data, interview, recommendation, feedback, actorId);
      onSubmitted(`Your scorecard for ${code} is in. The hiring manager records the outcome.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const list = (label: string, rows: CriterionEvidence[]) =>
    rows.length > 0 && (
      <>
        <p className={task.label}>{label}</p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }} aria-label={label}>
          {rows.map((e) => (
            <li key={e.criterionId ?? e.criterion} className={task.row}>
              <span className={task.grow}>
                {e.criterion}
                {e.evidenceRule && (
                  <span className={task.k}>
                    <br />
                    {e.evidenceRule}
                  </span>
                )}
              </span>
              <span className={task.chips}>
                <span className={task.k}>Resume:</span>
                <VerdictChip verdict={e.verdict} size="small" />
              </span>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <div className={task.root} role="region" aria-label={`Interview form for ${code}`}>
      <BackLink to={backTo} onClick={onBack} />
      <PageHead
        title={`Interview form · Candidate ${code}`}
        chip={done ? <Chip kind="met">Scorecard in</Chip> : today ? <Chip kind="info">Interview today</Chip> : interview.status === 'Cancelled' ? <Chip kind="neutral">Cancelled</Chip> : undefined}
        sub={[requisition, interview.scheduledAt ? formatWhen(interview.scheduledAt) : null, mine ? 'you are the interviewer' : `interviewer: ${interviewer}`].filter(Boolean).join(' · ')}
      >
        {onOpenResume && <Button onClick={onOpenResume}>Open resume</Button>}
      </PageHead>
      {probe.length > 0 && (
        <div className={task.note}>
          <span className={task.strong}>Worth probing.</span> From the resume, {probe.map((e) => `${shortCriterion(e.criterion, 6)} was ${e.verdict === 'Partly met' ? 'only partly met' : 'unclear'}`).join(', and ')}. The AI sorted the evidence; the recommendation is yours.
        </div>
      )}
      {evidence.length > 0 && (
        <Card padded className={task.stack} label="What the resume showed">
          {list('Must have', must)}
          {list('Nice to have', nice)}
        </Card>
      )}
      <Card padded className={task.stack} label="Your recommendation">
        {done ? (
          <>
            <p className={task.label}>{mine ? 'Your recommendation' : 'Recommendation'}</p>
            <p className={task.text}>
              <span className={task.strong}>{interview.recommendation ? RECOMMENDATION_WORD[interview.recommendation] : 'No recommendation given'}</span>
              {interview.submittedAt ? ` · submitted ${formatWhen(interview.submittedAt)}` : ''}
            </p>
            {interview.feedback && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{interview.feedback}</p>}
          </>
        ) : !mine || interview.status !== 'Scheduled' ? (
          <p className={task.text}>{interview.status === 'Cancelled' ? 'This interview was cancelled.' : `Only the interviewer, ${interviewer}, fills in this form.`}</p>
        ) : (
          <DecisionForm<Recommendation>
            legend="Your recommendation"
            options={[
              { value: 'Move ahead', label: 'Proceed' },
              { value: 'Hold', label: 'Hold' },
              { value: 'Reject', label: 'Do not proceed' },
            ]}
            reasonLabel="Feedback"
            reasonMissing="Write your feedback: what you heard that supports your recommendation."
            reasonPlaceholder="What you heard that supports your recommendation (required)."
            note="Your scorecard goes back to GTAOS with your name. It is a recommendation: the hiring manager records the outcome once every scorecard is in."
            submitLabel="Submit scorecard"
            laterLabel="Not now"
            busy={busy}
            error={error}
            onSubmit={(r, text) => void submit(r, text)}
            onLater={onBack}
          />
        )}
      </Card>
      <p className={task.text}>The candidate is shown by ID.</p>
    </div>
  );
}
