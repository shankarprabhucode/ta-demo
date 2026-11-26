import { Input, MessageBar, MessageBarBody, Select, Spinner, makeStyles } from '@fluentui/react-components';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { PageHead } from '../components/ui/PageHead';
import { Pills } from '../components/ui/Pills';
import type { HomeData, TaOsData, WatchlistFlag } from '../data/types';
import { listedApplications, people, timeInQueue, type ListedApplication } from '../domain/candidates';
import { formatDay, plural } from '../domain/format';
import { PIPELINE_COLUMNS, columnOf, outcomeWord, watchlistChip, type PipelineColumn } from '../domain/pipeline';
import { T } from '../tokens';

const useStyles = makeStyles({
  bar: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' },
  filters: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  search: { width: '200px', minHeight: T.size.control },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', minWidth: '980px', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '14px 12px', fontSize: T.type.label, fontWeight: 600, color: T.color.muted },
  td: { padding: '12px', borderTop: `1px solid #F4F4F0`, verticalAlign: 'middle', fontSize: T.type.meta },
  firstOfPerson: { borderTop: `1px solid #E0E0DA` },
  first: { paddingLeft: T.space.cardPadding },
  last: { paddingRight: T.space.cardPadding },
  link: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    color: T.color.accent,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { color: T.color.accentHover, textDecoration: 'underline' },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' },
  },
  id: { fontWeight: 700, fontSize: T.type.body.size },
  muted: { color: T.color.muted },
  small: { fontSize: T.type.meta },
  by: { display: 'block', color: T.color.muted, fontSize: T.type.label, marginTop: '2px' },
});

const STAGE_CHIP: Record<PipelineColumn, 'neutral' | 'partly' | 'info' | 'met'> = { New: 'neutral', 'Recruiter screen': 'partly', Interview: 'info', Outcome: 'met' };
type Show = 'All' | PipelineColumn | 'Watchlist match';

/**
 * Every candidate (design H): one row per application, grouped by candidate ID, with where it stands in the pipeline,
 * the watchlist check, and the outcome once a person has recorded one. Candidates are shown by ID; nothing is ranked.
 */
