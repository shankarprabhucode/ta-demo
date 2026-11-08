import { Body1, Caption1, Field, Input, MessageBar, MessageBarBody, Select, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { Search20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import { BOARD_COLUMNS } from '../domain/board';
import type { HomeData, Queue, TaOsData } from '../data/types';
import {
  ALL_CANDIDATES,
  CANDIDATE_SORTS,
  filterCandidates,
  listedCandidates,
  scorecardStatus,
  sortCandidates,
  timeInQueue,
  type CandidateFilter,
  type CandidateSort,
} from '../domain/candidates';
import { formatDay } from '../domain/format';
import type { ListFilter } from '../domain/requisitions';
import { stageOf } from '../domain/stages';

const useStyles = makeStyles({
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  bar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  search: { minWidth: '240px' },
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
    whiteSpace: 'nowrap',
  },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  open: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    color: C.link,
    fontWeight: tokens.fontWeightSemibold,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { textDecoration: 'underline' },
  },
  muted: { color: C.muted },
});

/** Every candidate on every requisition. Opening one shows its record on the requisition's Candidates tab. */
export function AllCandidates({
  data,
  reloadKey,
  onOpen,
}: {
  data: TaOsData;
  reloadKey: number;
  onOpen: (requisitionId: string, candidateId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [filter, setFilter] = useState<CandidateFilter>(ALL_CANDIDATES);
  const [sort, setSort] = useState<CandidateSort>('Candidate ID');
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey]);

  const all = useMemo(() => (homes ? listedCandidates(homes) : []), [homes]);
  const shown = useMemo(() => sortCandidates(filterCandidates(all, filter), sort), [all, filter, sort]);
  const requisitions = useMemo(
    () => (homes ?? []).map((h) => h.requisition).filter((r) => filter.show === 'All' || (filter.show === 'Closed') === (r.status === 'Closed')),
    [homes, filter.show],
  );
  const set = (over: Partial<CandidateFilter>) => setFilter((f) => ({ ...f, ...over }));

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div>
          <h1 className={styles.h1}>Candidates</h1>
          <Body1 className={styles.muted}>Every candidate on every requisition, by ID. Open one to see their evidence, scorecards, outcome and activity.</Body1>
        </div>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.bar}>
          <Segmented label="Show" options={['Open', 'All', 'Closed'] as const} value={filter.show} onChange={(show: ListFilter) => set({ show, requisitionId: 'All' })} />
          <Field label="Queue">
            <Select value={filter.queue} onChange={(_, d) => set({ queue: d.value as Queue | 'All' })}>
              <option value="All">All queues</option>
              {BOARD_COLUMNS.map((q) => (
                <option key={q}>{q}</option>
              ))}
            </Select>
          </Field>
          <Field label="Requisition">
            <Select value={filter.requisitionId} onChange={(_, d) => set({ requisitionId: d.value })}>
              <option value="All">All requisitions</option>
              {requisitions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sort">
            <Select value={sort} onChange={(_, d) => setSort(d.value as CandidateSort)}>
              {CANDIDATE_SORTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Input
            className={styles.search}
            contentBefore={<Search20Regular aria-hidden />}
            placeholder="Search by code"
            aria-label="Search candidates"
            value={filter.search}
            onChange={(_, d) => set({ search: d.value })}
          />
        </div>
        {!homes && !error ? (
          <Spinner label="Loading candidates" />
        ) : homes && all.length === 0 ? (
          <Body1>No candidates yet. Upload resumes in the back office, then run matching from a requisition's Overview.</Body1>
        ) : shown.length === 0 ? (
          <Body1 className={styles.muted}>No candidates match.</Body1>
        ) : (
          <section className={page.card} aria-label="Candidates">
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {['Candidate', 'Requisition', 'Stage', 'Queue', 'In queue', 'Scorecards', 'Outcome'].map((h) => (
                      <th key={h} className={styles.th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((c) => (
                    <tr key={c.id} aria-label={c.code}>
                      <td className={styles.td}>
                        <button type="button" className={styles.open} onClick={() => onOpen(c.requisition.id, c.id)}>
                          {c.code}
                        </button>
                      </td>
                      <td className={styles.td}>
                        <Caption1>
                          {c.requisition.code} {c.requisition.name}
                        </Caption1>
                      </td>
                      <td className={styles.td}>
                        <Chip kind={c.requisition.status === 'Closed' ? 'neutral' : 'stage'} size="small">
                          {stageOf(c.requisition.status)}
                        </Chip>
                      </td>
                      <td className={styles.td}>
                        <QueueChip queue={c.queue} size="small" />
                      </td>
                      <td className={styles.td}>
                        <Caption1>{timeInQueue(c.since, now) ?? '—'}</Caption1>
                      </td>
                      <td className={styles.td}>
                        <Caption1>{scorecardStatus(c.cards)}</Caption1>
                      </td>
                      <td className={styles.td}>
                        {c.outcome ? (
                          <div className={styles.cell}>
                            <Chip kind="human" size="small">
                              {c.outcome.action}
                            </Chip>
                            <Caption1 className={styles.muted}>
                              {c.outcome.by ?? 'The system'} · {formatDay(c.outcome.at)}
                            </Caption1>
                          </div>
                        ) : (
                          <Caption1 className={styles.muted}>None yet</Caption1>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
