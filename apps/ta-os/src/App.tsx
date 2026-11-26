import { Button, MessageBar, MessageBarBody, Spinner, Tab, TabList, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ArrowClockwise16Regular, ArrowLeft16Regular, Delete16Regular, Edit16Regular, People16Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useState } from 'react';
import { HiringTeamDialog } from './components/requisition/HiringTeamDialog';
import { DeleteRequisitionDialog, RequisitionDialog } from './components/requisition/RequisitionDialogs';
import { Chip } from './components/ui/Chip';
import { C } from './components/ui/colors';
import type { JdSource, Requisition, RequisitionInput, TaOsData, TeamRole } from './data/types';
import { daysSince, formatDay, plural } from './domain/format';
import type { PendingTarget } from './domain/home';
import { sessionStore, writePlace } from './domain/place';
import { stageOf } from './domain/stages';
import { roleLabel } from './domain/work';
import { Activity } from './screens/Activity';
import { AllCandidates } from './screens/AllCandidates';
import { Calendar } from './screens/Calendar';
import { Candidates } from './screens/Candidates';
import { CriteriaReview } from './screens/CriteriaReview';
import { Dashboard } from './screens/Dashboard';
import { Inbox } from './screens/Inbox';
import { JdReview } from './screens/JdReview';
import { KitReview } from './screens/KitReview';
import { MarketBrief } from './screens/MarketBrief';
import { MyScorecards } from './screens/MyScorecards';
import { RequisitionList } from './screens/RequisitionList';
import { RequisitionHome, type RequisitionHeading } from './screens/RequisitionHome';
import { ScreeningMatrix } from './screens/ScreeningMatrix';
import { Tasks, type TasksView } from './screens/Tasks';
import { ScreeningQuestions } from './screens/ScreeningQuestions';
import { RoleLayout } from './components/role/RoleLayout';
import type { RoleSection } from './domain/workflow';
import { Watchlists } from './screens/Watchlists';
import type { WorkTarget } from './domain/tasks';

const useStyles = makeStyles({
  root: { height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: C.canvas },
  appBar: {
    height: '52px',
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    padding: '0 24px',
    backgroundColor: C.appBar,
    color: C.appBarText,
  },
  brand: { color: '#FFFFFF', fontWeight: tokens.fontWeightBold, fontSize: '16px', marginRight: '20px', letterSpacing: '0.02em' },
  navItem: {
    height: '52px',
    padding: '0 12px',
    background: 'none',
    border: 'none',
    borderBottom: '3px solid transparent',
    color: C.appBarText,
    font: 'inherit',
    fontSize: '14px',
    fontWeight: tokens.fontWeightSemibold,
    cursor: 'pointer',
    ':hover': { color: '#FFFFFF' },
    ':focus-visible': { outline: '2px solid #FFFFFF', outlineOffset: '-4px' },
  },
  navOn: { color: '#FFFFFF', borderBottom: `3px solid ${C.accent}` },
  spacer: { flex: 1 },
  viewing: { fontSize: '13px', color: C.appBarText, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  viewingName: { color: '#FFFFFF', fontWeight: tokens.fontWeightSemibold },
  center: { margin: '16px 24px' },
  reqHead: { backgroundColor: '#FFFFFF', borderBottom: `1px solid ${C.border}`, flexShrink: 0 },
  reqInner: { maxWidth: '1392px', margin: '0 auto', padding: '14px 24px 0', boxSizing: 'border-box' },
  back: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    color: C.link,
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '13px',
    cursor: 'pointer',
    ':hover': { textDecoration: 'underline' },
  },
  titleRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap', marginTop: '6px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0, color: C.text },
  meta: { color: C.muted, fontSize: '14px', marginTop: '4px' },
  tabs: { marginTop: '10px', marginLeft: '-10px', flexWrap: 'wrap' },
});

/** Where the app was opened from: query parameters of the app URL (Teams cards, the agent) and the environment. */
export interface LaunchParams {
  reqId: string | null;
  applicationId: string | null;
  /** A scorecard to open (the Teams scorecard notice links here). */
  scorecardId?: string | null;
  /**
   * Which page to open. With a requisition: home (default), role, jd, criteria, market (sections of Role), queues, candidates, kit,
   * ratings, activity or scorecards.
   * Without one: dashboard (My day, the default), requisitions, candidates, interviews, inbox, calendar or tasks.
   */
  page?: string | null;
  /** With a requisition: the section it was opened from (a place restored after a refresh). */
  section?: string | null;
  /** Session storage key for the place, so a refresh comes back to it (domain/place.ts). Not kept when absent. */
  placeKey?: string;
  /** Dataverse URL, for links to the model-driven back office. */
  orgUrl?: string | null;
}

