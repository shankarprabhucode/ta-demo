import { Menu, MenuItem, MenuList, MenuPopover, MenuTrigger, MessageBar, MessageBarBody, Spinner, makeStyles } from '@fluentui/react-components';
import { MoreHorizontal20Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useState } from 'react';
import { AssistantChat } from './components/assistant/AssistantChat';
import { HiringTeamDialog } from './components/requisition/HiringTeamDialog';
import { DeleteRequisitionDialog, RequisitionDialog } from './components/requisition/RequisitionDialogs';
import { Button } from './components/ui/Button';
import { RequisitionHeader } from './components/ui/RequisitionHeader';
import { TopBar } from './components/ui/TopBar';
import { C } from './components/ui/colors';
import { T } from './tokens';
import type { JdSource, Requisition, RequisitionInput, TaOsData, TeamRole } from './data/types';
import { gradeLabel, type TeamPick } from './domain/requisitions';
import { toAssign } from './domain/inbox';
import { stageOf } from './domain/stages';
import type { PendingTarget } from './domain/home';
import { sessionStore, writePlace } from './domain/place';
import { roleLabel } from './domain/work';
import { IN_APP_ASSISTANT } from './domain/assistant';
import { Activity } from './screens/Activity';
import { AddCandidate } from './screens/AddCandidate';
import { AllCandidates } from './screens/AllCandidates';
import { Candidates } from './screens/Candidates';
import { CriteriaReview } from './screens/CriteriaReview';
import { Interviews } from './screens/Interviews';
import { Inbox } from './screens/Inbox';
import { JdReview } from './screens/JdReview';
import { MarketBrief } from './screens/MarketBrief';
import { NewRequisition } from './screens/NewRequisition';
import { RequisitionList } from './screens/RequisitionList';
import { Brief, type RequisitionHeading } from './screens/Brief';
import { Today } from './screens/Today';
import type { CandidateView } from './components/candidates/CandidatePage';
import { ScreeningQuestions } from './screens/ScreeningQuestions';
import { Connections } from './screens/Connections';
import { SETTINGS_PAGES, Settings, type SettingsPage } from './screens/Settings';
import { Watchlists } from './screens/Watchlists';

