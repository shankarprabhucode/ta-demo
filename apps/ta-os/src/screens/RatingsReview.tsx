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
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  MessageBar,
  MessageBarBody,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { MoreHorizontal16Regular, PersonAdd16Regular } from '@fluentui/react-icons';
import { useEffect, useId, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage, usePickList } from '../components/page/styles';
import { AssignDialog } from '../components/ratings/AssignDialog';
import { Chip, PriorityChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { ScoreTile, StatusBanner } from '../components/ui/Parts';
import type { HomeData, Outcome, RatingsData, TaOsData } from '../data/types';
import { OUTCOMES } from '../data/types';
import { RATING_WORD, formatDue, formatWhen, plural } from '../domain/format';
import { agreement, buildGrid, outcomeBlocker, ratingsCandidates, readiness, recordOutcome, type RatingsCandidate } from '../domain/ratings';
import { checkAssign } from '../domain/scorecards';

const useStyles = makeStyles({
  main: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  h2: { fontSize: '17px', lineHeight: '24px', fontWeight: tokens.fontWeightBold, margin: 0, flex: 1 },
  railHead: { padding: '8px 12px 4px', fontSize: '12px', fontWeight: tokens.fontWeightSemibold, textTransform: 'uppercase', letterSpacing: '0.03em', color: C.muted },
  railItem: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '2px',
    padding: '10px 12px',
    border: 'none',
    borderRadius: '6px',
    background: 'none',
    font: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    width: '100%',
    ':hover': { backgroundColor: C.selectedRow },
  },
  railOn: { backgroundColor: C.selectedRow, boxShadow: `inset 3px 0 0 ${C.stage}` },
  line: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  strip: { display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center', padding: '14px 20px' },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '10px 12px', borderBottom: `1px solid ${C.border}`, verticalAlign: 'bottom' },
  thText: { fontSize: '12px', fontWeight: tokens.fontWeightSemibold, textTransform: 'uppercase', letterSpacing: '0.03em', color: C.muted },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  tinted: { backgroundColor: C.tint },
  rating: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  evidence: { display: 'block', color: C.muted, marginTop: '4px', maxWidth: '320px' },
  col: { display: 'flex', alignItems: 'flex-start', gap: '4px' },
  colText: { display: 'flex', flexDirection: 'column', gap: '2px' },
  pending: { listStyle: 'none', margin: 0, padding: 0 },
  pendingRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, padding: '8px 0', borderTop: `1px solid ${C.divider}`, ':first-child': { borderTop: 'none' } },
  options: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' },
  option: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    padding: '12px 14px',
    border: `1px solid ${C.borderStrong}`,
    borderRadius: '8px',
    cursor: 'pointer',
    ':hover': { backgroundColor: C.selectedRow },
    ':focus-within': { outline: `2px solid ${C.stage}`, outlineOffset: '1px' },
  },
  optionOn: { border: `2px solid ${C.text}`, padding: '11px 13px', backgroundColor: C.selectedRow },
  radio: { position: 'absolute', opacity: 0, width: '1px', height: '1px', margin: 0 },
  buttons: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap' },
  notes: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' },
  note: { padding: '12px 14px', borderRadius: '8px', backgroundColor: C.canvas, display: 'flex', flexDirection: 'column', gap: '4px' },
});

const OUTCOME_NOTE: Record<Outcome, string> = {
  Proceed: 'Move to the offer stage',
  Hold: 'Keep warm and revisit later',
  Close: 'Not proceeding; the reason is shared with the recruiter',
};

type Message = { intent: 'success' | 'error'; text: string };

