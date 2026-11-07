import {
  Button,
  Caption1,
  Checkbox,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Select,
  Spinner,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { CheckmarkCircle16Regular, ChevronDown16Regular, ChevronRight16Regular, Warning16Regular } from '@fluentui/react-icons';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { DecisionBar } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip, VerdictChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented, StatusBanner } from '../components/ui/Parts';
import type { CandidateAction, HomeData, Queue, TaOsData } from '../data/types';
import { buildBoard, moveCandidate, type Board, type CriterionEvidence } from '../domain/board';
import { codeList, plural } from '../domain/format';
import { queueCounts } from '../domain/home';
import { MATRIX_SORTS, bulkTargets, matrix, type MatrixRow, type MatrixSort } from '../domain/screening';
import { decisions, rolesOn } from '../domain/work';
import { ScreeningQueues } from './ScreeningQueues';

const useStyles = makeStyles({
  toolbar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  legend: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', marginLeft: 'auto' },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '10px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    verticalAlign: 'bottom',
    whiteSpace: 'nowrap',
  },
  sub: { display: 'block', textTransform: 'none', letterSpacing: 0, fontWeight: tokens.fontWeightRegular, fontSize: '11px' },
  td: { padding: '10px 12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'middle' },
  check: { width: '36px' },
  group: { backgroundColor: '#FAFAFA' },
  groupCell: { padding: '10px 12px', borderBottom: `1px solid ${C.border}`, borderTop: `1px solid ${C.border}` },
  selected: { backgroundColor: C.selectedRow },
  candidate: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  why: {
    padding: '16px 20px',
    backgroundColor: C.info,
    borderBottom: `1px solid ${C.border}`,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  whyItem: { display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '920px' },
  quote: { margin: 0, paddingLeft: '10px', borderLeft: `3px solid ${C.borderStrong}`, fontStyle: 'italic' },
  ok: { display: 'inline-flex', alignItems: 'center', gap: '4px', color: C.met.text },
  warn: { display: 'inline-flex', alignItems: 'center', gap: '4px', color: C.partly.text },
  muted: { color: C.muted },
  barText: { display: 'flex', flexDirection: 'column', gap: '2px' },
  reason: { minWidth: '260px' },
  footer: { color: C.muted, fontSize: '13px' },
  boardWrap: { display: 'flex', flex: 1, minHeight: 0, flexDirection: 'column' },
});

type View = 'Matrix' | 'Board';
type Message = { intent: 'success' | 'error' | 'warning'; text: string };

export function ScreeningMatrix({
  data,
  requisitionId,
  actorId,
  initialCandidateId,
  reloadKey,
  onOpenRatings,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  initialCandidateId: string | null;
  reloadKey: number;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [view, setView] = useState<View>('Matrix');
  const [board, setBoard] = useState<Board | null>(null);
  const [home, setHome] = useState<HomeData | null>(null);
  const [filter, setFilter] = useState<Queue | 'All'>('All');
  const [sort, setSort] = useState<MatrixSort>('Needs my decision first');
  const [open, setOpen] = useState<string | null>(initialCandidateId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.loadBoard(requisitionId), data.loadHome(requisitionId)])
      .then(([rows, h]) => {
        if (cancelled) return;
        setBoard(buildBoard(rows));
        setHome(h);
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const users = useMemo(() => home?.users ?? {}, [home]);
  const m = useMemo(() => (board ? matrix(board, home, users, filter, sort) : null), [board, home, users, filter, sort]);
  const allRows = useMemo(() => (board ? matrix(board, home, users, 'All', 'Candidate ID').groups.flatMap((g) => g.rows) : []), [board, home, users]);
  const counts = useMemo(() => queueCounts(allRows.map((r) => r.candidate)), [allRows]);
  const move = home ? decisions(home, new Date()).find((d) => d.type === 'MoveScreened') : undefined;
  const mine = home ? rolesOn(home, actorId).recruiter : false;
  const chosen = allRows.filter((r) => selected.has(r.candidate.id));

  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bulk = async (action: CandidateAction) => {
    const targets = bulkTargets(allRows, selected, action);
    if (targets.length === 0 || !reason.trim()) return;
    setBusy(true);
    setMessage(null);
    const done: string[] = [];
    const failed: string[] = [];
    // One ta_Transition call per candidate, each with the reason; the kernel writes the activity row.
    for (const r of targets) {
      try {
        await moveCandidate(data, r.candidate, action, { actorId, comment: reason });
        done.push(r.candidate.code);
      } catch (e) {
        failed.push(`${r.candidate.code}: ${errorText(e)}`);
      }
    }
    const verb = action === 'MoveToInterview' ? 'Moved to Interview' : 'Put on hold';
    setMessage(
      failed.length
        ? { intent: done.length ? 'warning' : 'error', text: `${done.length ? `${verb}: ${codeList(done)}. ` : ''}Not moved: ${failed.join(' ')}` }
        : { intent: 'success', text: `${verb}: ${codeList(done)}. Each move is in the activity log with your name and reason.` },
    );
    setSelected(new Set());
    setReason('');
    setBusy(false);
    setLoads((n) => n + 1);
  };

  if (view === 'Board') {
    return (
      <div className={styles.boardWrap}>
        <div className={page.root} style={{ flex: '0 0 auto', paddingBottom: '8px' }}>
          <div className={page.page} style={{ paddingBottom: 0 }}>
            <Segmented label="View" options={['Matrix', 'Board'] as const} value={view} onChange={setView} />
          </div>
        </div>
        <ScreeningQueues data={data} requisitionId={requisitionId} actorId={actorId} initialCandidateId={open} reloadKey={reloadKey + loads} />
      </div>
    );
  }

  const canMove = bulkTargets(allRows, selected, 'MoveToInterview').length > 0;
  const canHold = bulkTargets(allRows, selected, 'PutOnHold').length > 0;
  const recruiter = home?.requisition.recruiterId ? home.users[home.requisition.recruiterId] : null;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {move && (
          <StatusBanner
            tone={move.sla.kind === 'overdue' ? 'overdue' : 'waiting'}
            label="Screening decision"
            lead={
              <>
                <Chip kind={move.sla.kind}>{move.sla.text}</Chip>{' '}
                {mine ? 'Your decision' : `${move.assignee}'s decision (recruiter)`}: move the {plural(countScreened(allRows), 'screened candidate')} to Interview or
                Hold. The AI sorted them; it does not move anyone.
              </>
            }
            actions={
              home?.criteria && (
                <Caption1 className={styles.muted}>
                  Matched against criteria v{home.criteria.version} ({home.criteria.status?.toLowerCase() ?? 'no status'})
                </Caption1>
              )
            }
          />
        )}
        <div className={styles.toolbar}>
          <Segmented label="View" options={['Matrix', 'Board'] as const} value={view} onChange={setView} />
          <Field label="Queue">
            <Select value={filter} onChange={(_, d) => setFilter(d.value as Queue | 'All')}>
              <option value="All">All ({allRows.length})</option>
              {counts
                .filter((q) => q.count > 0)
                .map((q) => (
                  <option key={q.queue} value={q.queue}>
                    {q.queue} ({q.count})
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Sort">
            <Select value={sort} onChange={(_, d) => setSort(d.value as MatrixSort)}>
              {MATRIX_SORTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <div className={styles.legend} aria-label="Legend">
            <Chip kind="met" size="small">Met</Chip>
            <Chip kind="partly" size="small">Partly</Chip>
            <Chip kind="unclear" size="small">Unclear</Chip>
            <Caption1 className={styles.muted}>Open "Why" for the evidence rule and what was found</Caption1>
          </div>
        </div>
        {!m ? (
          <Spinner label="Loading candidates" />
        ) : (
          <section className={page.card} aria-label="Screening matrix">
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th className={mergeClasses(styles.th, styles.check)} aria-label="Select" />
                    <th className={styles.th}>Candidate</th>
                    <th className={styles.th}>AI assessment</th>
                    {m.columns.map((c) => (
                      <th key={c.criterionId} className={styles.th} style={{ textTransform: 'none', letterSpacing: 0 }} title={c.full}>
                        {c.short}
                        <span className={styles.sub}>must have</span>
                      </th>
                    ))}
                    <th className={styles.th}>Queue</th>
                    <th className={styles.th}>Last change</th>
                    <th className={styles.th} aria-label="Details" />
                  </tr>
                </thead>
                <tbody>
                  {m.groups.length === 0 && (
                    <tr>
                      <td className={styles.td} colSpan={m.columns.length + 6}>
                        No candidates yet. Upload resumes in the back office, then run matching from Overview.
                      </td>
                    </tr>
                  )}
                  {m.groups.map((g) => (
                    <Fragment key={g.queue}>
                      {sort === 'Needs my decision first' && (
                        <tr className={styles.group}>
                          <td className={styles.groupCell} colSpan={m.columns.length + 6}>
                            <Text weight="semibold">
                              {g.queue} · {g.rows.length}
                            </Text>{' '}
                            <Caption1 className={styles.muted}>{groupNote(g.queue, g.decide)}</Caption1>
                          </td>
                        </tr>
                      )}
                      {g.rows.map((r) => (
                        <MatrixLine
                          key={r.candidate.id}
                          row={r}
                          columns={m.columns.length}
                          open={open === r.candidate.id}
                          selected={selected.has(r.candidate.id)}
                          onToggle={() => toggle(r.candidate.id)}
                          onOpen={() => setOpen(open === r.candidate.id ? null : r.candidate.id)}
                          onOpenRatings={onOpenRatings}
                        />
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <p className={styles.footer}>
          Candidates are shown by ID until the hiring manager records an outcome, so screening decisions rest on evidence against the locked criteria only.
        </p>
      </div>
      <DecisionBar
        dark
        label="Move candidates"
        text={
          <div className={styles.barText}>
            <Text weight="semibold">
              {chosen.length === 0 ? 'Select candidates to move' : `${chosen.length} selected · ${codeList(chosen.map((r) => r.candidate.code))}`}
            </Text>
            <Caption1>
              Every move is written to the activity log with your name and reason.
              {!mine && recruiter ? ` This is ${recruiter}'s decision as recruiter.` : ''}
            </Caption1>
          </div>
        }
      >
        <Input className={styles.reason} aria-label="Reason" placeholder="Reason (required)" value={reason} maxLength={2000} onChange={(_, d) => setReason(d.value)} />
        <Button appearance="outline" style={{ color: '#FFFFFF' }} disabled={busy || !canHold || !reason.trim()} onClick={() => void bulk('PutOnHold')}>
          Hold
        </Button>
        <Button appearance="primary" disabled={busy || !canMove || !reason.trim()} onClick={() => void bulk('MoveToInterview')}>
          Move to Interview
        </Button>
      </DecisionBar>
    </div>
  );
}

function countScreened(rows: MatrixRow[]): number {
  return rows.filter((r) => ['Strong evidence', 'Mixed', 'Unclear', 'Needs review'].includes(r.candidate.queue ?? '')).length;
}

function groupNote(queue: Queue, decide: boolean): string {
  if (decide) return queue === 'Unclear' ? 'Your decision needed · a must-have could not be confirmed from the resume' : 'Your decision needed';
  if (queue === 'Interview') return 'Moved by a person · scorecards in progress';
  if (queue === 'Hold') return 'Held by a person, with a reason';
  return 'Matching has not run for these candidates yet';
}

function MatrixLine({
  row,
  columns,
  open,
  selected,
  onToggle,
  onOpen,
  onOpenRatings,
}: {
  row: MatrixRow;
  columns: number;
  open: boolean;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onOpenRatings: () => void;
}) {
  const styles = useStyles();
  const c = row.candidate;
  const movable = row.actions.length > 0;
  const notMet = c.evidence.filter((e) => e.verdict !== 'Met');
  return (
    <>
      <tr className={mergeClasses(selected && styles.selected)} aria-label={c.code}>
        <td className={mergeClasses(styles.td, styles.check)}>
          {movable && <Checkbox checked={selected} onChange={onToggle} aria-label={`Select ${c.code}`} />}
        </td>
        <td className={styles.td}>
          <span className={styles.candidate}>
            <Text weight="semibold">{c.code}</Text>
            {row.interviewerAssigned && <Chip kind="partly" size="small">Has an interviewer assigned</Chip>}
            {row.readyForOutcome && <Chip kind="human" size="small">Ready for outcome</Chip>}
          </span>
        </td>
        <td className={styles.td}>
          <Caption1>{row.assessment}</Caption1>
        </td>
        {row.cells.map((e, i) => (
          <td key={i} className={styles.td} title={e ? (e.evidenceRule ?? e.criterion) : undefined}>
            {e ? <VerdictChip verdict={e.verdict} size="small" /> : <Caption1 className={styles.muted}>—</Caption1>}
          </td>
        ))}
        <td className={styles.td}>
          <QueueChip queue={c.queue} size="small" />
        </td>
        <td className={styles.td}>
          <Caption1 className={styles.muted}>{row.lastChange ?? '—'}</Caption1>
        </td>
        <td className={styles.td}>
          {c.queue === 'Interview' ? (
            <Button size="small" appearance="transparent" onClick={onOpenRatings}>
              Ratings
            </Button>
          ) : (
            <Button size="small" appearance="transparent" icon={open ? <ChevronDown16Regular /> : <ChevronRight16Regular />} aria-expanded={open} onClick={onOpen}>
              {open ? 'Hide why' : 'Why'}
            </Button>
          )}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={columns + 6} className={styles.why}>
            {c.triageReason && (
              <Text>
                <Text weight="semibold">Sorted into {c.queue ?? 'Unscreened'}:</Text> {c.triageReason}
              </Text>
            )}
            {c.evidence.length === 0 && <Text>No evidence yet. Run matching for this requisition.</Text>}
            {(notMet.length > 0 ? notMet : c.evidence).map((e) => (
              <WhyItem key={e.criterionId ?? e.criterion} e={e} />
            ))}
          </td>
        </tr>
      )}
    </>
  );
}

function WhyItem({ e }: { e: CriterionEvidence }) {
  const styles = useStyles();
  const word = e.verdict === 'Met' ? 'met' : e.verdict === 'Partly met' ? 'partly met' : 'unclear';
  return (
    <div className={styles.whyItem}>
      <Text weight="semibold">
        Why "{e.criterion}" is {word} {!e.mustHave && <Caption1 className={styles.muted}>(nice to have)</Caption1>}
      </Text>
      {e.evidenceRule && (
        <Text>
          <Text weight="semibold">Evidence rule:</Text> {e.evidenceRule}
        </Text>
      )}
      <Text>
        <Text weight="semibold">What was found:</Text> {e.rationale ?? (e.quote ? 'The quote below.' : 'Nothing in the resume matched.')}
      </Text>
      {e.quote && (
        <>
          <blockquote className={styles.quote}>“{e.quote}”</blockquote>
          {e.quoteVerified ? (
            <Caption1 className={styles.ok}>
              <CheckmarkCircle16Regular aria-hidden /> Quote found in the redacted resume
            </Caption1>
          ) : (
            <Caption1 className={styles.warn}>
              <Warning16Regular aria-hidden /> Quote not found in the resume, so the verdict is Unclear
            </Caption1>
          )}
        </>
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
