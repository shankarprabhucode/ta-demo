import { Input, MessageBar, MessageBarBody, Select, Spinner, makeStyles } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { PageHead } from '../components/ui/PageHead';
import { Pills } from '../components/ui/Pills';
import type { HomeData, TaOsData } from '../data/types';
import { briefChip, briefRows, filterBriefRows, type BriefListFilter } from '../domain/brief';
import { formatDay } from '../domain/format';
import { progressOf } from '../domain/progress';
import { T } from '../tokens';

const useStyles = makeStyles({
  bar: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' },
  filters: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  search: { width: '220px', minHeight: T.size.control },
  select: { minWidth: '140px' },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', minWidth: '1040px', borderCollapse: 'collapse' },
  th: { textAlign: 'left', padding: '14px 12px', fontSize: T.type.label, fontWeight: 400, color: T.color.muted },
  td: { padding: '14px 12px', borderTop: `1px solid ${T.color.divider}`, verticalAlign: 'middle' },
  first: { paddingLeft: T.space.cardPadding },
  last: { paddingRight: T.space.cardPadding, textAlign: 'right', whiteSpace: 'nowrap' },
  open: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '15px',
    fontWeight: 400,
    color: T.color.ink,
    cursor: 'pointer',
    textAlign: 'left',
    ':hover': { color: T.color.accent, textDecoration: 'underline' },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' },
  },
  meta: { fontSize: T.type.meta, color: T.color.muted, marginTop: '2px' },
  small: { fontSize: T.type.meta },
  muted: { color: T.color.muted },
  next: { fontWeight: 400 },
  owner: { marginTop: '6px' },
  foot: { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: `12px ${T.space.cardPadding}`, borderTop: `1px solid ${T.color.divider}` },
});

const PAGE = 10;
const WATCH_MS = 15_000;
const WATCH_READS = 80;

/**
 * Every requisition (design F): where its brief stands, its candidates as the pipeline's counts, and the one next
 * step with who has it. Newest first; nothing is ranked.
 */
export function RequisitionList({
  data,
  reloadKey,
  actorId,
  onOpen,
  onNew,
}: {
  data: TaOsData;
  reloadKey: number;
  actorId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [show, setShow] = useState<BriefListFilter>('Open');
  const [search, setSearch] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const [reads, setReads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, reads]);

  // Where the chain is on each requisition (ADR 0019). While any is at work the list reads again, a limited number
  // of times, so "Processing" turns into its next step by itself.
  const working = useMemo(() => new Map((homes ?? []).map((h) => [h.requisition.id, progressOf(h, new Date())])), [homes]);
  const anyWorking = [...working.values()].some((p) => p.overall === 'processing');
  useEffect(() => {
    if (!anyWorking || reads >= WATCH_READS) return;
    const timer = setTimeout(() => setReads((n) => n + 1), WATCH_MS);
    return () => clearTimeout(timer);
  }, [anyWorking, reads, homes]);

  const rows = useMemo(() => (homes ? briefRows(homes, actorId, now) : []), [homes, actorId, now]);
  const count = (f: BriefListFilter) => filterBriefRows(rows, f, '', false).length;
  const matching = filterBriefRows(rows, show, search, mineOnly);
  const shown = matching.slice(0, limit);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <PageHead title="Requisitions" sub={homes ? `${count('Open')} open · ${count('Waiting on me')} ${count('Waiting on me') === 1 ? 'is' : 'are'} waiting on you` : undefined}>
          <Button appearance="primary" onClick={onNew}>
            New requisition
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
            onChange={(v) => (setShow(v), setLimit(PAGE))}
            options={[
              { value: 'Open', label: 'Open', count: count('Open') },
              { value: 'Waiting on me', label: 'Waiting on me', count: count('Waiting on me'), attention: true },
              { value: 'Closed', label: 'Closed' },
            ]}
          />
          <div className={styles.filters}>
            <Input className={styles.search} placeholder="Search code or role" aria-label="Search requisitions" value={search} onChange={(_, d) => (setSearch(d.value), setLimit(PAGE))} />
            <Select className={styles.select} aria-label="Owner" value={mineOnly ? 'mine' : 'any'} onChange={(_, d) => setMineOnly(d.value === 'mine')}>
              <option value="any">Anyone's</option>
              <option value="mine">Mine</option>
            </Select>
          </div>
        </div>
        {!homes && !error ? (
          <Spinner label="Loading requisitions" />
        ) : homes && homes.length === 0 ? (
          <p className={styles.muted}>No requisitions yet. Choose New requisition and paste the job description as you have it.</p>
        ) : matching.length === 0 ? (
          <p className={styles.muted}>No requisitions match.</p>
        ) : (
          <section className={page.card}>
            <div className={styles.scroll}>
              <table className={styles.table} aria-label="Requisitions">
                <thead>
                  <tr>
                    <th className={`${styles.th} ${styles.first}`}>Requisition</th>
                    <th className={styles.th}>Brief</th>
                    <th className={styles.th}>Candidates</th>
                    <th className={styles.th}>Next step</th>
                    <th className={`${styles.th} ${styles.last}`}>Opened</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.id} aria-label={r.code}>
                      <td className={`${styles.td} ${styles.first}`}>
                        <button type="button" className={styles.open} onClick={() => onOpen(r.id)} aria-label={`${r.code} ${r.name}`}>
                          {r.name}
                        </button>
                        <div className={styles.meta}>{r.meta}</div>
                      </td>
                      <td className={styles.td}>
                        <Chip kind={briefChip(r.brief)}>{r.brief}</Chip>
                      </td>
                      <td className={`${styles.td} ${styles.small}`}>{r.candidates ?? <span className={styles.muted}>None yet</span>}</td>
                      <td className={styles.td}>
                        {working.get(r.id)?.overall === 'processing' ? (
                          <>
                            <Chip kind="stage" size="small">
                              Processing
                            </Chip>
                            <div className={`${styles.meta} ${styles.small}`}>{working.get(r.id)!.headline}</div>
                          </>
                        ) : working.get(r.id)?.overall === 'attention' && !r.next ? (
                          <>
                            <Chip kind="partly" size="small">
                              Needs a look
                            </Chip>
                            <div className={`${styles.meta} ${styles.small}`}>{working.get(r.id)!.headline}</div>
                          </>
                        ) : r.next ? (
                          <>
                            <div className={styles.next}>{r.next.title}</div>
                            <div className={styles.owner}>
                              <Chip kind={r.next.mine ? 'partly' : 'neutral'} size="small">
                                {r.next.owner}
                              </Chip>
                            </div>
                          </>
                        ) : (
                          <span className={styles.muted}>Nothing waiting</span>
                        )}
                      </td>
                      <td className={`${styles.td} ${styles.last} ${styles.small} ${styles.muted}`}>{r.openedAt ? formatDay(r.openedAt) : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.foot}>
              <span className={`${styles.small} ${styles.muted}`}>
                Showing {shown.length} of {matching.length}
              </span>
              {matching.length > shown.length && <Button onClick={() => setLimit((n) => n + PAGE)}>Show more</Button>}
            </div>
          </section>
        )}
        <div className={`${styles.small} ${styles.muted}`}>Brief = job description, criteria and market research. A requisition takes candidates once all three are approved.</div>
      </div>
    </div>
  );
}
