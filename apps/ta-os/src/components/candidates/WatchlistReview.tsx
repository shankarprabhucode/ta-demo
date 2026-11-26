import { MessageBar, MessageBarBody } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import type { TaOsData, WatchlistDecision, WatchlistEntryRow, WatchlistFlag } from '../../data/types';
import { formatDay, formatWhen, plural } from '../../domain/format';
import { LIST_LABEL } from '../../domain/pipeline';
import { severe } from '../../domain/watchlist';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { DecisionForm } from '../ui/DecisionForm';
import { BackLink, PageHead } from '../ui/PageHead';
import { useTask } from './taskStyles';

/**
 * A watchlist match, reviewed by a person (design M): the resume line beside the watchlist entry, then Clear it or
 * Confirm it with a reason. The check only flags; ta_CheckWatchlist records the decision once for every application of
 * the candidate. A confirmed match stays out of Interview until someone clears it (the kernel's rule, said here).
 */
export function WatchlistReview({
  data,
  candidateId,
  code,
  backTo,
  actorId,
  flag,
  applications,
  next,
  onBack,
  onOpenResume,
  onDecided,
  onRefresh,
}: {
  data: TaOsData;
  candidateId: string;
  code: string;
  /** Where the back link goes: "Candidate C-1022". */
  backTo: string;
  actorId: string | null;
  flag: WatchlistFlag | null;
  /** How many applications the candidate has: the decision counts for each. */
  applications: number;
  /** The next candidate on this requisition with a match to review. */
  next: { code: string; hits: number } | null;
  onBack: () => void;
  onOpenResume: () => void;
  /** After the decision is recorded; `toNext` when the person asked to go on to the next match. */
  onDecided: (toNext: boolean) => void;
  /** Reads the check again: asked for when the kernel refuses a decision, most often because the check changed. */
  onRefresh: () => void;
}) {
  const task = useTask();
  const [entries, setEntries] = useState<WatchlistEntryRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // The entry's aliases, place and date; the match itself reads without them.
    data
      .listWatchlistEntries()
      .then((rows) => !cancelled && setEntries(rows))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);

  const hits = [...(flag?.hits ?? [])].sort((a, b) => Number(severe(b)) - Number(severe(a)));
  const decide = async (decision: WatchlistDecision, reason: string) => {
    setBusy(true);
    setError(null);
    try {
      await data.decideWatchlist(candidateId, decision, reason, actorId);
      onDecided(!!next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
      onRefresh();
    }
  };
  const chip = !flag || flag.status === null || flag.status === 'Clear' ? { kind: 'met' as const, text: 'Clear' } : flag.decision === 'Cleared' ? { kind: 'human' as const, text: 'Cleared' } : flag.decision === 'Confirmed' ? { kind: 'notMet' as const, text: 'Confirmed' } : { kind: 'partly' as const, text: 'Needs review' };

  return (
    <div className={task.root} role="region" aria-label={`Watchlist match for ${code}`}>
      <BackLink to={backTo} onClick={onBack} />
      <PageHead
        title={`Watchlist match · ${code}`}
        chip={<Chip kind={chip.kind}>{chip.text}</Chip>}
        sub={[
          flag?.checkedAt ? `Found ${formatWhen(flag.checkedAt)}` : null,
          `${plural(hits.length, 'watchlist entry', 'watchlist entries')} in the resume`,
          applications > 1 ? `applies to all ${applications} of this candidate's applications` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <Button onClick={onOpenResume}>Open resume</Button>
      </PageHead>
      <div className={task.note}>A match is only a flag. Nobody is rejected by the check: you decide whether it is the same organisation and what happens next.</div>
      {error && hits.length === 0 && (
        <MessageBar intent="warning">
          <MessageBarBody>Your decision was not recorded: the check was run again after this page opened and no longer finds a match. {error}</MessageBarBody>
        </MessageBar>
      )}
      {hits.length === 0 && (
        <Card padded className={task.stack} label="No match">
          <p className={task.text}>No employer or university on the watchlists appears in this candidate&apos;s resume.</p>
        </Card>
      )}
      {hits.map((h) => {
        const entry = entries.find((e) => e.id === h.entryId) ?? null;
        const place = entry ? [entry.address, entry.city, entry.state].filter(Boolean).join(', ') : '';
        return (
          <div key={h.entryId} className={task.columns} role="group" aria-label={`Match: ${h.entry}`}>
            <Card padded className={task.half} label="In the resume">
              <p className={task.label}>In the resume</p>
              <blockquote className={task.quote}>{h.line}</blockquote>
              <p className={task.text}>
                {h.strength === 'Match' ? 'Matched' : 'Possibly matched'} on “{h.matched}”{h.matched !== h.entry ? ', one of its other names' : ''}. Open the resume to see the lines around it.
              </p>
            </Card>
            <Card padded className={task.half} label="On the watchlist">
              <p className={task.label}>On the watchlist</p>
              <div className={task.chips}>
                <span className={task.h3}>{h.entry}</span>
                <Chip kind={h.strength === 'Match' ? 'notMet' : 'partly'} size="small">
                  {h.strength}
                </Chip>
              </div>
              <dl>
                {(
                  [
                    ['Also known as', entry?.aliases || '—'],
                    ['List', h.list ? LIST_LABEL[h.list] : '—'],
                    ['Level', h.colour || entry?.colour || '—'],
                    ['Do not hire', h.dnh || entry?.dnh || '—'],
                    ['Place', place || '—'],
                    ['Listed', entry?.listedAt ? formatDay(entry.listedAt) : '—'],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className={task.kv}>
                    <dt className={task.k}>{k}</dt>
                    <dd className={task.v}>{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        );
      })}
      {hits.length > 0 && (
        <Card padded className={task.stack} label="Your call">
          {flag?.decision && (
            <p className={task.text}>
              <span className={task.strong}>
                {flag.decidedBy ?? 'Someone'} {flag.decision === 'Cleared' ? 'cleared' : 'confirmed'} this match
              </span>
              {flag.decidedAt ? ` on ${formatWhen(flag.decidedAt)}` : ''}
              {flag.reason ? `. Reason given: “${flag.reason}”` : ''}. Recording again replaces that decision.
            </p>
          )}
          <DecisionForm<WatchlistDecision>
            legend="Your call"
            options={[
              { value: 'Cleared', label: 'Clear it', detail: 'Not the same organisation, or not relevant. The candidate carries on as normal.' },
              { value: 'Confirmed', label: 'Confirm it', detail: 'It is the same organisation. The flag stays on the candidate, and they cannot be moved to Interview until someone clears it.' },
            ]}
            note="Your decision is written to the activity log with your name. Confirming does not reject the candidate: the recruiter and hiring manager see the flag and decide what happens next."
            aside={next ? `Next in the queue: ${next.code}, ${plural(next.hits, 'match', 'matches')}.` : undefined}
            submitLabel={next ? 'Record and go to next' : 'Record decision'}
            busy={busy || !actorId}
            error={error}
            onSubmit={(d, reason) => void decide(d, reason)}
            onLater={onBack}
          />
        </Card>
      )}
    </div>
  );
}
