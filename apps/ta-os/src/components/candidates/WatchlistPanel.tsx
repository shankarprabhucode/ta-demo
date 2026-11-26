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
  Radio,
  RadioGroup,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ShieldError20Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { TaOsData, WatchlistDecision, WatchlistFlag } from '../../data/types';
import { formatWhen } from '../../domain/format';
import { decisionProblem, severe } from '../../domain/watchlist';
import { SectionCard } from '../page/Page';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  muted: { color: C.muted },
  hits: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  hit: { display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '12px', borderLeft: `3px solid ${C.notMet.border}` },
  possible: { borderLeft: `3px dashed ${C.partly.border}` },
  line: { fontFamily: 'inherit', fontStyle: 'italic', color: C.text },
  chips: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

/**
 * The candidate's watchlist check (ADR 0012, 0013): the employers and universities on the TA team's watchlists that the
 * kernel found in the person's newest redacted resume, each with the resume line. A person clears or confirms a hit once
 * for every application; the system never rejects, and a hit keeps the candidate out of Interview until it is cleared.
 */
export function WatchlistPanel({
  data,
  candidateId,
  actorId,
  reloadKey,
  onDecided,
}: {
  data: TaOsData;
  candidateId: string;
  actorId: string | null;
  reloadKey: number;
  onDecided?: () => void;
}) {
  const styles = useStyles();
  const [flag, setFlag] = useState<{ id: string; value: WatchlistFlag } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState(false);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .readWatchlistFlag(candidateId)
      .then((value) => !cancelled && setFlag({ id: candidateId, value }))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, candidateId, reloadKey, loads]);

  const current = flag?.id === candidateId ? flag.value : null;
  const hit = current?.status === 'Match' || current?.status === 'Possible match';

  return (
    <SectionCard
      title="Watchlist check"
      icon={<ShieldError20Regular />}
      aside={current && <StatusChip flag={current} />}
    >
      {error && <Body1 role="alert">{error}</Body1>}
      {!current && !error && <Spinner size="tiny" label="Checking the watchlist result" />}
      {current && current.status === null && <Body1 className={styles.muted}>Not checked yet: the check runs when the resume is read and redacted.</Body1>}
      {current && current.status === 'Clear' && (
        <Body1 className={styles.muted}>
          No employer or university on the watchlists was found in the resume
          {current.entries !== null ? ` (${current.entries} entries checked` : ''}
          {current.entries !== null && current.checkedAt ? `, ${formatWhen(current.checkedAt)})` : current.entries !== null ? ')' : ''}.
        </Body1>
      )}
      {current && hit && (
        <>
          <ul className={styles.hits} aria-label="Watchlist hits">
            {[...current.hits]
              .sort((a, b) => Number(severe(b)) - Number(severe(a)))
              .map((h) => (
                <li key={h.entryId} className={h.strength === 'Match' ? styles.hit : `${styles.hit} ${styles.possible}`}>
                  <div className={styles.chips}>
                    <Text weight="semibold">{h.entry}</Text>
                    <Chip kind={h.strength === 'Match' ? 'notMet' : 'partly'} size="small">
                      {h.strength}
                    </Chip>
                    {h.list && <Chip kind="neutral" size="small">{h.list}</Chip>}
                    {h.colour && <Chip kind="neutral" size="small">Colour {h.colour}</Chip>}
                    {h.dnh && <Chip kind={/^(yes|y)$/i.test(h.dnh) ? 'compliance' : 'neutral'} size="small">DNH {h.dnh}</Chip>}
                  </div>
                  <Caption1 className={styles.muted}>Resume line{h.matched !== h.entry ? ` (matched "${h.matched}")` : ''}:</Caption1>
                  <q className={styles.line}>{h.line}</q>
                </li>
              ))}
          </ul>
          {current.decision ? (
            <Body1>
              <Text weight="semibold">{current.decision === 'Cleared' ? 'Cleared' : 'Confirmed'}</Text>
              {current.decidedAt ? ` ${formatWhen(current.decidedAt)}` : ''}
              {current.reason ? `: ${current.reason}` : ''}
              {current.decision === 'Confirmed' ? ' The candidate stays out of Interview until the hit is cleared.' : ''}
            </Body1>
          ) : (
            <Body1 className={styles.muted}>A person decides once for every application: clear the hit (a different organisation, or verified) or confirm it. Interview waits for the decision.</Body1>
          )}
          <div className={styles.actions}>
            <Button appearance={current.decision ? 'secondary' : 'primary'} disabled={!actorId} onClick={() => setDeciding(true)}>
              {current.decision ? 'Change decision' : 'Record decision'}
            </Button>
          </div>
        </>
      )}
      {deciding && current && (
        <DecisionDialog
          initial={current.decision}
          onCancel={() => setDeciding(false)}
          onSave={async (decision, reason) => {
            await data.decideWatchlist(candidateId, decision, reason, actorId);
            setDeciding(false);
            setLoads((n) => n + 1);
            onDecided?.();
          }}
        />
      )}
    </SectionCard>
  );
}

/** Clear, Possible match or Match, with the decision when there is one. */
export function StatusChip({ flag }: { flag: WatchlistFlag }) {
  if (flag.status === null) return <Chip kind="neutral" size="small">Not checked</Chip>;
  if (flag.status === 'Clear') return <Chip kind="met" size="small">Clear</Chip>;
  if (flag.decision === 'Cleared') return <Chip kind="human" size="small">{flag.status} · cleared</Chip>;
  if (flag.decision === 'Confirmed') return <Chip kind="compliance" size="small">{flag.status} · confirmed</Chip>;
  return <Chip kind={flag.status === 'Match' ? 'notMet' : 'partly'} size="small">{flag.status} · to review</Chip>;
}

function DecisionDialog({
  initial,
  onCancel,
  onSave,
}: {
  initial: WatchlistDecision | null;
  onCancel: () => void;
  onSave: (decision: WatchlistDecision, reason: string) => Promise<void>;
}) {
  const styles = useStyles();
  const [decision, setDecision] = useState<WatchlistDecision | null>(initial);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = decisionProblem(decision, reason);

  const save = async () => {
    setTried(true);
    if (problem || !decision) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(decision, reason);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Watchlist decision</DialogTitle>
          <DialogContent className={styles.form}>
            <RadioGroup value={decision ?? ''} onChange={(_, d) => setDecision(d.value as WatchlistDecision)} aria-label="Decision">
              <Radio value="Cleared" label="Cleared: a different organisation, or verified" />
              <Radio value="Confirmed" label="Confirmed: refer to background verification" />
            </RadioGroup>
            <Field
              label="Reason"
              required={decision === 'Cleared'}
              hint="Recorded in the activity log; say what you checked."
              validationMessage={tried && problem ? problem : undefined}
            >
              <Textarea value={reason} maxLength={1000} onChange={(_, d) => setReason(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={() => void save()}>
              Save decision
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
