import { Body1, Caption1, Field, Input, MessageBar, MessageBarBody, Select, Spinner, Text, makeStyles, tokens } from '@fluentui/react-components';
import { Search20Regular } from '@fluentui/react-icons';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Chip, QueueChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import { CandidateProfile } from './CandidateProfile';
import { BOARD_COLUMNS } from '../domain/board';
import type { HomeData, Queue, TaOsData } from '../data/types';
import {
  ALL_CANDIDATES,
  CANDIDATE_SORTS,
  filterApplications,
  listedApplications,
  people,
  scorecardStatus,
  timeInQueue,
  type CandidateFilter,
  type CandidateSort,
  type PersonLine,
} from '../domain/candidates';
import { formatDay, plural } from '../domain/format';
import type { ListFilter } from '../domain/requisitions';
import { stageOf } from '../domain/stages';

const useStyles = makeStyles({
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  bar: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  search: { minWidth: '220px' },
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
  td: { padding: '10px 12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  person: { padding: '12px', borderTop: `1px solid ${C.border}`, backgroundColor: '#FAFAFA' },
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

/**
 * Every candidate (the person), each with their applications across requisitions (ADR 0005). Opening a candidate shows
 * their profile (ADR 0013); opening an application shows its record on that requisition's Candidates tab.
 */
export function AllCandidates({
  data,
  reloadKey,
  actorId,
  onOpen,
}: {
  data: TaOsData;
  reloadKey: number;
  actorId: string | null;
  onOpen: (requisitionId: string, applicationId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [filter, setFilter] = useState<CandidateFilter>(ALL_CANDIDATES);
  const [sort, setSort] = useState<CandidateSort>('Candidate ID');
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const [profileId, setProfileId] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, loads]);

  const all = useMemo(() => (homes ? listedApplications(homes) : []), [homes]);
  // A candidate shows when any of their applications matches, with just the applications that match.
  const shown = useMemo(() => people(filterApplications(all, filter), sort), [all, filter, sort]);
  const requisitions = useMemo(
    () => (homes ?? []).map((h) => h.requisition).filter((r) => filter.show === 'All' || (filter.show === 'Closed') === (r.status === 'Closed')),
    [homes, filter.show],
  );
  const set = (over: Partial<CandidateFilter>) => setFilter((f) => ({ ...f, ...over }));
  // The profile shows every application of the person, whatever the filter.
  const profile: PersonLine | null = useMemo(
    () => (profileId ? (people(all, 'Candidate ID').find((p) => p.candidateId === profileId) ?? null) : null),
    [all, profileId],
  );
  const requisitionCodes = useMemo(
    () => Object.fromEntries((homes ?? []).map((h) => [h.requisition.id, { code: h.requisition.code, name: h.requisition.name, status: h.requisition.status }])),
    [homes],
  );

  if (profile) {
    return (
      <CandidateProfile
        data={data}
        person={profile}
        requisitionCodes={requisitionCodes}
        actorId={actorId}
        reloadKey={reloadKey + loads}
        onBack={() => setProfileId(null)}
        onOpenApplication={onOpen}
        onChanged={() => setLoads((n) => n + 1)}
      />
    );
  }

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div>
          <h1 className={styles.h1}>Candidates</h1>
          <Body1 className={styles.muted}>
            Every candidate by ID, with each requisition they applied to. Open a candidate for their profile, or an application for its evidence, scorecards and outcome.
          </Body1>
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
          <Body1>No candidates yet. Add one from a requisition's Candidates tab.</Body1>
        ) : shown.length === 0 ? (
          <Body1 className={styles.muted}>No candidates match.</Body1>
        ) : (
          <section className={page.card} aria-label="Candidates">
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    {['Requisition', 'Stage', 'Queue', 'In queue', 'Scorecards', 'Outcome'].map((h) => (
                      <th key={h} className={styles.th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((p) => (
                    <Fragment key={p.candidateId}>
                      <tr aria-label={p.code}>
                        <td className={styles.person} colSpan={6}>
                          <button type="button" className={styles.open} onClick={() => setProfileId(p.candidateId)} aria-label={`Open ${p.code}'s profile`}>
                            <Text weight="semibold">{p.code}</Text>
                          </button>{' '}
                          <Caption1 className={styles.muted}>· {plural(p.applications.length, 'application')}</Caption1>
                        </td>
                      </tr>
                      {p.applications.map((a) => (
                        <tr key={a.id} aria-label={`${p.code} on ${a.requisition.code}`}>
                          <td className={styles.td}>
                            <button type="button" className={styles.open} onClick={() => onOpen(a.requisition.id, a.id)}>
                              {a.requisition.code} {a.requisition.name}
                            </button>
                          </td>
                          <td className={styles.td}>
                            <Chip kind={a.requisition.status === 'Closed' ? 'neutral' : 'stage'} size="small">
                              {stageOf(a.requisition.status)}
                            </Chip>
                          </td>
                          <td className={styles.td}>
                            <QueueChip queue={a.queue} size="small" />
                          </td>
                          <td className={styles.td}>
                            <Caption1>{timeInQueue(a.since, now) ?? '—'}</Caption1>
                          </td>
                          <td className={styles.td}>
                            <Caption1>{scorecardStatus(a.cards)}</Caption1>
                          </td>
                          <td className={styles.td}>
                            {a.outcome ? (
                              <div className={styles.cell}>
                                <Chip kind="human" size="small">
                                  {a.outcome.action}
                                </Chip>
                                <Caption1 className={styles.muted}>
                                  {a.outcome.by ?? 'The system'} · {formatDay(a.outcome.at)}
                                </Caption1>
                              </div>
                            ) : (
                              <Caption1 className={styles.muted}>None yet</Caption1>
                            )}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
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
