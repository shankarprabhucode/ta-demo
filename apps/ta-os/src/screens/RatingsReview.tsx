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
import { Flag20Regular, LockClosed16Regular, Notepad20Regular, PersonAdd16Regular, TableSimple20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import { SectionCard } from '../components/page/Page';
import { usePage, usePickList } from '../components/page/styles';
import { AssignDialog } from '../components/ratings/AssignDialog';
import type { Outcome, Rating, RatingsData, TaOsData } from '../data/types';
import { OUTCOMES } from '../data/types';
import { buildGrid, outcomeBlocker, ratingsCandidates, recordOutcome } from '../domain/ratings';
import { canRemove, checkAssign } from '../domain/scorecards';

const useStyles = makeStyles({
  main: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, minWidth: 0 },
  note: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, color: tokens.colorNeutralForeground3 },
  tableWrap: { overflowX: 'auto' },
  pending: { color: tokens.colorNeutralForeground3, fontStyle: 'italic' },
  discuss: { backgroundColor: tokens.colorPaletteYellowBackground1 },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: tokens.spacingVerticalXXS, padding: `${tokens.spacingVerticalS} 0` },
  notes: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: tokens.spacingHorizontalM },
  noteCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  outcome: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, maxWidth: '640px' },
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
  const page = usePage();
  const pick = usePickList();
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

  if (!ratings) return <Spinner className={page.root} label="Loading ratings" />;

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
    <div className={page.root}>
      <div className={page.page}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <Caption1 className={styles.note}>
        <LockClosed16Regular aria-hidden />
        Panel members: submit your own scorecard before opening this view, so your ratings stay independent.
      </Caption1>
      {candidates.length === 0 ? (
        <Body1>No candidates in Interview yet.</Body1>
      ) : (
        <div className={pick.layout}>
          <nav className={pick.list} aria-label="Candidates">
            {candidates.map((c) => (
              <Card
                key={c.id}
                size="small"
                className={mergeClasses(pick.item, c.id === current?.id && pick.selected)}
                onClick={() => select(c.id)}
                aria-current={c.id === current?.id}
              >
                <span className={pick.line}>
                  <span className={mergeClasses(pick.dot, c.submitted >= c.expected && c.expected > 0 ? pick.done : pick.waiting)} aria-hidden />
                  <Text weight="semibold">{c.code}</Text>
                </span>
                <Caption1 className={page.muted}>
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
              <SectionCard
                title={`${current.code}${grid.kit ? ` · interview kit v${grid.kit.version}` : ''}`}
                label="Ratings"
                icon={<TableSimple20Regular />}
                aside={
                  <Button appearance="outline" icon={<PersonAdd16Regular />} disabled={busy} onClick={() => void openAssign()}>
                    Add interviewer
                  </Button>
                }
              >
              <Caption1 className={page.muted}>Each interviewer's ratings per criterion, side by side. Never totalled or averaged.</Caption1>
              {grid.columns.length === 0 ? (
                <Body1 className={page.muted}>No scorecards for this candidate yet.</Body1>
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
                              <Caption1 className={col.submitted ? page.muted : styles.pending}>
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
                                    <Caption1 className={page.muted}>Not rated</Caption1>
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
              </SectionCard>
              {grid.columns.some((c) => c.overallNotes) && (
                <SectionCard title="Overall notes" icon={<Notepad20Regular />}>
                  <div className={styles.notes}>
                    {grid.columns
                      .filter((c) => c.overallNotes)
                      .map((c) => (
                        <div key={c.scorecardId} className={styles.noteCard}>
                          <Text weight="semibold">{c.interviewer}</Text>
                          <Body1>{c.overallNotes}</Body1>
                        </div>
                      ))}
                  </div>
                </SectionCard>
              )}
              <SectionCard title="Outcome" icon={<Flag20Regular />}>
              <div className={styles.outcome}>
                {current.outcome ? (
                  <Body1>
                    {current.outcome.decision} · {(current.outcome.actorId && ratings.users[current.outcome.actorId]) || 'someone'}
                    {current.outcome.at ? ` · ${formatTime(current.outcome.at)}` : ''}
                    {current.outcome.reason ? ` · ${current.outcome.reason}` : ''}
                  </Body1>
                ) : outcomeBlocker(grid) ? (
                  <Body1 className={page.muted}>{outcomeBlocker(grid)}</Body1>
                ) : (
                  <>
                    <Caption1 className={page.muted}>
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
              </div>
              </SectionCard>
            </div>
          )}
        </div>
      )}
      </div>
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