export function AllCandidates({
  data,
  reloadKey,
  onOpen,
  onAdd,
  onInbox,
}: {
  data: TaOsData;
  reloadKey: number;
  onOpen: (requisitionId: string, applicationId: string) => void;
  onAdd: () => void;
  onInbox: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [flags, setFlags] = useState<Record<string, WatchlistFlag | null>>({});
  const [show, setShow] = useState<Show>('All');
  const [search, setSearch] = useState('');
  const [requisitionId, setRequisitionId] = useState('All');
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => {
        if (cancelled) return;
        setHomes(h);
        // The watchlist check is on the candidate (ADR 0013): one read per person, shown on each of their applications.
        const ids = [...new Set(h.filter((x) => x.requisition.status !== 'Closed').flatMap((x) => x.applications.map((a) => a.candidateId)).filter((id): id is string => !!id))];
        void Promise.all(
          ids.map((id) =>
            data.readWatchlistFlag(id).then(
              (f) => [id, f] as const,
              () => [id, null] as const,
            ),
          ),
        ).then((rows) => !cancelled && setFlags(Object.fromEntries(rows)));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey]);

  const open = useMemo(() => (homes ? listedApplications(homes.filter((h) => h.requisition.status !== 'Closed')) : []), [homes]);
  const column = (a: ListedApplication) => columnOf(a.queue, !!a.outcome);
  const hit = (a: ListedApplication) => {
    const f = a.candidateId ? flags[a.candidateId] : null;
    return !!f && f.status !== null && f.status !== 'Clear' && !f.decision;
  };
  const matches = (a: ListedApplication, s: Show) => s === 'All' || (s === 'Watchlist match' ? hit(a) : column(a) === s);
  const q = search.trim().toLowerCase();
  const filtered = open.filter((a) => matches(a, show) && (requisitionId === 'All' || a.requisition.id === requisitionId) && (!q || a.code.toLowerCase().includes(q)));
  const shown = people(filtered, 'Candidate ID');
  const count = (s: Show) => open.filter((a) => matches(a, s)).length;
  const requisitions = (homes ?? []).map((h) => h.requisition).filter((r) => r.status !== 'Closed');
  const interviewsOf = (a: ListedApplication) => (homes?.find((h) => h.requisition.id === a.requisition.id)?.interviews ?? []).filter((v) => v.applicationId === a.id && v.status !== 'Cancelled');

  return (
    <div className={page.root}>
      <div className={page.page}>
        <PageHead title="Candidates" sub={homes ? `${plural(people(open, 'Candidate ID').length, 'candidate')} · ${plural(open.length, 'application')} across your open requisitions` : undefined}>
          <Button onClick={onInbox}>From inbox</Button>
          <Button appearance="primary" onClick={onAdd}>
            Add candidate
          </Button>
        </PageHead>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.bar}>
          <Pills
            label="Show"
            value={show}
            onChange={setShow}
            options={[
              { value: 'All', label: 'All', count: count('All') },
              ...PIPELINE_COLUMNS.map((c) => ({ value: c as Show, label: c, count: count(c) })),
              { value: 'Watchlist match', label: 'Watchlist match', count: count('Watchlist match'), attention: true },
            ]}
          />
          <div className={styles.filters}>
            <Input className={styles.search} placeholder="Search by code" aria-label="Search candidates" value={search} onChange={(_, d) => setSearch(d.value)} />
            <Select aria-label="Requisition" value={requisitionId} onChange={(_, d) => setRequisitionId(d.value)}>
              <option value="All">All requisitions</option>
              {requisitions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} {r.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {!homes && !error ? (
          <Spinner label="Loading candidates" />
        ) : homes && open.length === 0 ? (
          <p className={styles.muted}>No candidates yet. They arrive from the watched inbox, or you add one by hand.</p>
        ) : shown.length === 0 ? (
          <p className={styles.muted}>No candidates match.</p>
        ) : (
          <section className={page.card} aria-label="Candidates">
            <div className={styles.scroll}>
              <table className={styles.table} aria-label="Candidates">
                <thead>
                  <tr>
                    <th className={`${styles.th} ${styles.first}`}>Candidate</th>
                    {['Requisition', 'Stage', 'Watchlist', 'In stage', 'Scorecards'].map((h) => (
                      <th key={h} className={styles.th}>
                        {h}
                      </th>
                    ))}
                    <th className={`${styles.th} ${styles.last}`}>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <Fragment key={p.candidateId}>
                      {p.applications.map((a, i) => {
                        const c = column(a);
                        const w = watchlistChip(a.candidateId ? flags[a.candidateId] : null);
                        const live = interviewsOf(a);
                        const done = live.filter((v) => v.status === 'Feedback submitted').length;
                        const cell = `${styles.td} ${i === 0 ? styles.firstOfPerson : ''}`;
                        return (
                          <tr key={a.id} aria-label={`${p.code} on ${a.requisition.code}`}>
                            <td className={`${cell} ${styles.first}`}>
                              {i === 0 && (
                                <button type="button" className={`${styles.link} ${styles.id}`} onClick={() => onOpen(a.requisition.id, a.id)} aria-label={`Open ${p.code}`}>
                                  {p.code}
                                </button>
                              )}
                            </td>
                            <td className={cell}>
                              <button type="button" className={styles.link} onClick={() => onOpen(a.requisition.id, a.id)}>
                                {a.requisition.code} {a.requisition.name}
                              </button>
                            </td>
                            <td className={cell}>
                              <Chip kind={STAGE_CHIP[c]} size="small">
                                {a.queue === 'Hold' && c !== 'Outcome' ? 'On hold' : c}
                              </Chip>
                            </td>
                            <td className={cell}>
                              {w && (
                                <Chip kind={w.kind} size="small">
                                  {w.text.replace(/^Watchlist /, '').replace(/^./, (x) => x.toUpperCase())}
                                </Chip>
                              )}
                            </td>
                            <td className={cell}>{timeInQueue(a.since, now) ?? '—'}</td>
                            <td className={cell}>{live.length === 0 ? <span className={styles.muted}>None assigned</span> : done === live.length ? `All ${live.length} in` : `${done} of ${live.length} in`}</td>
                            <td className={`${cell} ${styles.last}`}>
                              {a.outcome ? (
                                <>
                                  <Chip kind="human" size="small">
                                    {outcomeWord(a.outcome.action)}
                                  </Chip>
                                  <span className={styles.by}>
                                    {a.outcome.by ?? 'The system'} · {formatDay(a.outcome.at)}
                                  </span>
                                </>
                              ) : (
                                <span className={styles.muted}>None yet</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <div className={`${styles.small} ${styles.muted}`}>Candidates are shown by ID. Open a candidate or one of their applications for the full journey on that requisition.</div>
      </div>
    </div>
  );
}