const useStyles = makeStyles({
  root: { height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: C.canvas, color: C.text },
  // In line with the page's content: the same width and gutters as Page.
  center: { flexShrink: 0, boxSizing: 'border-box', width: `calc(100% - 2 * ${T.space.gutter})`, maxWidth: T.space.contentMax, margin: '16px auto 0' },
  // Until Today is rebuilt (it takes in My tasks and Calendar): the three pages it replaces, one click apart.
  sub: { flexShrink: 0, backgroundColor: C.surface, borderBottom: `1px solid ${C.border}` },
  subInner: { maxWidth: T.space.barMax, margin: '0 auto', boxSizing: 'border-box', padding: `6px ${T.space.gutter}`, display: 'flex', gap: '2px', flexWrap: 'wrap' },
  subItem: {
    padding: '6px 10px',
    borderRadius: '8px',
    background: 'none',
    border: 'none',
    font: 'inherit',
    fontSize: T.type.meta,
    fontWeight: 500,
    color: T.color.navText,
    cursor: 'pointer',
    ':hover': { backgroundColor: T.color.navHover, color: C.text },
    ':focus-visible': { outline: `2px solid ${C.accent}`, outlineOffset: '1px' },
  },
  subOn: { color: C.text, fontWeight: 600 },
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
  /** The Settings page that was open. */
  settings?: string | null;
  /** Session storage key for the place, so a refresh comes back to it (domain/place.ts). Not kept when absent. */
  placeKey?: string;
  /** Dataverse URL, for links to the model-driven back office. */
  orgUrl?: string | null;
}

// 'home' is the Brief; 'jd', 'criteria' and 'market' are its three review steps, each a page with a way back to it.
// Card links and saved places to the old Job description, Criteria and Market tabs still land on those pages.
type Page = 'home' | 'role' | 'jd' | 'criteria' | 'market' | 'queues' | 'candidates' | 'kit' | 'ratings' | 'activity' | 'scorecards';
const PAGES: readonly Page[] = ['home', 'role', 'jd', 'criteria', 'market', 'queues', 'candidates', 'kit', 'ratings', 'activity', 'scorecards'];
const ROLE_PAGES: readonly Page[] = ['role', 'jd', 'criteria', 'market'];
// The requisition's tabs (the design's three). 'queues' and 'kit' are the old Screening and Interviews tabs: a link or
// saved place to them opens Candidates (the pipeline) or the Brief.
const tabsFor = (candidates: number | null): [Page, string][] => [
  ['home', 'Brief'],
  ['candidates', candidates === null ? 'Candidates' : `Candidates · ${candidates}`],
  ['activity', 'Activity'],
];
// The top bar's sections. Today keeps the key 'dashboard', so older links and saved places still open it; Interviews
// (the week) is opened from Today. Watchlists, Screening questions and Connections live under Settings.
type Section = 'dashboard' | 'requisitions' | 'candidates' | 'inbox' | 'interviews' | 'settings';
const SECTIONS: readonly Section[] = ['dashboard', 'requisitions', 'candidates', 'inbox', 'interviews', 'settings'];
type NavKey = 'dashboard' | 'requisitions' | 'candidates' | 'inbox';
const NAV: [NavKey, string][] = [
  ['dashboard', 'Today'],
  ['requisitions', 'Requisitions'],
  ['candidates', 'Candidates'],
  ['inbox', 'Inbox'],
];
// Sections from before Settings: an older link or saved place to them opens the Settings page that replaced them.
const OLD_SETTINGS: Record<string, SettingsPage> = { watchlist: 'watchlists', screening: 'screening' };

export default function App({ data, launch }: { data: TaOsData; launch: LaunchParams }) {
  const styles = useStyles();
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null);
  const [reqId, setReqId] = useState<string | null>(launch.reqId);
  const [page, setPage] = useState<Page>(PAGES.includes(launch.page as Page) ? (launch.page as Page) : launch.applicationId ? 'queues' : 'home');
  // The candidate a page opens on: from the launch link, or from a Candidates row.
  const [focus, setFocus] = useState<string | null>(launch.reqId ? launch.applicationId : null);
  const [section, setSection] = useState<Section>(() => {
    // My tasks and Calendar are part of Today now; a saved place or old link to them opens it.
    const asked = [launch.section, launch.page].map((s) => (s === 'tasks' || s === 'calendar' ? 'dashboard' : s && s in OLD_SETTINGS ? 'settings' : s));
    return (asked.find((s) => SECTIONS.includes(s as Section)) as Section | undefined) ?? 'dashboard';
  });
  const [settingsPage, setSettingsPage] = useState<SettingsPage>(() => {
    const asked = [launch.settings, launch.section, launch.page].map((s) => (s && s in OLD_SETTINGS ? OLD_SETTINGS[s] : s));
    return (asked.find((s) => SETTINGS_PAGES.includes(s as SettingsPage)) as SettingsPage | undefined) ?? 'watchlists';
  });
  // The page a candidate opens on (the journey unless a link or a list asks for a task page).
  const [candidateView, setCandidateView] = useState<CandidateView | undefined>(undefined);

  // Keep the place for a refresh: the player's address bar cannot follow the app (domain/place.ts).
  useEffect(() => {
    if (launch.placeKey) writePlace(sessionStore(), launch.placeKey, { reqId, page: reqId ? page : section, section, settings: settingsPage, applicationId: focus });
  }, [launch.placeKey, reqId, page, section, settingsPage, focus]);
  const [actorId, setActorId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ name: string; role: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Applications waiting to be assigned, for the count beside Inbox. A mailbox that cannot be read shows no count.
  const [inboxCount, setInboxCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    data
      .listInboxMessages()
      .then((m) => !cancelled && setInboxCount(toAssign(m).length))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, section, reqId]);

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
    // The old Screening and Interviews pages are the pipeline now; an outcome opens on the first candidate waiting for one.
    const kind = target?.kind;
    setPage(kind === 'jd' || kind === 'criteria' || kind === 'market' ? kind : kind === 'queues' ? 'candidates' : kind === 'ratings' ? 'ratings' : 'home');
    setFocus(null);
    setCandidateView(undefined);
    setReqId(id);
  };
  const openCandidate = (requisitionId: string, applicationId: string, view?: CandidateView) => {
    setFocus(applicationId);
    setCandidateView(view);
    setPage('candidates');
    setReqId(requisitionId);
  };
  const go = (s: Section) => {
    setSection(s);
    setReqId(null);
    // Leaving the New requisition or Add candidate page by the top bar closes it.
    setDialog(null);
    setAddingTo(null);
  };
  // Home tells the header what it loaded, so the header shows the requisition's people and stage at once.
  const [loaded, setLoaded] = useState<RequisitionHeading | null>(null);
  const onLoaded = useCallback((r: RequisitionHeading) => setLoaded(r), []);
  // Details saved from the header show at once, on any tab; Overview's next load agrees with them.
  const [edited, setEdited] = useState<(Partial<RequisitionHeading> & { id: string }) | null>(null);
  const base: Partial<RequisitionHeading> | undefined = loaded?.id === reqId ? loaded : current;
  const shownReq: Partial<RequisitionHeading> | undefined = base && edited?.id === reqId ? { ...base, ...edited } : base;
  const you = (id: string | null | undefined) => (id && id === actorId ? ' (you)' : '');
  // "Hiring manager: A (you) +1": the primary, or the first of the team, and how many more (ADR 0006). Hiring team
  // lists everyone.
  const roleText = (label: string, primary: string | null | undefined, primaryId: string | null | undefined, role: TeamRole) => {
    const others = (shownReq?.team ?? []).filter((m) => m.role === role).map((m) => `${m.name}${you(m.userId)}`);
    const names = [primary ? `${primary}${you(primaryId)}` : null, ...others].filter((n): n is string => !!n);
    if (names.length === 0) return role === 'Coordinator' ? null : { label, value: 'not set' };
    return { label, value: `${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}` };
  };
  const fact = (label: string, value: string | null | undefined) => (value ? { label, value } : null);
  const [teamOpen, setTeamOpen] = useState(false);
  // The assistant's chat panel, opened by Ask GTAOS in the top bar.
  const [asking, setAsking] = useState(false);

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
      setDialog({ kind, initial: { name: r.name, level: r.level ?? '', location: r.location ?? '', postingTitle: r.postingTitle ?? '', atsId: r.atsId ?? '', hiringManagerId: r.hiringManagerId, recruiterId: r.recruiterId } });
      return;
    }
    setDialog({ kind, initial: { name: '', level: '', location: '', hiringManagerId: actorId, recruiterId: null } });
  };
  // New requisition and Add candidate are pages of their own (designs G and O); Edit details and Delete stay dialogs.
  const [addingTo, setAddingTo] = useState<{ reqId: string | null; back: string } | null>(null);
  const creating = dialog?.kind === 'new' || !!addingTo;
  // How many candidates the open requisition has, for its Candidates tab.
  const [candidateCount, setCandidateCount] = useState<number | null>(null);
  useEffect(() => {
    if (!reqId) return;
    let cancelled = false;
    data
      .loadHome(reqId)
      .then((h) => !cancelled && setCandidateCount(h.applications.length))
      .catch(() => !cancelled && setCandidateCount(null));
    return () => {
      cancelled = true;
    };
  }, [data, reqId, reloadKey, page]);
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
  const saveRequisition = (input: RequisitionInput, jd: JdSource, team: TeamPick[] = []) =>
    runDialog(async () => {
      if (dialog?.kind === 'edit' && reqId) {
        await data.updateRequisition(reqId, input);
        const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
        setEdited({ id: reqId, ...input, hiringManager: name(input.hiringManagerId), recruiter: name(input.recruiterId) });
        setNotice('Details saved.');
        return;
      }
      const id = await data.createRequisition(input, jd, actorId);
      // The requisition exists now, so a team member who cannot be added is reported, not thrown: trying again would open it twice.
      const missed: string[] = [];
      for (const pick of team) {
        await data.addTeamMember(id, pick.userId, pick.role).catch(() => missed.push(people.find((p) => p.id === pick.userId)?.name ?? 'One person'));
      }
      setNotice(
        (jd.kind === 'file'
          ? `Requisition opened as Draft. ${jd.file.name} is being read; then Extract criteria proposes criteria, which appear on Criteria for review.`
          : 'Requisition opened as Draft. Extract criteria is reading the job description; the proposed criteria appear on Criteria for review.') +
          (missed.length > 0 ? ` ${missed.join(', ')} could not be added to the hiring team; add them from More, Hiring team.` : ''),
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
      <TopBar
        items={NAV.map(([key, label]) => ({ key, label, count: key === 'inbox' ? inboxCount : undefined }))}
        current={creating ? 'requisitions' : reqId ? (section === 'candidates' ? 'candidates' : 'requisitions') : section === 'settings' ? null : section === 'interviews' ? 'dashboard' : (section as NavKey)}
        onNavigate={(key) => go(key)}
        onHome={() => go('dashboard')}
        settingsOpen={!reqId && section === 'settings'}
        onSettings={() => go('settings')}
        onAsk={IN_APP_ASSISTANT ? () => setAsking((a) => !a) : undefined}
        asking={asking}
        user={viewer}
      />
      {reqId && !addingTo && (
        <RequisitionHeader
          title={shownReq?.name ?? ''}
          stage={shownReq ? stageOf(shownReq.status ?? null) : null}
          meta={
            shownReq?.hiringManager !== undefined
              ? [
                  fact('Req', shownReq.code),
                  fact('ATS', shownReq.atsId),
                  // A value from before grades (Senior) is shown as it is, under the same label.
                  fact('Grade', gradeLabel(shownReq.level)?.replace(/^Grade /, '')),
                  fact('Location', shownReq.location),
                  roleText('Hiring manager', shownReq.hiringManager, shownReq.hiringManagerId, 'Hiring manager'),
                  roleText('Recruiter', shownReq.recruiter, shownReq.recruiterId, 'Recruiter'),
                  roleText('Coordinator', null, null, 'Coordinator'),
                ].filter((f): f is { label: string; value: string } => !!f)
              : [fact('Req', shownReq?.code)].filter((f): f is { label: string; value: string } => !!f)
          }
          actions={
            <Menu>
              <MenuTrigger disableButtonEnhancement>
                <Button icon={<MoreHorizontal20Regular />} aria-label="More actions for this requisition">
                  More
                </Button>
              </MenuTrigger>
              <MenuPopover>
                <MenuList>
                  <MenuItem onClick={() => void openDialog('edit')}>Edit details</MenuItem>
                  <MenuItem
                    onClick={() => {
                      setNotice(null);
                      setTeamOpen(true);
                      if (people.length === 0) void data.listPeople().then(setPeople).catch(() => undefined);
                    }}
                  >
                    Hiring team
                  </MenuItem>
                  <MenuItem onClick={() => setReloadKey((k) => k + 1)}>Refresh</MenuItem>
                  {(shownReq?.status ?? null) === 'Draft' && <MenuItem onClick={() => void openDialog('delete')}>Delete requisition</MenuItem>}
                </MenuList>
              </MenuPopover>
            </Menu>
          }
          tabs={tabsFor(candidateCount)}
          selected={page === 'ratings' || page === 'queues' ? 'candidates' : ROLE_PAGES.includes(page) || page === 'kit' || page === 'scorecards' ? 'home' : page}
          onSelect={(p) => (setFocus(null), setCandidateView(undefined), setPage(p))}
        />
      )}
      {notice && (
        <MessageBar intent="success" className={styles.center}>
          <MessageBarBody>{notice}</MessageBarBody>
        </MessageBar>
      )}
      {dialog?.kind === 'new' && (
        <NewRequisition initial={dialog.initial!} people={people} busy={dialogBusy} error={dialogError} onSave={(input, jd, team) => void saveRequisition(input, jd, team)} onCancel={() => setDialog(null)} />
      )}
      {addingTo && requisitions && (
        <AddCandidate
          data={data}
          requisitions={requisitions}
          requisitionId={addingTo.reqId}
          backTo={addingTo.back}
          onCancel={() => setAddingTo(null)}
          onDone={(id, message) => {
            setAddingTo(null);
            setNotice(message);
            setFocus(null);
            setPage('candidates');
            setReqId(id);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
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
      {!reqId && !creating && requisitions && section === 'dashboard' && (
        <Today
          data={data}
          actorId={actorId}
          reloadKey={reloadKey}
          onOpenRequisition={open}
          onOpenCandidate={openCandidate}
          onOpenInterviews={() => go('interviews')}
          onOpenInbox={() => go('inbox')}
          onOpenConnections={() => (setSettingsPage('connections'), go('settings'))}
          onAddCandidate={() => setAddingTo({ reqId: null, back: 'Today' })}
          onNewRequisition={() => void openDialog('new')}
        />
      )}
      {!reqId && !creating && requisitions && section === 'interviews' && (
        <Interviews data={data} actorId={actorId} reloadKey={reloadKey} onBack={() => go('dashboard')} onOpenCandidate={openCandidate} onOpenConnections={() => (setSettingsPage('connections'), go('settings'))} />
      )}
      {!reqId && !creating && requisitions && section === 'requisitions' && <RequisitionList data={data} reloadKey={reloadKey} actorId={actorId} onOpen={open} onNew={() => void openDialog('new')} />}
      {!reqId && !creating && requisitions && section === 'candidates' && <AllCandidates data={data} reloadKey={reloadKey} onOpen={(r, c) => openCandidate(r, c)} onAdd={() => setAddingTo({ reqId: null, back: 'Candidates' })} onInbox={() => go('inbox')} />}
      {!reqId && !creating && requisitions && section === 'inbox' && (
        <Inbox data={data} actorId={actorId} reloadKey={reloadKey} requisitions={requisitions} onOpenApplication={(r, c) => openCandidate(r, c)} onAddCandidate={() => setAddingTo({ reqId: null, back: 'Inbox' })} />
      )}
      {!reqId && !creating && requisitions && section === 'settings' && (
        <Settings page={settingsPage} onPage={setSettingsPage}>
          {settingsPage === 'watchlists' && <Watchlists data={data} reloadKey={reloadKey} onReview={(r, c) => openCandidate(r, c, 'watchlist')} />}
          {settingsPage === 'screening' && <ScreeningQuestions data={data} reloadKey={reloadKey} />}
          {settingsPage === 'connections' && <Connections data={data} actorId={actorId} reloadKey={reloadKey} requisitions={requisitions} />}
        </Settings>
      )}
      {reqId && !addingTo && (page === 'home' || page === 'role' || page === 'kit' || page === 'scorecards') && (
        <Brief
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          onOpen={(p) => setPage(p)}
          onOpenStandard={() => {
            setSettingsPage('screening');
            go('settings');
          }}
          onLoaded={onLoaded}
        />
      )}
      {reqId && !addingTo && page === 'jd' && <JdReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} onBack={() => setPage('home')} />}
      {reqId && !addingTo && page === 'criteria' && <CriteriaReview key={reqId} data={data} requisitionId={reqId} actorId={actorId} reloadKey={reloadKey} onBack={() => setPage('home')} />}
      {reqId && !addingTo && page === 'market' && (
        <MarketBrief key={reqId} data={data} requisitionId={reqId} requisitionCode={current?.code ?? null} actorId={actorId} reloadKey={reloadKey} onBack={() => setPage('home')} />
      )}
      {reqId && !addingTo && (page === 'candidates' || page === 'ratings' || page === 'queues') && (
        <Candidates
          key={`${reqId}:${focus ?? ''}:${page}:${candidateView ?? ''}`}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          reloadKey={reloadKey}
          initialApplicationId={focus}
          initialView={candidateView ?? (page === 'ratings' ? 'outcome' : page === 'queues' && focus ? 'screen' : undefined)}
          onAddCandidate={() => setAddingTo({ reqId, back: 'Pipeline' })}
          onOpenInbox={() => go('inbox')}
          onOpenBrief={() => setPage('home')}
        />
      )}
      {reqId && !addingTo && page === 'activity' && <Activity key={reqId} data={data} requisitionId={reqId} reloadKey={reloadKey} />}
      {/* The in-app assistant (ADR 0018), opened from the top bar while the assistant in Teams cannot be published. */}
      {IN_APP_ASSISTANT && requisitions && (
        <AssistantChat
          data={data}
          actorId={actorId}
          open={asking}
          onOpenChange={setAsking}
          onOpenRequisition={(id, target) => {
            setDialog(null);
            setAddingTo(null);
            open(id, target);
          }}
          onNewRequisition={() => {
            setAddingTo(null);
            setReqId(null);
            void openDialog('new');
          }}
          onRequisitionCreated={() => {
            void data.listRequisitions().then(setRequisitions).catch(() => undefined);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
