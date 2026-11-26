import {
  Body1,
  Button,
  Caption1,
  MessageBar,
  MessageBarBody,
  Spinner,
  Tab,
  TabList,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ArrowLeft16Regular, ArrowSync16Regular, BriefcaseSearch20Regular, Dismiss16Regular, PersonAdd16Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ResumeTab } from '../components/candidates/ResumeTab';
import { WatchlistPanel } from '../components/candidates/WatchlistPanel';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { ActivityList } from '../components/ui/ActivityList';
import { Chip, QueueChip, VerdictChip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import type { CandidateFit, HomeData, LogRow, RequisitionMatch, TaOsData } from '../data/types';
import type { PersonLine } from '../domain/candidates';
import { scorecardStatus } from '../domain/candidates';
import { currentMatches, firstSeen, newestApplication } from '../domain/fit';
import { formatDay, formatWhen, plural } from '../domain/format';
import { stageOf } from '../domain/stages';

const useStyles = makeStyles({
  crumbs: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  header: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, padding: '20px 20px 0' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  muted: { color: C.muted },
  columns: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px', alignItems: 'start' },
  column: { display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 },
  facts: { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', margin: 0 },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '8px', borderBottom: `1px solid ${C.divider}`, color: C.muted, fontWeight: tokens.fontWeightSemibold, fontSize: '12px' },
  td: { padding: '8px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  open: { background: 'none', border: 'none', padding: 0, color: C.link, cursor: 'pointer', textAlign: 'left', font: 'inherit', ':hover': { textDecoration: 'underline' } },
  matches: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  match: { display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: tokens.spacingVerticalM, borderTop: `1px solid ${C.divider}`, ':first-child': { borderTop: 'none', paddingTop: 0 } },
  dismissed: { opacity: 0.6 },
  row: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap' },
  evidence: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' },
  quote: { fontStyle: 'italic' },
});

type ProfileTab = 'overview' | 'resume' | 'applications' | 'activity';
const TABS: [ProfileTab, string][] = [
  ['overview', 'Overview'],
  ['resume', 'Resume'],
  ['applications', 'Applications'],
  ['activity', 'Activity'],
];

/**
 * One candidate, the person (ADR 0005, 0013): basic details, the newest resume, the watchlist check, every application
 * and the open requisitions they may fit. Opened from the Candidates tab.
 */
export function CandidateProfile({
  data,
  person,
  requisitionCodes,
  actorId,
  reloadKey,
  onBack,
  onOpenApplication,
  onChanged,
}: {
  data: TaOsData;
  person: PersonLine;
  /** Code and title of every requisition, for the matches. */
  requisitionCodes: Record<string, { code: string; name: string; status: string | null }>;
  actorId: string | null;
  reloadKey: number;
  onBack: () => void;
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
  /** After adding the candidate to a requisition, so the list reloads. */
  onChanged: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const candidateId = person.candidateId.startsWith('application:') ? null : person.candidateId;
  const newest = newestApplication(person);
  const reqIds = useMemo(() => [...new Set(person.applications.map((a) => a.requisition.id))], [person]);

  // Each requisition's case file, for the activity across this person's applications.
  useEffect(() => {
    let cancelled = false;
    Promise.all(reqIds.map((id) => data.loadHome(id)))
      .then((h) => !cancelled && setHomes(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reqIds, reloadKey]);

  const appIds = useMemo(() => new Set(person.applications.map((a) => a.id)), [person]);
  const log: LogRow[] = useMemo(
    () => (homes ?? []).flatMap((h) => h.log).filter((l) => l.applicationId && appIds.has(l.applicationId)).sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? '')),
    [homes, appIds],
  );
  const users = useMemo(() => Object.assign({}, ...(homes ?? []).map((h) => h.users)) as Record<string, string>, [homes]);
  const codes = useMemo(() => Object.fromEntries(person.applications.map((a) => [a.id, `${person.code} on ${a.requisition.code}`])), [person]);
  const seen = firstSeen(person, log.map((l) => l.occurredAt));

  return (
    <div className={page.root}>
      <div className={page.page}>
        <nav className={styles.crumbs} aria-label="Candidate navigation">
          <Button appearance="subtle" icon={<ArrowLeft16Regular />} onClick={onBack}>
            All candidates
          </Button>
        </nav>
        <section className={page.card} aria-label={`${person.code} summary`}>
          <div className={styles.header}>
            <h1 className={styles.h1}>{person.code}</h1>
            <Caption1 className={styles.muted}>
              {[plural(person.applications.length, 'application'), seen && `first seen ${formatDay(seen)}`].filter(Boolean).join(' · ')}
            </Caption1>
            <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as ProfileTab)} aria-label={`${person.code} sections`}>
              {TABS.map(([t, label]) => (
                <Tab key={t} value={t}>
                  {label}
                </Tab>
              ))}
            </TabList>
          </div>
        </section>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}

        {tab === 'overview' && (
          <div className={styles.columns}>
            <div className={styles.column}>
              <SectionCard title="Details">
                <dl className={styles.facts}>
                  <dt className={styles.muted}>Candidate</dt>
                  <dd>{person.code}</dd>
                  <dt className={styles.muted}>First seen</dt>
                  <dd>{seen ? formatWhen(seen) : '—'}</dd>
                  <dt className={styles.muted}>Applications</dt>
                  <dd>{person.applications.map((a) => a.requisition.code).join(', ')}</dd>
                  <dt className={styles.muted}>Latest resume</dt>
                  <dd>
                    {newest ? (
                      <button type="button" className={styles.open} onClick={() => setTab('resume')}>
                        From {newest.requisition.code}
                      </button>
                    ) : (
                      '—'
                    )}
                  </dd>
                </dl>
                <Caption1 className={styles.muted}>Contact details are redacted; the original resume is one click away on the Resume tab, and opening it is logged.</Caption1>
              </SectionCard>
              {candidateId && <WatchlistPanel data={data} candidateId={candidateId} actorId={actorId} reloadKey={reloadKey} onDecided={onChanged} />}
              <Applications person={person} onOpen={onOpenApplication} />
            </div>
            <div className={styles.column}>
              {candidateId && (
                <OpenMatches
                  data={data}
                  candidateId={candidateId}
                  appliedRequisitionIds={reqIds}
                  requisitionCodes={requisitionCodes}
                  reloadKey={reloadKey}
                  onAdded={onChanged}
                />
              )}
            </div>
          </div>
        )}

        {tab === 'resume' &&
          (newest ? (
            <ResumeTab data={data} requisitionId={newest.requisition.id} applicationId={newest.id} actorId={actorId} code={person.code} reloadKey={reloadKey} />
          ) : (
            <Body1>No application, so no resume.</Body1>
          ))}

        {tab === 'applications' && <Applications person={person} onOpen={onOpenApplication} />}

        {tab === 'activity' && (
          <SectionCard title="Activity across applications">
            {!homes ? <Spinner size="tiny" label="Loading activity" /> : <ActivityList log={log} users={users} codes={codes} />}
          </SectionCard>
        )}
      </div>
    </div>
  );
}

function Applications({ person, onOpen }: { person: PersonLine; onOpen: (requisitionId: string, applicationId: string) => void }) {
  const styles = useStyles();
  return (
    <SectionCard title="Applications">
      <table className={styles.table} aria-label="Applications">
        <thead>
          <tr>
            {['Requisition', 'Stage', 'Queue', 'Scorecards', 'Outcome'].map((h) => (
              <th key={h} className={styles.th} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {person.applications.map((a) => (
            <tr key={a.id}>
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
                <Caption1>{scorecardStatus(a.cards)}</Caption1>
              </td>
              <td className={styles.td}>{a.outcome ? <Chip kind="human" size="small">{a.outcome.action}</Chip> : <Caption1 className={styles.muted}>None yet</Caption1>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </SectionCard>
  );
}

/** The open requisitions the candidate may fit: suggestions with verified evidence; a person adds or dismisses. */
function OpenMatches({
  data,
  candidateId,
  appliedRequisitionIds,
  requisitionCodes,
  reloadKey,
  onAdded,
}: {
  data: TaOsData;
  candidateId: string;
  appliedRequisitionIds: string[];
  requisitionCodes: Record<string, { code: string; name: string; status: string | null }>;
  reloadKey: number;
  onAdded: () => void;
}) {
  const styles = useStyles();
  const [fit, setFit] = useState<CandidateFit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  const load = useCallback(() => setLoads((n) => n + 1), []);
  useEffect(() => {
    let cancelled = false;
    data
      .loadFit(candidateId)
      .then((f) => !cancelled && setFit(f))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, candidateId, reloadKey, loads]);

  // While a check runs (Fit requested at is set until the flow ends), look again every 10 seconds.
  const running = !!fit?.requestedAt;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [running, load]);

  const shown = useMemo(() => (fit ? currentMatches(fit.matches, appliedRequisitionIds) : []), [fit, appliedRequisitionIds]);

  const act = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await work();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const add = (m: RequisitionMatch) =>
    act(m.id, async () => {
      await data.addExistingCandidate(m.requisitionId, candidateId);
      await data.setMatchStatus(m.id, 'Added');
      onAdded();
    });

  return (
    <SectionCard
      title="Open requisitions they may fit"
      icon={<BriefcaseSearch20Regular />}
      aside={
        <Button size="small" icon={<ArrowSync16Regular />} disabled={running || !!busy} onClick={() => void act('check', () => data.requestFit(candidateId))}>
          {running ? 'Checking…' : 'Check open requisitions'}
        </Button>
      }
    >
      <Caption1 className={styles.muted}>
        The resume against each open requisition's locked must-haves, every quote checked in the resume. Suggestions only: you decide whether to add the
        candidate.
      </Caption1>
      {error && <Body1 role="alert">{error}</Body1>}
      {!fit && !error && <Spinner size="tiny" label="Loading matches" />}
      {fit && running && <Body1>Checking the open requisitions; this takes a minute or two.</Body1>}
      {fit && !running && shown.length === 0 && (
        <Body1 className={styles.muted}>{fit.lastRun ? 'No other open requisition matched yet.' : 'Not checked yet: choose Check open requisitions.'}</Body1>
      )}
      {shown.length > 0 && (
        <ul className={styles.matches} aria-label="Open requisition matches">
          {shown.map((m) => {
            const r = requisitionCodes[m.requisitionId];
            const dismissed = m.status === 'Dismissed';
            return (
              <li key={m.id} className={mergeClasses(styles.match, dismissed && styles.dismissed)} aria-label={r ? `${r.code} match` : 'Match'}>
                <div className={styles.row}>
                  <Text weight="semibold">{r ? `${r.code} ${r.name}` : 'A requisition'}</Text>
                  <QueueChip queue={m.queue} size="small" />
                  {dismissed && <Chip kind="neutral" size="small">Dismissed</Chip>}
                </div>
                {m.reason && <Caption1 className={styles.muted}>{m.reason}</Caption1>}
                <ul className={styles.evidence}>
                  {m.evidence.map((e) => (
                    <li key={e.criterionId}>
                      <div className={styles.row}>
                        <VerdictChip verdict={e.verdict} size="small" />
                        <Caption1>{e.criterion ?? 'A criterion'}</Caption1>
                      </div>
                      {e.quote && e.verified && <Caption1 className={styles.quote}>“{e.quote}”</Caption1>}
                    </li>
                  ))}
                </ul>
                {!dismissed && (
                  <div className={styles.row}>
                    <Button size="small" appearance="primary" icon={<PersonAdd16Regular />} disabled={!!busy} onClick={() => void add(m)}>
                      Add to {r?.code ?? 'requisition'}
                    </Button>
                    <Button size="small" icon={<Dismiss16Regular />} disabled={!!busy} onClick={() => void act(m.id, () => data.setMatchStatus(m.id, 'Dismissed'))}>
                      Dismiss
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
