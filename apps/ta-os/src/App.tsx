import {
  Button,
  MessageBar,
  MessageBarBody,
  Spinner,
  Tab,
  TabList,
  Text,
  Title3,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowClockwise20Regular, ChevronLeft20Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { Requisition, TaOsData } from './data/types';
import { CriteriaReview } from './screens/CriteriaReview';
import { JdReview } from './screens/JdReview';
import { KitReview } from './screens/KitReview';
import { MarketBrief } from './screens/MarketBrief';
import { MyScorecards } from './screens/MyScorecards';
import { RatingsReview } from './screens/RatingsReview';
import { RequisitionList } from './screens/RequisitionList';
import { RequisitionHome } from './screens/RequisitionHome';
import { ScreeningQueues } from './screens/ScreeningQueues';

const useStyles = makeStyles({
  root: { height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: tokens.colorNeutralBackground1 },
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL}`,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
    flexWrap: 'wrap',
  },
  spacer: { flex: 1 },
  center: { padding: tokens.spacingHorizontalL },
});

/** Where the app was opened from: query parameters of the app URL (Teams cards, the agent) and the environment. */
export interface LaunchParams {
  reqId: string | null;
  candidateId: string | null;
  /** A scorecard to open on My scorecards (the Teams scorecard notice links here). */
  scorecardId?: string | null;
  /** Which tab to open: home (default), jd, criteria, market, queues, kit, scorecards or ratings. */
  page?: string | null;
  /** Dataverse URL, for links to the model-driven back office. */
  orgUrl?: string | null;
}

type Page = 'home' | 'jd' | 'criteria' | 'market' | 'queues' | 'kit' | 'scorecards' | 'ratings';
const PAGES: readonly Page[] = ['home', 'jd', 'criteria', 'market', 'queues', 'kit', 'scorecards', 'ratings'];

export default function App({ data, launch }: { data: TaOsData; launch: LaunchParams }) {
  const styles = useStyles();
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null);
  const [reqId, setReqId] = useState<string | null>(launch.reqId);
  const [page, setPage] = useState<Page>(
    launch.candidateId ? 'queues' : PAGES.includes(launch.page as Page) ? (launch.page as Page) : 'home',
  );
  const [actorId, setActorId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([data.listRequisitions(), data.currentUserId()])
      .then(([reqs, user]) => {
        setRequisitions(reqs);
        setActorId(user);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [data]);

  const current = requisitions?.find((r) => r.id === reqId);
  const recordUrl = (table: string, id: string) =>
    launch.orgUrl ? `${launch.orgUrl.replace(/\/$/, '')}/main.aspx?pagetype=entityrecord&etn=${table}&id=${id}` : null;

  return (
    <div className={styles.root}>
      <header className={styles.bar}>
        <Title3>TA OS</Title3>
        {!reqId ? (
          <Text weight="semibold">Requisitions</Text>
        ) : (
          <>
            <Button appearance="subtle" icon={<ChevronLeft20Regular />} onClick={() => setReqId(null)}>
              All requisitions
            </Button>
            <Text weight="semibold">{current ? label(current) : ''}</Text>
          </>
        )}
        {reqId && (
          <TabList selectedValue={page} onTabSelect={(_, d) => setPage(d.value as Page)}>
          <Tab value="home">Home</Tab>
          <Tab value="jd">JD</Tab>
          <Tab value="criteria">Criteria</Tab>
          <Tab value="market">Market</Tab>
          <Tab value="queues">Screening queues</Tab>
          <Tab value="kit">Interview kit</Tab>
          <Tab value="scorecards">My scorecards</Tab>
          <Tab value="ratings">Ratings</Tab>
        </TabList>
        )}
        <span className={styles.spacer} />
        <Button appearance="subtle" icon={<ArrowClockwise20Regular />} onClick={() => setReloadKey((k) => k + 1)}>
          Refresh
        </Button>
      </header>
      {error && (
        <MessageBar intent="error" className={styles.center}>
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {!requisitions && !error && <Spinner className={styles.center} label="Loading requisitions" />}
      {!reqId && requisitions && (
        <RequisitionList
          data={data}
          reloadKey={reloadKey}
          onOpen={(id) => {
            setPage('home');
            setReqId(id);
          }}
        />
      )}
      {reqId && page === 'home' && (
        <RequisitionHome
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          recordUrl={recordUrl}
          onOpenQueues={() => setPage('queues')}
          onOpenCriteria={() => setPage('criteria')}
          onOpenRatings={() => setPage('ratings')}
          onOpenKit={() => setPage('kit')}
          onOpenMarket={() => setPage('market')}
          onOpenJd={() => setPage('jd')}
        />
      )}
      {reqId && page === 'jd' && <JdReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />}
      {reqId && page === 'market' && (
        <MarketBrief key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />
      )}
      {reqId && page === 'kit' && (
        <KitReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} onOpenCriteria={() => setPage('criteria')} />
      )}
      {reqId && page === 'scorecards' && (
        <MyScorecards
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          initialScorecardId={reqId === launch.reqId ? (launch.scorecardId ?? null) : null}
        />
      )}
      {reqId && page === 'ratings' && (
        <RatingsReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />
      )}
      {reqId && page === 'criteria' && (
        <CriteriaReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />
      )}
      {reqId && page === 'queues' && (
        <ScreeningQueues
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          initialCandidateId={reqId === launch.reqId ? launch.candidateId : null}
          reloadKey={reloadKey}
        />
      )}
    </div>
  );
}

function label(r: Requisition): string {
  return `${r.code} ${r.name}${r.status ? ` (${r.status})` : ''}`;
}