// 'role' opens the Role tab on the section that needs a person; 'jd', 'criteria' and 'market' open one of its sections,
// so card links and saved places from before the Role tab still land in the right place.
type Page = 'home' | 'role' | 'jd' | 'criteria' | 'market' | 'queues' | 'candidates' | 'kit' | 'ratings' | 'activity' | 'scorecards';
const PAGES: readonly Page[] = ['home', 'role', 'jd', 'criteria', 'market', 'queues', 'candidates', 'kit', 'ratings', 'activity', 'scorecards'];
const ROLE_PAGES: readonly Page[] = ['role', 'jd', 'criteria', 'market'];
const TABS: [Page, string][] = [
  ['home', 'Overview'],
  ['role', 'Role'],
  ['queues', 'Screening'],
  ['candidates', 'Candidates'],
  ['kit', 'Interviews'],
  ['activity', 'Activity'],
];
// The workspace (ADR 0010): My day keeps the key 'dashboard', so older links and saved places still open it.
type Section = 'dashboard' | 'requisitions' | 'candidates' | 'inbox' | 'calendar' | 'tasks' | 'watchlist' | 'screening';
const SECTIONS: readonly Section[] = ['dashboard', 'requisitions', 'candidates', 'inbox', 'calendar', 'tasks', 'watchlist', 'screening'];
const NAV: [Section, string][] = [
  ['dashboard', 'My day'],
  ['requisitions', 'Requisitions'],
  ['candidates', 'Candidates'],
  ['inbox', 'Inbox'],
  ['calendar', 'Calendar'],
  ['tasks', 'My tasks'],
  ['watchlist', 'Watchlist'],
  ['screening', 'Screening questions'],
];
const BACK: Record<Section, string> = {
  dashboard: 'My day',
  requisitions: 'All requisitions',
  candidates: 'All candidates',
  inbox: 'Inbox',
  calendar: 'Calendar',
  tasks: 'My tasks',
  watchlist: 'Watchlist',
  screening: 'Screening questions',
};

