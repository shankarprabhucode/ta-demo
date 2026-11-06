import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
  Field,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  Spinner,
  Subtitle2,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import { AssignDialog } from '../components/ratings/AssignDialog';
import type { Outcome, Rating, RatingsData, TaOsData } from '../data/types';
import { OUTCOMES } from '../data/types';
import { buildGrid, outcomeBlocker, ratingsCandidates, recordOutcome } from '../domain/ratings';
import { canRemove, checkAssign } from '../domain/scorecards';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  layout: { display: 'grid', gridTemplateColumns: '220px 1fr', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}` },
  main: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, minWidth: 0 },
  tableWrap: { overflowX: 'auto' },
  pending: { color: tokens.colorNeutralForeground3, fontStyle: 'italic' },
  discuss: { backgroundColor: tokens.colorPaletteMarigoldBackground1 },
  cell: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, padding: `${tokens.spacingVerticalXS} 0` },
  muted: { color: tokens.colorNeutralForeground3 },
  notes: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacingHorizontalM },
  outcome: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, maxWidth: '560px' },
});

const RATING_COLOR: Record<Rating, 'danger' | 'warning' | 'success' | 'brand'> = {
  '1 Below bar': 'danger',
  '2 Partly meets': 'warning',
  '3 Meets': 'success',
  '4 Exceeds': 'brand',
};

type Message = { intent: 'success' | 'error'; text: string };

export function RatingsReview({
  data,
  requisitionId,
  actorId,
  reloadKey,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
}) {
  const styles = useStyles();
  const [ratings, setRatings] = useState<RatingsData | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [decision, setDecision] = useState<Outcome | null>(null);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);
  const [assigning, setAssigning] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [assignError, setAssignError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadRatings(requisitionId)
      .then((r) => !cancelled && setRatings(r))
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const candidates = useMemo(() => (ratings ? ratingsCandidates(ratings) : []), [ratings]);
  const current = candidates.find((c) => c.id === candidateId) ?? candidates[0] ?? null;
  const grid = useMemo(() => (ratings && current ? buildGrid(ratings, current.id) : null), [ratings, current]);

  if (!ratings) return <Spinner className={styles.root} label="Loading ratings" />;

  const select = (id: string) => {
    setCandidateId(id);
    setDecision(null);
    setReason('');
    setFormError(null);
  };

  const publishedKit = [...ratings.kits].filter((k) => k.status === 'Published').sort((a, b) => b.version - a.version)[0] ?? null;

  const openAssign = async () => {
    setAssignError(null);
    setAssigning(true);
    try {
      setPeople(await data.listPeople());
    } catch (e) {
      setAssignError(errorText(e));
    }
  };

  const assign = async (person: { id: string; name: string } | null, dueDate: string) => {
    if (!current) return;
    setBusy(true);
    setAssignError(null);
    try {
      checkAssign(ratings.scorecards, current.id, publishedKit?.id ?? null, person?.id ?? null);
      await data.createScorecard({
        requisitionId,
        candidateId: current.id,
        candidateCode: current.code,
        kitId: publishedKit!.id,
        interviewerId: person!.id,
        interviewerName: person!.name,
        dueAt: dueDate ? new Date(`${dueDate}T17:00:00`).toISOString() : null,
      });
      setAssigning(false);
      setMessage({ intent: 'success', text: `${person!.name} added as an interviewer for ${current.code}.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setAssignError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (scorecardId: string, interviewer: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await data.removeScorecard(scorecardId);
      setMessage({ intent: 'success', text: `${interviewer}'s pending scorecard removed.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!current) return;
    setBusy(true);
    setFormError(null);
    try {
      await recordOutcome(data, { candidateId: current.id, kitId: grid?.kit?.id ?? null, decision, reason, actorId });
      setMessage({ intent: 'success', text: `${decision} recorded for ${current.code}.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.root}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <Caption1 className={styles.muted}>
        Panel members: submit your own scorecard before opening this view, so your ratings stay independent.
      </Caption1>
      {candidates.length === 0 ? (
        <Body1>No candidates in Interview yet.</Body1>
      ) : (
        <div className={styles.layout}>
          <nav className={styles.list} aria-label="Candidates">
            {candidates.map((c) => (
              <Card
                key={c.id}
                size="small"
                className={mergeClasses(c.id === current?.id && styles.selected)}
                onClick={() => select(c.id)}
                aria-current={c.id === current?.id}
              >
                <Text weight="semibold">{c.code}</Text>
                <Caption1 className={styles.muted}>
                  {c.submitted} of {c.expected} scorecards submitted
                </Caption1>
                {c.outcome && (
                  <Badge appearance="tint" color={c.outcome.decision === 'Proceed' ? 'success' : c.outcome.decision === 'Close' ? 'danger' : 'warning'}>
                    {c.outcome.decision}
                  </Badge>
                )}
              </Card>
            ))}
          </nav>
          {current && grid && (
            <div className={styles.main}>
              <div>
                <Subtitle2>
                  {current.code}
                  {grid.kit ? ` · interview kit v${grid.kit.version}` : ''}
                </Subtitle2>{' '}
                <Button size="small" disabled={busy} onClick={() => void openAssign()}>
                  Add interviewer
                </Button>
              </div>
              {grid.columns.length === 0 ? (
                <Body1 className={styles.muted}>No scorecards for this candidate yet.</Body1>
              ) : (
                <div className={styles.tableWrap}>
                  <Table aria-label="Ratings side by side" size="small">
                    <TableHeader>
                      <TableRow>
                        <TableHeaderCell>Criterion</TableHeaderCell>
                        {grid.columns.map((col) => (
                          <TableHeaderCell key={col.scorecardId}>
                            <div className={styles.cell}>
                              <Text weight="semibold">{col.interviewer}</Text>
                              <Caption1 className={col.submitted ? styles.muted : styles.pending}>
                                {col.submitted ? `Submitted ${formatTime(col.submittedAt)}` : `Pending${col.dueAt ? `, due ${formatTime(col.dueAt)}` : ''}`}
                              </Caption1>
                              {canRemove(col) && (
                                <Button size="small" appearance="transparent" disabled={busy} onClick={() => void remove(col.scorecardId, col.interviewer)}>
                                  Remove
                                </Button>
                              )}
                            </div>
                          </TableHeaderCell>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {grid.rows.map((row) => (
                        <TableRow key={row.criterionId} className={mergeClasses(row.discuss && styles.discuss)}>
                          <TableCell>
                            <div className={styles.cell}>
                              <Text>{row.criterion}</Text>
                              <span>
                                <Badge appearance="tint" color={row.mustHave ? 'brand' : 'subtle'} size="small">
                                  {row.mustHave ? 'Must have' : 'Nice to have'}
                                </Badge>{' '}
                                {row.discuss && (
                                  <Badge appearance="filled" color="warning" size="small">
                                    Discuss
                                  </Badge>
                                )}
                              </span>
                            </div>
                          </TableCell>
                          {row.cells.map((cell, i) => (
                            <TableCell key={grid.columns[i].scorecardId}>
                              {cell === null ? (
                                <Caption1 className={styles.pending}>Not submitted</Caption1>
                              ) : (
                                <div className={styles.cell}>
                                  {cell.rating ? (
                                    <Badge appearance="tint" color={RATING_COLOR[cell.rating]}>
                                      {cell.rating}
                                    </Badge>
                                  ) : (
                                    <Caption1 className={styles.muted}>Not rated</Caption1>
                                  )}
                                  {cell.evidenceHeard && <Caption1>{cell.evidenceHeard}</Caption1>}
                                </div>
                              )}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {grid.columns.some((c) => c.overallNotes) && (
                <section className={styles.notes} aria-label="Overall notes">
                  {grid.columns
                    .filter((c) => c.overallNotes)
                    .map((c) => (
                      <Card key={c.scorecardId} size="small">
                        <Text weight="semibold">{c.interviewer}</Text>
                        <Body1>{c.overallNotes}</Body1>
                      </Card>
                    ))}
                </section>
              )}
              <section className={styles.outcome} aria-label="Outcome">
                <Subtitle2>Outcome</Subtitle2>
                {current.outcome ? (
                  <Body1>
                    {current.outcome.decision} · {(current.outcome.actorId && ratings.users[current.outcome.actorId]) || 'someone'}
                    {current.outcome.at ? ` · ${formatTime(current.outcome.at)}` : ''}
                    {current.outcome.reason ? ` · ${current.outcome.reason}` : ''}
                  </Body1>
                ) : outcomeBlocker(grid) ? (
                  <Body1 className={styles.muted}>{outcomeBlocker(grid)}</Body1>
                ) : (
                  <>
                    <Caption1 className={styles.muted}>
                      This records the hiring manager's decision for {current.code}. It does not close the requisition.
                    </Caption1>
                    <RadioGroup layout="horizontal" value={decision ?? ''} onChange={(_, d) => setDecision(d.value as Outcome)} aria-label="Decision">
                      {OUTCOMES.map((o) => (
                        <Radio key={o} value={o} label={o} />
                      ))}
                    </RadioGroup>
                    <Field label="Reason" hint="Required for Close" validationMessage={formError} validationState={formError ? 'error' : 'none'}>
                      <Textarea value={reason} maxLength={2000} onChange={(_, d) => setReason(d.value)} />
                    </Field>
                    <div>
                      <Button appearance="primary" disabled={busy} onClick={() => void submit()}>
                        Record outcome
                      </Button>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      )}
      {assigning && current && (
        <AssignDialog
          code={current.code}
          kitVersion={publishedKit?.version ?? null}
          people={people}
          busy={busy}
          error={assignError}
          onAssign={(person, due) => void assign(person, due)}
          onCancel={() => setAssigning(false)}
        />
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
