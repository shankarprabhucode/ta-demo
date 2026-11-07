import {
  Badge,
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
import {
  ArrowClockwise20Regular,
  ChevronLeft20Regular,
  DataBarVertical20Regular,
  DocumentBulletList20Regular,
  Mail20Regular,
} from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { Requisition, TaOsData } from './data/types';
import type { PendingTarget } from './domain/home';
import { CriteriaReview } from './screens/CriteriaReview';
import { Dashboard } from './screens/Dashboard';
import { Inbox } from './screens/Inbox';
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
  landing: { flex: 1, display: 'flex', minHeight: 0 },
  nav: {
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalS}`,
    borderRight: `1px solid ${tokens.colorNeutralStroke2}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 },
});

/** Where the app was opened from: query parameters of the app URL (Teams cards, the agent) and the environment. */
export interface LaunchParams {
  reqId: string | null;
  candidateId: string | null;
  /** A scorecard to open on My scorecards (the Teams scorecard notice links here). */
  scorecardId?: string | null;
  /**
   * Which page to open. With a requisition: home (default), jd, criteria, market, queues, kit, scorecards or ratings.
   * Without one: dashboard (default), inbox or requisitions.
   */
  page?: string | null;
  /** Dataverse URL, for links to the model-driven back office. */
  orgUrl?: string | null;
}

type Page = 'home' | 'jd' | 'criteria' | 'market' | 'queues' | 'kit' | 'scorecards' | 'ratings';
const PAGES: readonly Page[] = ['home', 'jd', 'criteria', 'market', 'queues', 'kit', 'scorecards', 'ratings'];
type Section = 'dashboard' | 'inbox' | 'requisitions';
const SECTIONS: readonly Section[] = ['dashboard', 'inbox', 'requisitions'];
const SECTION_TITLE: Record<Section, string> = { dashboard: 'Dashboard', inbox: 'Inbox', requisitions: 'Requisitions' };

export default function App({ data, launch }: { data: TaOsData; launch: LaunchParams }) {
  const styles = useStyles();
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null);
  const [reqId, setReqId] = useState<string | null>(launch.reqId);
  const [page, setPage] = useState<Page>(
    launch.candidateId ? 'queues' : PAGES.includes(launch.page as Page) ? (launch.page as Page) : 'home',
  );
  const [section, setSection] = useState<Section>(SECTIONS.includes(launch.page as Section) ? (launch.page as Section) : 'dashboard');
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
  const open = (id: string, target?: PendingTarget) => {
    setPage(target && target.kind !== 'record' ? target.kind : 'home');
    setReqId(id);
  };
  const recordUrl = (table: string, id: string) =>
    launch.orgUrl ? `${launch.orgUrl.replace(/\/$/, '')}/main.aspx?pagetype=entityrecord&etn=${table}&id=${id}` : null;

  return (
    <div className={styles.root}>
      <header className={styles.bar}>
        <Title3>TA OS</Title3>
        {!reqId ? (
          <Text weight="semibold">{SECTION_TITLE[section]}</Text>
        ) : (
          <>
            <Button
              appearance="subtle"
              icon={<ChevronLeft20Regular />}
              onClick={() => {
                setSection('requisitions');
                setReqId(null);
              }}
            >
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
        <div className={styles.landing}>
          <nav className={styles.nav} aria-label="TA OS">
            <TabList vertical selectedValue={section} onTabSelect={(_, d) => setSection(d.value as Section)}>
              <Tab value="dashboard" icon={<DataBarVertical20Regular />}>
                Dashboard
              </Tab>
              <Tab value="inbox" icon={<Mail20Regular />}>
                Inbox <Badge appearance="tint" color="informative" size="small">Soon</Badge>
              </Tab>
              <Tab value="requisitions" icon={<DocumentBulletList20Regular />}>
                Requisitions
              </Tab>
            </TabList>
          </nav>
          <main className={styles.main}>
            {section === 'dashboard' && (
              <Dashboard data={data} reloadKey={reloadKey} actorId={actorId} onOpen={open} onShowAll={() => setSection('requisitions')} />
            )}
            {section === 'inbox' && <Inbox />}
            {section === 'requisitions' && <RequisitionList data={data} reloadKey={reloadKey} onOpen={open} />}
          </main>
        </div>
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