export function RatingsReview({ data, requisitionId, actorId, reloadKey }: { data: TaOsData; requisitionId: string; actorId: string | null; reloadKey: number }) {
  const styles = useStyles();
  const page = usePage();
  const pick = usePickList();
  const radioName = useId();
  const [ratings, setRatings] = useState<RatingsData | null>(null);
  const [home, setHome] = useState<HomeData | null>(null);
  const [applicationId, setCandidateId] = useState<string | null>(null);
  const [decision, setDecision] = useState<Outcome | null>(null);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);
  const [assigning, setAssigning] = useState(false);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadRatings(requisitionId), data.loadHome(requisitionId)])
      .then(([r, h]) => {
        if (cancelled) return;
        setRatings(r);
        setHome(h);
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const candidates = useMemo(() => (ratings ? ratingsCandidates(ratings) : []), [ratings]);
  // Ready for a decision first, then waiting, then decided.
  const groups = useMemo(
    () =>
      (['ready', 'waiting', 'decided'] as const).map((r) => ({ readiness: r, items: candidates.filter((c) => readiness(c) === r) })).filter((g) => g.items.length > 0),
    [candidates],
  );
  const ordered = groups.flatMap((g) => g.items);
  const current = ordered.find((c) => c.id === applicationId) ?? ordered[0] ?? null;
  const grid = useMemo(() => (ratings && current ? buildGrid(ratings, current.id) : null), [ratings, current]);

  if (!ratings) {
    return (
      <div className={page.root}>
        {message ? (
          <MessageBar intent="error">
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        ) : (
          <Spinner label="Loading ratings" />
        )}
      </div>
    );
  }

  const select = (id: string) => {
    setCandidateId(id);
    setDecision(null);
    setReason('');
    setFormError(null);
  };
  const publishedKit = [...ratings.kits].filter((k) => k.status === 'Published').sort((a, b) => b.version - a.version)[0] ?? null;
  const hmId = home?.requisition.hiringManagerId ?? null;
  const hm = hmId ? (home?.users[hmId] ?? null) : null;
  const isHm = !!actorId && actorId === hmId;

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
        applicationId: current.id,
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

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setMessage(null);
    try {
      await data.removeScorecard(removing.id);
      setMessage({ intent: 'success', text: `${removing.name}'s pending scorecard removed.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setRemoving(null);
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!current) return;
    setBusy(true);
    setFormError(null);
    try {
      await recordOutcome(data, { applicationId: current.id, kitId: grid?.kit?.id ?? null, decision, reason, actorId });
      setMessage({ intent: 'success', text: `${decision} recorded for ${current.code}.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submitted = grid?.columns.filter((c) => c.submitted) ?? [];
  const pendingCols = grid?.columns.filter((c) => !c.submitted) ?? [];
  const differ = grid?.rows.filter((r) => r.mustHave && agreement(r.cells) === 'differ') ?? [];
  const blocker = grid ? outcomeBlocker(grid) : null;
  const queueOf = (id: string) => ratings.applications.find((c) => c.id === id)?.queue ?? null;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        <Body1 className={styles.muted}>
          Interviewers: submit your own scorecard before opening this view, so your ratings stay independent. Outcomes are recorded by the hiring manager
          {hm ? `, ${hm}` : ''}.
        </Body1>
        {candidates.length === 0 ? (
          <SectionCard title="No candidates in Interview yet">
            <Body1 className={styles.muted}>Move candidates to Interview on the Screening tab, then assign interviewers here.</Body1>
          </SectionCard>
        ) : (
          <div className={pick.layout}>
            <nav className={pick.list} aria-label="Candidates">
              {groups.map((g) => (
                <div key={g.readiness}>
                  <div className={styles.railHead}>
                    {g.readiness === 'ready' ? 'Ready for a decision' : g.readiness === 'waiting' ? 'Waiting on scorecards' : 'Outcome recorded'} · {g.items.length}
                  </div>
                  {g.items.map((c) => (
                    <RailItem key={c.id} c={c} ratings={ratings} queue={queueOf(c.id)} on={c.id === current?.id} onSelect={() => select(c.id)} />
                  ))}
                </div>
              ))}
            </nav>

            {current && grid && (
              <div className={styles.main}>
                <div className={styles.head}>
                  <h2 className={styles.h2}>
                    {current.code} · interview kit v{grid.kit?.version ?? '—'} · {plural(submitted.length, 'scorecard')} submitted
                  </h2>
                  <Button appearance="secondary" icon={<PersonAdd16Regular />} disabled={busy} onClick={() => void openAssign()}>
                    Add interviewer
                  </Button>
                </div>

                {queueOf(current.id) !== 'Interview' && (
                  <StatusBanner tone="waiting" lead={`${current.code} is in the ${queueOf(current.id) ?? 'Unscreened'} queue, not Interview.`}>
                    It has an interviewer assigned. Move it to Interview on the Screening tab, or remove the pending scorecard.
                  </StatusBanner>
                )}

                {submitted.length > 0 && (
                  <section className={mergeClasses(page.card, styles.strip)} aria-label="Agreement">
                    <Text weight="semibold">Agreement</Text>
                    {submitted.length < 2 ? (
                      <Caption1 className={styles.muted}>One scorecard in; nothing to compare yet.</Caption1>
                    ) : differ.length > 0 ? (
                      <Chip kind="partly">Interviewers differ on {plural(differ.length, 'must-have')}</Chip>
                    ) : (
                      <Chip kind="met">No must-have two levels apart</Chip>
                    )}
                    <Caption1 className={styles.muted}>Ratings are shown side by side, never totalled or averaged.</Caption1>
                  </section>
                )}

                {submitted.length > 0 && (
                  <section className={page.card} aria-label="Ratings">
                    <div className={styles.scroll}>
                      <table className={styles.table} aria-label="Ratings side by side">
                        <thead>
                          <tr>
                            <th className={styles.th}>
                              <span className={styles.thText}>Criterion</span>
                            </th>
                            {submitted.map((col) => (
                              <th key={col.scorecardId} className={styles.th}>
                                <div className={styles.colText}>
                                  <Text weight="semibold">{col.interviewer}</Text>
                                  <Caption1 className={styles.muted}>Submitted {formatWhen(col.submittedAt)}</Caption1>
                                  {col.otherKit && <Chip kind="partly" size="small">Kit v{col.kitVersion}</Chip>}
                                </div>
                              </th>
                            ))}
                            <th className={styles.th}>
                              <span className={styles.thText}>Agreement</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {grid.rows.map((row) => {
                            const cells = grid.columns.map((c, i) => (c.submitted ? row.cells[i] : undefined)).filter((c) => c !== undefined);
                            const a = agreement(cells);
                            const tinted = a === 'differ' && row.mustHave;
                            return (
                              <tr key={row.criterionId} className={mergeClasses(tinted && styles.tinted)}>
                                <td className={styles.td}>
                                  <div className={styles.colText}>
                                    <Text weight="semibold">{row.criterion}</Text>
                                    <span>
                                      <PriorityChip mustHave={row.mustHave} size="small" />
                                    </span>
                                  </div>
                                </td>
                                {cells.map((cell, i) => (
                                  <td key={i} className={styles.td}>
                                    {cell?.rating ? (
                                      <>
                                        <span className={styles.rating}>
                                          <ScoreTile rating={cell.rating} />
                                          <Text>{RATING_WORD[cell.rating]}</Text>
                                        </span>
                                        {cell.evidenceHeard && <Caption1 className={styles.evidence}>{cell.evidenceHeard}</Caption1>}
                                      </>
                                    ) : (
                                      <Caption1 className={styles.muted}>Not rated</Caption1>
                                    )}
                                  </td>
                                ))}
                                <td className={styles.td}>
                                  {a === null ? (
                                    <Caption1 className={styles.muted}>—</Caption1>
                                  ) : a === 'differ' ? (
                                    <Chip kind={row.mustHave ? 'partly' : 'neutral'} size="small">
                                      {row.mustHave ? 'Differ on a must-have' : 'Differ'}
                                    </Chip>
                                  ) : (
                                    <Chip kind="met" size="small">
                                      {a === 'agree' ? 'Agree' : 'Within 1'}
                                    </Chip>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {pendingCols.length > 0 && (
                  <SectionCard title={`Waiting on ${plural(pendingCols.length, 'scorecard')}`}>
                    <ul className={styles.pending} aria-label="Pending scorecards">
                      {pendingCols.map((col) => (
                        <li key={col.scorecardId} className={styles.pendingRow}>
                          <Text weight="semibold">{col.interviewer}</Text>
                          <Caption1 className={styles.muted}>{col.dueAt ? `due ${formatDue(col.dueAt)}` : 'no due date'}</Caption1>
                          {col.otherKit && <Chip kind="partly" size="small">Kit v{col.kitVersion}</Chip>}
                          <span style={{ marginLeft: 'auto' }}>
                            <Menu>
                              <MenuTrigger disableButtonEnhancement>
                                <Button appearance="subtle" size="small" icon={<MoreHorizontal16Regular />} aria-label={`More for ${col.interviewer}`} />
                              </MenuTrigger>
                              <MenuPopover>
                                <MenuList>
                                  <MenuItem onClick={() => setRemoving({ id: col.scorecardId, name: col.interviewer })}>Remove interviewer</MenuItem>
                                </MenuList>
                              </MenuPopover>
                            </Menu>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </SectionCard>
                )}

                {submitted.some((c) => c.overallNotes) && (
                  <SectionCard title="Overall notes">
                    <div className={styles.notes}>
                      {submitted
                        .filter((c) => c.overallNotes)
                        .map((c) => (
                          <div key={c.scorecardId} className={styles.note}>
                            <Text weight="semibold">{c.interviewer}</Text>
                            <Body1>{c.overallNotes}</Body1>
                          </div>
                        ))}
                    </div>
                  </SectionCard>
                )}

                <SectionCard title={`Record outcome for ${current.code}`} label="Outcome">
                  {current.outcome ? (
                    <div className={styles.line}>
                      <Chip kind="human">{current.outcome.decision}</Chip>
                      <Text>
                        {(current.outcome.actorId && ratings.users[current.outcome.actorId]) || 'Recorded'} · {formatWhen(current.outcome.at)}
                      </Text>
                      {current.outcome.reason ? <Body1>Reason: {current.outcome.reason}</Body1> : <Chip kind="partly">No reason recorded</Chip>}
                    </div>
                  ) : blocker ? (
                    <Body1 className={styles.muted}>{blocker}</Body1>
                  ) : (
                    <>
                      <Body1 className={styles.muted}>
                        Your decision, recorded with your name and reason. The AI made no recommendation here; the ratings above are the only inputs this page shows.
                        {!isHm && hm ? ` This is ${hm}'s decision as hiring manager.` : ''}
                      </Body1>
                      {pendingCols.length > 0 && (
                        <StatusBanner tone="waiting" lead={`${plural(pendingCols.length, 'scorecard')} still pending.`}>
                          Recording now decides without {pendingCols.length === 1 ? 'it' : 'them'}.
                        </StatusBanner>
                      )}
                      <div role="radiogroup" aria-label="Outcome" className={styles.options}>
                        {OUTCOMES.map((o) => (
                          <label key={o} className={mergeClasses(styles.option, decision === o && styles.optionOn)}>
                            <input className={styles.radio} type="radio" name={radioName} value={o} checked={decision === o} onChange={() => setDecision(o)} aria-label={o} />
                            <Text weight="semibold">{o}</Text>
                            <Caption1 className={styles.muted}>{OUTCOME_NOTE[o]}</Caption1>
                          </label>
                        ))}
                      </div>
                      <Field
                        label={`Reason · required${differ.length > 0 ? ` · interviewers differed on ${differ.map((r) => r.criterion).join(', ')}; say how you weighed it` : ''}`}
                        validationMessage={formError ?? undefined}
                      >
                        <Textarea value={reason} maxLength={2000} onChange={(_, d) => setReason(d.value)} />
                      </Field>
                      <div className={styles.buttons}>
                        <Button appearance="primary" disabled={busy || !decision || !reason.trim()} onClick={() => void submit()}>
                          Record outcome
                        </Button>
                        {(!decision || !reason.trim()) && <Caption1 className={styles.muted}>Choose an outcome and give the reason.</Caption1>}
                      </div>
                    </>
                  )}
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
      {removing && (
        <Dialog open onOpenChange={(_, d) => !d.open && setRemoving(null)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Remove {removing.name}?</DialogTitle>
              <DialogContent>
                <Body1>Their pending scorecard for {current?.code} is deleted. A scorecard with saved ratings cannot be removed.</Body1>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setRemoving(null)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void remove()}>
                  Remove interviewer
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </div>
  );
}

function RailItem({ c, ratings, queue, on, onSelect }: { c: RatingsCandidate; ratings: RatingsData; queue: string | null; on: boolean; onSelect: () => void }) {
  const styles = useStyles();
  const r = readiness(c);
  const pending = ratings.scorecards.filter((s) => s.applicationId === c.id && !s.submitted);
  const due = pending.map((s) => s.dueAt).filter((d): d is string => !!d).sort()[0];
  const who = [...new Set(pending.map((s) => (s.interviewerId && ratings.users[s.interviewerId]) || 'Interviewer'))];
  const kits = new Map(ratings.kits.map((k) => [k.id, k.version]));
  const newest = Math.max(0, ...ratings.kits.filter((k) => k.status === 'Published').map((k) => k.version));
  const older = pending.some((s) => s.kitId && (kits.get(s.kitId) ?? newest) < newest);
  return (
    <button type="button" className={mergeClasses(styles.railItem, on && styles.railOn)} onClick={onSelect} aria-current={on ? 'true' : undefined}>
      <span className={styles.line}>
        <Text weight="semibold">{c.code}</Text>
        {r === 'ready' && <Chip kind="human" size="small">Ready</Chip>}
        {r === 'decided' && <Chip kind="neutral" size="small">{c.outcome?.decision}</Chip>}
      </span>
      <Caption1 className={styles.muted}>
        {r === 'waiting'
          ? [`${c.submitted} of ${c.expected || 0} in`, who.join(', '), due && `due ${formatDue(due)}`].filter(Boolean).join(' · ')
          : `${c.submitted} of ${c.expected} scorecards in`}
      </Caption1>
      {(older || (queue && queue !== 'Interview')) && (
        <span className={styles.line}>
          {older && <Chip kind="partly" size="small">Older kit</Chip>}
          {queue && queue !== 'Interview' && <Chip kind="partly" size="small">In {queue} queue</Chip>}
        </span>
      )}
    </button>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
