import {
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { VideoInterview, VideoStatus } from '../../data/types';
import { formatDay, formatWhen } from '../../domain/format';
import { canWithdraw, flagText } from '../../domain/video';
import { Chip, type ChipKind } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  interview: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  spacer: { flex: 1 },
  answers: { listStyle: 'none', margin: 0, padding: 0 },
  answer: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '10px 0', borderTop: `1px solid ${C.divider}` },
  flags: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
  muted: { color: C.muted },
  comment: { whiteSpace: 'pre-wrap' },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

const VIDEO_CHIP: Record<VideoStatus, ChipKind> = {
  Invited: 'onTime',
  'In progress': 'aiDraft',
  Submitted: 'dueSoon',
  Reviewed: 'human',
  Expired: 'neutral',
  Withdrawn: 'neutral',
};

export function VideoChip({ status, size }: { status: VideoStatus | null; size?: 'small' }) {
  if (!status) return null;
  return (
    <Chip kind={VIDEO_CHIP[status]} size={size}>
      {status}
    </Chip>
  );
}

/**
 * An application's video interviews (ADR 0003), newest first: where each stands, and each answer with the moments
 * the proctoring flagged. Flags point a reviewer at a moment to watch; they are not counted and decide nothing.
 */
export function VideoInterviewSection({
  interviews,
  users,
  busy,
  onWithdraw,
}: {
  interviews: VideoInterview[];
  users: Record<string, string>;
  busy: boolean;
  onWithdraw: (v: VideoInterview) => void;
}) {
  const styles = useStyles();
  if (interviews.length === 0) {
    return <Body1 className={styles.muted}>No video interview yet. A shortlisted candidate is invited from the interview site.</Body1>;
  }
  return (
    <>
      {interviews.map((v) => {
        const dates = [
          v.invitedAt && `Invited ${formatDay(v.invitedAt)}`,
          v.expiresAt && canWithdraw(v) && `link expires ${formatDay(v.expiresAt)}`,
          v.submittedAt && `submitted ${formatWhen(v.submittedAt)}`,
          v.reviewedAt && `reviewed by ${(v.reviewedById && users[v.reviewedById]) || 'a reviewer'} ${formatWhen(v.reviewedAt)}`,
        ].filter(Boolean);
        return (
          <div key={v.id} className={styles.interview} role="group" aria-label={`Video interview ${v.status ?? ''}`.trim()}>
            <div className={styles.head}>
              <VideoChip status={v.status} />
              {v.kitVersion !== null && <Caption1 className={styles.muted}>Kit v{v.kitVersion}</Caption1>}
              <span className={styles.spacer} />
              {canWithdraw(v) && (
                <Button size="small" appearance="secondary" disabled={busy} onClick={() => onWithdraw(v)}>
                  Withdraw invite
                </Button>
              )}
            </div>
            {dates.length > 0 && <Caption1 className={styles.muted}>{dates.join(' · ')}</Caption1>}
            {v.reviewComment && <Text className={styles.comment}>{v.reviewComment}</Text>}
            {v.answers.length > 0 && (
              <>
                <ol className={styles.answers} aria-label="Answers">
                  {v.answers.map((a) => (
                    <li key={a.id} className={styles.answer} aria-label={`Answer ${a.ordinal ?? ''}`.trim()}>
                      <Text>
                        <Text weight="semibold">Q{a.ordinal ?? '?'}</Text> {a.question ?? 'Question not found'}
                      </Text>
                      {a.endedAt && <Caption1 className={styles.muted}>Answered {formatWhen(a.endedAt)}</Caption1>}
                      {a.flags.length === 0 ? (
                        <Caption1 className={styles.muted}>Nothing flagged</Caption1>
                      ) : (
                        <div className={styles.flags}>
                          {[...a.flags]
                            .sort((x, y) => x.startMs - y.startMs)
                            .map((f) => (
                            <Chip key={`${f.kind}-${f.startMs}`} kind="partly" size="small">
                              {flagText(f)}
                            </Chip>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
                <Caption1 className={styles.muted}>
                  Flags mark moments to watch, not findings: a reviewer watches each one and judges it. Watching answers and marking the interview reviewed
                  happen on the interview site.
                </Caption1>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Withdraw takes back the invite through ta_Transition; the candidate's link stops working. */
export function WithdrawVideoDialog({
  code,
  busy,
  error,
  onWithdraw,
  onCancel,
}: {
  code: string;
  busy: boolean;
  error: string | null;
  onWithdraw: (reason: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Withdraw {code}&apos;s video interview?</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>The candidate&apos;s link stops working. Answers already recorded stay. This cannot be undone; invite them again if needed.</Body1>
            <Field label="Reason" required hint="Kept in the activity log.">
              <Textarea value={reason} onChange={(_, d) => setReason(d.value)} resize="vertical" />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !reason.trim()} onClick={() => onWithdraw(reason.trim())}>
              Withdraw invite
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