export default function App({ data, launch }: { data: TaOsData; launch: LaunchParams }) {
  const styles = useStyles();
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null);
  const [reqId, setReqId] = useState<string | null>(launch.reqId);
  const [page, setPage] = useState<Page>(PAGES.includes(launch.page as Page) ? (launch.page as Page) : launch.applicationId ? 'queues' : 'home');
  // The candidate a page opens on: from the launch link, or from a Candidates row.
  const [focus, setFocus] = useState<string | null>(launch.reqId ? launch.applicationId : null);
  const [section, setSection] = useState<Section>(() => {
    // My interviews became the scorecards on Tasks (ADR 0010); a saved place or old link to it opens Tasks.
    const asked = [launch.section, launch.page].map((s) => (s === 'interviews' ? 'tasks' : s));
    return (asked.find((s) => SECTIONS.includes(s as Section)) as Section | undefined) ?? 'dashboard';
  });
  const [scorecardId, setScorecardId] = useState<string | null>(launch.reqId ? (launch.scorecardId ?? null) : null);

  // Keep the place for a refresh: the player's address bar cannot follow the app (domain/place.ts).
  useEffect(() => {
    if (launch.placeKey) writePlace(sessionStore(), launch.placeKey, { reqId, page: reqId ? page : section, section, applicationId: focus, scorecardId });
  }, [launch.placeKey, reqId, page, section, focus, scorecardId]);
  const [actorId, setActorId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ name: string; role: string } | null>(null);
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

  // "Viewing as": the person's name and the roles they hold on open requisitions (labels, not permissions).
  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    Promise.all([data.userName(actorId), data.loadAllRequisitions()])
      .then(([name, homes]) => !cancelled && setViewer({ name: name ?? 'You', role: roleLabel(homes.filter((h) => h.requisition.status !== 'Closed'), actorId) }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, actorId]);

  const current = requisitions?.find((r) => r.id === reqId);
  const open = (id: string, target?: PendingTarget) => {
    setPage(target && target.kind !== 'record' ? target.kind : 'home');
    setFocus(null);
    setReqId(id);
  };
  const openCandidate = (requisitionId: string, applicationId: string, p: Page = 'candidates') => {
    setFocus(applicationId);
    setPage(p);
    setReqId(requisitionId);
  };
  const openScorecard = (requisitionId: string, id: string) => {
    setScorecardId(id);
    setPage('scorecards');
    setReqId(requisitionId);
  };
  // My tasks opens on the view asked for (My day's Pending with hiring team); the menu opens it on the person's own.
  const [tasksView, setTasksView] = useState<TasksView>('open');
  const go = (s: Section, view: TasksView = 'open') => {
    setTasksView(view);
    setSection(s);
    setReqId(null);
  };
  // Where a work item, an interview or a scorecard opens (ADR 0010); Back returns to the section it came from.
  const openWork = (target: WorkTarget) => {
    if (target.kind === 'requisition') open(target.reqId, target.target);
    else if (target.kind === 'candidate') openCandidate(target.reqId, target.applicationId);
    else if (target.kind === 'scorecard') openScorecard(target.reqId, target.scorecardId);
    else go(target.kind === 'inbox' ? 'inbox' : 'tasks');
  };
  // Home tells the header what it loaded, so the header shows the requisition's people and stage at once.
  const [loaded, setLoaded] = useState<RequisitionHeading | null>(null);
  const onLoaded = useCallback((r: RequisitionHeading) => setLoaded(r), []);
  // Details saved from the header show at once, on any tab; Overview's next load agrees with them.
  const [edited, setEdited] = useState<(Partial<RequisitionHeading> & { id: string }) | null>(null);
  const base: Partial<RequisitionHeading> | undefined = loaded?.id === reqId ? loaded : current;
  const shownReq: Partial<RequisitionHeading> | undefined = base && edited?.id === reqId ? { ...base, ...edited } : base;
  const opened = shownReq?.openedAt ? `Opened ${formatDay(shownReq.openedAt)} (${plural(daysSince(shownReq.openedAt, new Date()) ?? 0, 'day')})` : null;
  const you = (id: string | null | undefined) => (id && id === actorId ? ' (you)' : '');
  // "Hiring manager: A (you) +1": the primary, or the first of the team, and how many more (ADR 0006). Hiring team
  // lists everyone.
  const roleText = (label: string, primary: string | null | undefined, primaryId: string | null | undefined, role: TeamRole) => {
    const others = (shownReq?.team ?? []).filter((m) => m.role === role).map((m) => `${m.name}${you(m.userId)}`);
    const names = [primary ? `${primary}${you(primaryId)}` : null, ...others].filter((n): n is string => !!n);
    if (names.length === 0) return role === 'Coordinator' ? null : `${label}: not set`;
    return `${label}: ${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}`;
  };
  const [teamOpen, setTeamOpen] = useState(false);

  // New requisition, Edit details and Delete: dialogs over any page.
  const [dialog, setDialog] = useState<{ kind: 'new' | 'edit' | 'delete'; initial?: RequisitionInput } | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const openDialog = async (kind: 'new' | 'edit' | 'delete') => {
    setDialogError(null);
    setNotice(null);
    if (kind !== 'delete' && people.length === 0) setPeople(await data.listPeople().catch(() => []));
    if (kind === 'edit' && reqId) {
      const r = (await data.loadHome(reqId)).requisition;
      setDialog({ kind, initial: { name: r.name, level: r.level ?? '', location: r.location ?? '', postingTitle: r.postingTitle ?? '', hiringManagerId: r.hiringManagerId, recruiterId: r.recruiterId } });
      return;
    }
    setDialog({ kind, initial: { name: '', level: '', location: '', hiringManagerId: actorId, recruiterId: null } });
  };
  const runDialog = async (work: () => Promise<void>) => {
    setDialogBusy(true);
    setDialogError(null);
    try {
      await work();
      setDialog(null);
      setRequisitions(await data.listRequisitions());
      setReloadKey((k) => k + 1);
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : String(e));
    } finally {
      setDialogBusy(false);
    }
  };
  const saveRequisition = (input: RequisitionInput, jd: JdSource) =>
    runDialog(async () => {
      if (dialog?.kind === 'edit' && reqId) {
        await data.updateRequisition(reqId, input);
        const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
        setEdited({ id: reqId, ...input, hiringManager: name(input.hiringManagerId), recruiter: name(input.recruiterId) });
        setNotice('Details saved.');
        return;
      }
      const id = await data.createRequisition(input, jd, actorId);
      setNotice(
        jd.kind === 'file'
          ? `Requisition opened as Draft. ${jd.file.name} is being read; then Extract criteria proposes criteria, which appear on Criteria for review.`
          : 'Requisition opened as Draft. Extract criteria is reading the job description; the proposed criteria appear on Criteria for review.',
      );
      open(id);
    });
  const deleteRequisition = () =>
    runDialog(async () => {
      if (!reqId) return;
      const code = shownReq?.code ?? 'The requisition';
      await data.deleteRequisition(reqId);
      setReqId(null);
      setNotice(`${code} and its case file were deleted.`);
    });

  return (
    <div className={styles.root}>
      <header className={styles.appBar}>
        <span className={styles.brand}>TA OS</span>
        <nav aria-label="TA OS" style={{ display: 'flex' }}>
          {NAV.map(([s, label]) => (
            <button
              key={s}
              type="button"
              className={mergeClasses(styles.navItem, !reqId && section === s && styles.navOn)}
              aria-current={!reqId && section === s ? 'page' : undefined}
              onClick={() => go(s)}
            >
              {label}
            </button>
          ))}
        </nav>
        <span className={styles.spacer} />
        {viewer && (
          <span className={styles.viewing}>
            Viewing as <span className={styles.viewingName}>{viewer.name}</span> · {viewer.role}
          </span>
        )}
      </header>
      {reqId && (
        <div className={styles.reqHead}>
          <div className={styles.reqInner}>
            <button type="button" className={styles.back} onClick={() => setReqId(null)}>
              <ArrowLeft16Regular aria-hidden />
              {BACK[section]}
            </button>
            <div className={styles.titleRow}>
              <h1 className={styles.h1}>{shownReq ? `${shownReq.code} ${shownReq.name}` : ''}</h1>
              {shownReq && <Chip kind="stage">{stageOf(shownReq.status ?? null)}</Chip>}
              <span className={styles.spacer} />
              <Button appearance="subtle" size="small" icon={<Edit16Regular />} onClick={() => void openDialog('edit')}>
                Edit details
              </Button>
              <Button
                appearance="subtle"
                size="small"
                icon={<People16Regular />}
                onClick={() => {
                  setNotice(null);
                  setTeamOpen(true);
                  if (people.length === 0) void data.listPeople().then(setPeople).catch(() => undefined);
                }}
              >
                Hiring team
              </Button>
              {(shownReq?.status ?? null) === 'Draft' && (
                <Button appearance="subtle" size="small" icon={<Delete16Regular />} onClick={() => void openDialog('delete')}>
                  Delete
                </Button>
              )}
              <Button appearance="subtle" size="small" icon={<ArrowClockwise16Regular />} onClick={() => setReloadKey((k) => k + 1)}>
                Refresh
              </Button>
            </div>
            {shownReq?.hiringManager !== undefined && (
              <div className={styles.meta}>
                {[
                  shownReq.level,
                  shownReq.location,
                  opened,
                  roleText('Hiring manager', shownReq.hiringManager, shownReq.hiringManagerId, 'Hiring manager'),
                  roleText('Recruiter', shownReq.recruiter, shownReq.recruiterId, 'Recruiter'),
                  roleText('Coordinator', null, null, 'Coordinator'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            <TabList className={styles.tabs} selectedValue={page === 'ratings' ? 'candidates' : ROLE_PAGES.includes(page) ? 'role' : page} onTabSelect={(_, d) => setPage(d.value as Page)} aria-label="Requisition pages">
              {TABS.map(([value, label]) => (
                <Tab key={value} value={value}>
                  {label}
                </Tab>
              ))}
            </TabList>
          </div>
        </div>
      )}
      {notice && (
        <MessageBar intent="success" className={styles.center}>
          <MessageBarBody>{notice}</MessageBarBody>
        </MessageBar>
      )}
      {dialog && dialog.kind !== 'delete' && (
        <RequisitionDialog
          key={dialog.kind}
          mode={dialog.kind}
          initial={dialog.initial!}
          people={people}
          busy={dialogBusy}
          error={dialogError}
          onSave={(input, jd) => void saveRequisition(input, jd)}
          onCancel={() => setDialog(null)}
        />
      )}
      {teamOpen && reqId && (
        <HiringTeamDialog data={data} requisitionId={reqId} people={people} onChanged={() => setReloadKey((k) => k + 1)} onClose={() => setTeamOpen(false)} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteRequisitionDialog
          code={shownReq?.code ?? ''}
          busy={dialogBusy}
          error={dialogError}
          onDelete={() => void deleteRequisition()}
          onCancel={() => setDialog(null)}
        />
      )}
      {error && (
        <MessageBar intent="error" className={styles.center}>
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {!requisitions && !error && <Spinner className={styles.center} label="Loading requisitions" />}
      {!reqId && requisitions && section === 'dashboard' && (
        <Dashboard
          data={data}
          reloadKey={reloadKey}
          actorId={actorId}
          onOpen={open}
          onOpenWork={openWork}
          onGo={go}
          onShowAll={() => setSection('requisitions')}
          onNew={() => void openDialog('new')}
        />
      )}
      {!reqId && requisitions && section === 'requisitions' && <RequisitionList data={data} reloadKey={reloadKey} onOpen={open} onNew={() => void openDialog('new')} />}
      {!reqId && requisitions && section === 'candidates' && <AllCandidates data={data} reloadKey={reloadKey} actorId={actorId} onOpen={(r, c) => openCandidate(r, c)} />}
      {!reqId && requisitions && section === 'inbox' && (
        <Inbox data={data} actorId={actorId} reloadKey={reloadKey} requisitions={requisitions} onOpenApplication={(r, c) => openCandidate(r, c)} />
      )}
      {!reqId && requisitions && section === 'calendar' && <Calendar data={data} actorId={actorId} reloadKey={reloadKey} onOpen={openWork} />}
      {!reqId && requisitions && section === 'tasks' && (
        <Tasks key={tasksView} data={data} actorId={actorId} reloadKey={reloadKey} view={tasksView} onOpen={openWork} onOpenRequisition={open} />
      )}
      {!reqId && requisitions && section === 'watchlist' && <Watchlists data={data} reloadKey={reloadKey} />}
      {!reqId && requisitions && section === 'screening' && <ScreeningQuestions data={data} reloadKey={reloadKey} />}
      {reqId && page === 'home' && (
        <RequisitionHome
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          onOpen={(p) => setPage(p)}
          onLoaded={onLoaded}
        />
      )}
      {reqId && ROLE_PAGES.includes(page) && (
        <RoleLayout
          data={data}
          requisitionId={reqId}
          reloadKey={reloadKey}
          section={page === 'role' ? null : (page as RoleSection)}
          onSection={(s) => setPage(s)}
          onOpenInterviews={() => setPage('kit')}
        >
          {page === 'jd' && <JdReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />}
          {page === 'criteria' && <CriteriaReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} />}
          {page === 'market' && <MarketBrief key={reqId} data={data} requisitionId={reqId} requisitionCode={current?.code ?? null} actorId={actorId} reloadKey={reloadKey} />}
        </RoleLayout>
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
          initialScorecardId={scorecardId}
        />
      )}
      {/* Ratings has no tab of its own: it is the Ratings tab of a candidate on the Candidates tab. */}
      {reqId && (page === 'candidates' || page === 'ratings') && (
        <Candidates
          key={`${reqId}:${focus ?? ''}:${page}`}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          initialApplicationId={focus}
          initialTab={page === 'ratings' ? 'ratings' : undefined}
          onOpenApplication={(r, c) => openCandidate(r, c)}
          onOpenScorecard={(id) => openScorecard(reqId, id)}
        />
      )}
      {reqId && page === 'activity' && <Activity key={reqId} data={data} requisitionId={reqId} reloadKey={reloadKey} />}
      {reqId && page === 'queues' && (
        <ScreeningMatrix
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          initialCandidateId={focus}
          reloadKey={reloadKey}
          onOpenRatings={(c) => openCandidate(reqId, c, 'ratings')}
        />
      )}
    </div>
  );
}
