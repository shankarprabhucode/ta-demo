import { Body1, Button, Caption1, Input, MessageBar, MessageBarBody, Spinner, Text, makeStyles, tokens } from '@fluentui/react-components';
import { Add20Regular, Search20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { FilterBar } from '../components/dashboard/FilterBar';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import type { HomeData, TaOsData } from '../data/types';
import { NO_FILTER, applyFilter, filterOptions, type DashboardFilter } from '../domain/dashboard';
import { formatDay } from '../domain/format';
import { queueCounts } from '../domain/home';
import { filterRows, listRows, type ListFilter } from '../domain/requisitions';
import { stageOf } from '../domain/stages';

const useStyles = makeStyles({
  headRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  search: { minWidth: '280px' },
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
  chips: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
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

/** Every requisition, with the filters that used to sit on the dashboard. */
export function RequisitionList({ data, reloadKey, onOpen, onNew }: { data: TaOsData; reloadKey: number; onOpen: (id: string) => void; onNew: () => void }) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [show, setShow] = useState<ListFilter>('Open');
  const [filter, setFilter] = useState<DashboardFilter>(NO_FILTER);
  const [search, setSearch] = useState('');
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

  const options = useMemo(() => (homes ? filterOptions(homes) : null), [homes]);
  const byId = useMemo(() => new Map((homes ?? []).map((h) => [h.requisition.id, h])), [homes]);
  const shown = useMemo(() => (homes ? filterRows(listRows(applyFilter(homes, filter, null, now)), show, search) : []), [homes, filter, show, search, now]);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.headRow}>
          <h1 className={styles.h1}>Requisitions</h1>
          <Button appearance="primary" icon={<Add20Regular />} onClick={onNew}>
            New requisition
          </Button>
        </div>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.bar}>
          <Segmented label="Show" options={['Open', 'All', 'Closed'] as const} value={show} onChange={setShow} />
          <Input
            className={styles.search}
            contentBefore={<Search20Regular aria-hidden />}
            placeholder="Search code or role"
            aria-label="Search requisitions"
            value={search}
            onChange={(_, d) => setSearch(d.value)}
          />
        </div>
        {options && <FilterBar filter={filter} options={options} onChange={setFilter} />}
        {!homes && !error ? (
          <Spinner label="Loading requisitions" />
        ) : homes && homes.length === 0 ? (
          <Body1>No requisitions yet. Ask the TA OS agent in Teams for a new requisition, or add one in the back office.</Body1>
        ) : shown.length === 0 ? (
          <Body1 className={styles.muted}>No requisitions match.</Body1>
        ) : (
          <section className={page.card}>
            <div className={styles.scroll}>
              <table className={styles.table} aria-label="Requisitions">
                <thead>
                  <tr>
                    {['Requisition', 'Stage', 'People', 'Candidates', 'Waiting on people', 'Opened'].map((h) => (
                      <th key={h} className={styles.th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const h = byId.get(r.id);
                    return (
                      <tr key={r.id}>
                        <td className={styles.td}>
                          <div className={styles.cell}>
                            <button type="button" className={styles.open} onClick={() => onOpen(r.id)}>
                              {r.code} {r.name}
                            </button>
                            {r.levelLocation && <Caption1 className={styles.muted}>{r.levelLocation}</Caption1>}
                          </div>
                        </td>
                        <td className={styles.td}>
                          <Chip kind={r.status === 'Closed' ? 'neutral' : 'stage'} size="small">
                            {stageOf(r.status)}
                          </Chip>
                        </td>
                        <td className={styles.td}>
                          <div className={styles.cell}>
                            <Caption1>Hiring manager {r.hiringManager ?? 'not set'}</Caption1>
                            <Caption1 className={styles.muted}>Recruiter {r.recruiter ?? 'not set'}</Caption1>
                          </div>
                        </td>
                        <td className={styles.td}>
                          <div className={styles.chips}>
                            {h &&
                              queueCounts(h.applications)
                                .filter((q) => q.count > 0)
                                .map((q) => <QueueChip key={q.queue} queue={q.queue} count={q.count} size="small" />)}
                            {r.applications === 0 && <Caption1 className={styles.muted}>None yet</Caption1>}
                          </div>
                        </td>
                        <td className={styles.td}>
                          {r.waiting.length === 0 ? (
                            <Caption1 className={styles.muted}>Nothing</Caption1>
                          ) : (
                            <div className={styles.cell}>
                              <Text>{r.waiting[0]!.text}</Text>
                              <Caption1 className={styles.muted}>
                                {r.waiting[0]!.person}
                                {r.waiting.length > 1 ? ` · ${r.waiting.length - 1} more` : ''}
                              </Caption1>
                            </div>
                          )}
                        </td>
                        <td className={styles.td}>
                          <Caption1>{r.openedAt ? formatDay(r.openedAt) : '—'}</Caption1>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
