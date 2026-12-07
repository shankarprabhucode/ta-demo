import { getContext } from '@microsoft/power-apps/app';
import type { IOperationResult } from '@microsoft/power-apps/data';
import { Ta_activitylogsta_kind, Ta_activitylogsta_source } from '../generated/models/Ta_activitylogsModel';
import { Ta_applicationsta_queue, type Ta_applications } from '../generated/models/Ta_applicationsModel';
import { Ta_resumesta_parsestatus, type Ta_resumes } from '../generated/models/Ta_resumesModel';
import { Ta_criteriaversionsta_versionstatus } from '../generated/models/Ta_criteriaversionsModel';
import { Ta_kitquestionsta_kind } from '../generated/models/Ta_kitquestionsModel';
import { Ta_marketdatapointsta_metric } from '../generated/models/Ta_marketdatapointsModel';
import { Ta_marketfindingsta_category, Ta_marketfindingsta_confidence } from '../generated/models/Ta_marketfindingsModel';
import { Ta_scorecarditemsta_rating } from '../generated/models/Ta_scorecarditemsModel';
import { Ta_criterionsta_criteriontype, Ta_criterionsta_flag } from '../generated/models/Ta_criterionsModel';
import { Ta_evidenceitemsta_verdict } from '../generated/models/Ta_evidenceitemsModel';
import { Ta_requisitionsta_requestedaction, Ta_requisitionsta_status, type Ta_requisitions } from '../generated/models/Ta_requisitionsModel';
import { SystemusersService } from '../generated/services/SystemusersService';
import { TA_AppassistantanswerService } from '../generated/services/TA_AppassistantanswerService';
import { TA_AppcheckinboxService } from '../generated/services/TA_AppcheckinboxService';
import { TA_AppcriteriadecisionService } from '../generated/services/TA_AppcriteriadecisionService';
import { TA_AppreopencriteriaService } from '../generated/services/TA_AppreopencriteriaService';
import { TA_AppbriefacknowledgeService } from '../generated/services/TA_AppbriefacknowledgeService';
import { TA_AppJDdecisionService } from '../generated/services/TA_AppJDdecisionService';
import { TA_AppkitdecisionService } from '../generated/services/TA_AppkitdecisionService';
import { TA_ApprecordoutcomeService } from '../generated/services/TA_ApprecordoutcomeService';
import { Ta_activitylogsService } from '../generated/services/Ta_activitylogsService';
import { Ta_criteriaversionsService } from '../generated/services/Ta_criteriaversionsService';
import { Ta_interviewkitsService } from '../generated/services/Ta_interviewkitsService';
import { Ta_jdversionsService } from '../generated/services/Ta_jdversionsService';
import { Ta_kitquestionsService } from '../generated/services/Ta_kitquestionsService';
import { Ta_marketbriefsService } from '../generated/services/Ta_marketbriefsService';
import { Ta_marketdatapointsService } from '../generated/services/Ta_marketdatapointsService';
import { Ta_marketfindingsService } from '../generated/services/Ta_marketfindingsService';
import { Ta_applicationsService } from '../generated/services/Ta_applicationsService';
import { Ta_candidatesService } from '../generated/services/Ta_candidatesService';
import { Ta_resumesService } from '../generated/services/Ta_resumesService';
import { Ta_interviewlevelsService } from '../generated/services/Ta_interviewlevelsService';
import { Ta_interviewlevelsta_roundtype } from '../generated/models/Ta_interviewlevelsModel';
import { Ta_kitquestionsta_answertype, type Ta_kitquestions } from '../generated/models/Ta_kitquestionsModel';
import { Ta_screeninganswersService } from '../generated/services/Ta_screeninganswersService';
import { Ta_screeninganswersta_answertype } from '../generated/models/Ta_screeninganswersModel';
import { Ta_screeningquestionsService } from '../generated/services/Ta_screeningquestionsService';
import { Ta_screeningquestionsta_answertype, type Ta_screeningquestions } from '../generated/models/Ta_screeningquestionsModel';
import { Ta_interviewsService } from '../generated/services/Ta_interviewsService';
import { Ta_interviewsta_interviewstatus, Ta_interviewsta_overallrating, Ta_interviewsta_recommendation, type Ta_interviews } from '../generated/models/Ta_interviewsModel';
import { Ta_hiringteammembersService } from '../generated/services/Ta_hiringteammembersService';
import { Ta_hiringteammembersta_teamrole } from '../generated/models/Ta_hiringteammembersModel';
import { Ta_inboxmessagesta_inboxstatus } from '../generated/models/Ta_inboxmessagesModel';
import { Office365OutlookService } from '../generated/services/Office365OutlookService';
import { Ta_inboxmessagesService } from '../generated/services/Ta_inboxmessagesService';
import { Ta_inboxsourcesService } from '../generated/services/Ta_inboxsourcesService';
import { Ta_tasksta_priority, Ta_tasksta_taskstatus, type Ta_tasks } from '../generated/models/Ta_tasksModel';
import { Ta_tasksService } from '../generated/services/Ta_tasksService';
import { Ta_CheckWatchlistService } from '../generated/services/Ta_CheckWatchlistService';
import { Ta_watchlistentrysService } from '../generated/services/Ta_watchlistentrysService';
import { Ta_watchlistentrysta_list, type Ta_watchlistentrys } from '../generated/models/Ta_watchlistentrysModel';
import { Ta_candidatesta_watchlistdecision, Ta_candidatesta_watchliststatus, type Ta_candidates } from '../generated/models/Ta_candidatesModel';
import { Ta_requisitionmatchesService } from '../generated/services/Ta_requisitionmatchesService';
import { Ta_requisitionmatchesta_matchstatus, Ta_requisitionmatchesta_triagequeue, type Ta_requisitionmatches } from '../generated/models/Ta_requisitionmatchesModel';
import { parseHits } from '../domain/watchlist';
import { parseFitEvidence } from '../domain/fit';
import { Ta_videointerviewsta_videointerviewstatus } from '../generated/models/Ta_videointerviewsModel';
import { Ta_marketfetchesService } from '../generated/services/Ta_marketfetchesService';
import { Ta_videoanswersService } from '../generated/services/Ta_videoanswersService';
import { Ta_videointerviewsService } from '../generated/services/Ta_videointerviewsService';
import { parseFlags } from '../domain/video';
import { cleanRules, folderPaths, parseRules, type GraphFolder } from '../domain/inbox';
import { removeBlocker } from '../domain/candidates';
import { deleteBlocker } from '../domain/requisitions';
import { Ta_criterionsService } from '../generated/services/Ta_criterionsService';
import { Ta_evidenceitemsService } from '../generated/services/Ta_evidenceitemsService';
import { Ta_evidenceversionsService } from '../generated/services/Ta_evidenceversionsService';
import { Ta_requisitionsService } from '../generated/services/Ta_requisitionsService';
import { Ta_scorecarditemsService } from '../generated/services/Ta_scorecarditemsService';
import { Ta_scorecardsService } from '../generated/services/Ta_scorecardsService';
import { Ta_TransitionService } from '../generated/services/Ta_TransitionService';
import { WhoAmIService } from '../generated/services/WhoAmIService';
import type {
  AiAction,
  CalendarEvent,
  TaskInput,
  TaskPriority,
  TaskRow,
  TaskStatus,
  WatchlistDecision,
  WatchlistFlag,
  WatchlistName,
  MatchStatus,
  CriterionFlag,
  ArtifactVersion,
  BriefContent,
  BriefVersionRow,
  JdVersionRow,
  InboxSource,
  InboxStatus,
  InterviewRow,
  InterviewStatus,
  VideoInterview,
  VideoStatus,
  FindingCategory,
  BoardData,
  HomeData,
  KitContent,
  KitVersionRow,
  LogKind,
  MyInterview,
  Queue,
  Rating,
  RatingsData,
  RequisitionStatus,
  ScorecardContent,
  ScorecardDetail,
  ScorecardSummary,
  RunState,
  TaOsData,
  Verdict,
  RequisitionInput,
  JdSource,
  TeamMember,
  TeamRole,
  AnswerType,
  Recommendation,
  ScreeningQuestionRow,
} from './types';
import { ANSWER_TYPES } from './types';

/** Every artifact table shares the Version status choice; the criteria table's map serves for all four. */
const VERSION_STATUS = Ta_criteriaversionsta_versionstatus;
const LOG_LIMIT = 200;
/** Pages of users read for the people pickers, 500 a page. */
const PEOPLE_PAGES = 40;

/**
 * Every watchlist entry a query matches. A read returns one page (500 rows), and a list can be far longer: stopping at
 * the first page would show part of a list and, on a replace, leave the rest of the old one behind.
 */
async function everyWatchlistEntry(options: NonNullable<Parameters<typeof Ta_watchlistentrysService.getAll>[0]>, what: string): Promise<Ta_watchlistentrys[]> {
  const rows: Ta_watchlistentrys[] = [];
  const seen = new Set<string>();
  let skipToken: string | undefined;
  for (;;) {
    const result = await Ta_watchlistentrysService.getAll({ ...options, ...(skipToken ? { skipToken } : {}) });
    const fresh = unwrap(result, what).filter((r) => !seen.has(r.ta_watchlistentryid));
    // A page with nothing new means the continuation was not honoured: stop, not loop.
    if (fresh.length === 0) break;
    for (const r of fresh) seen.add(r.ta_watchlistentryid);
    rows.push(...fresh);
    skipToken = result.skipToken;
    if (!skipToken) break;
  }
  return rows;
}
// Log kinds Access and Watchlist (ADR 0012), added after the generated model; their values follow Error's.
const ACCESS_KIND = 710000005;
const WATCHLIST_KIND = 710000006;
const LOG_KIND: Record<number, string> = { ...Ta_activitylogsta_kind, [ACCESS_KIND]: 'Access', [WATCHLIST_KIND]: 'Watchlist' };

/** Dataverse through the generated services. Reads only; every move goes through ta_Transition. */
export function createDataverseData(): TaOsData {
  return {
    async currentUserId() {
      const ctx = await getContext();
      if (ctx.user.systemUserId) return ctx.user.systemUserId;
      const who = unwrap(await WhoAmIService.WhoAmI(), 'WhoAmI');
      return typeof who.UserId === 'string' ? who.UserId : null;
    },

    async userName(userId) {
      return (await userNames([userId]))[userId] ?? null;
    },

    async listRequisitions() {
      const rows = unwrap(
        await Ta_requisitionsService.getAll({
          select: ['ta_requisitionid', 'ta_requisitioncode', 'ta_name', 'ta_status'],
          filter: 'statecode eq 0',
          orderBy: ['ta_requisitioncode desc'],
        }),
        'requisitions',
      );
      return rows.map((r) => ({
        id: r.ta_requisitionid,
        code: r.ta_requisitioncode ?? '',
        name: r.ta_name ?? '',
        status: r.ta_status !== undefined ? Ta_requisitionsta_status[r.ta_status] : null,
      }));
    },

    async loadBoard(requisitionId): Promise<BoardData> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [candidates, versions, items, criteria] = await Promise.all([
        loadApplications(filter),
        Ta_evidenceversionsService.getAll({ select: ['ta_evidenceversionid', 'ta_name', 'ta_triagereason'], filter }),
        Ta_evidenceitemsService.getAll({
          select: ['ta_evidenceitemid', '_ta_evidenceversion_value', '_ta_criterion_value', 'ta_verdict', 'ta_quote', 'ta_quoteverified', 'ta_rationale'],
          filter,
        }),
        Ta_criterionsService.getAll({ select: ['ta_criterionid', 'ta_name', 'ta_criteriontype', 'ta_ordinal', 'ta_evidencerule'], filter }),
      ]);

      return {
        applications: candidates.map(({ row, code }) => ({
          id: row.ta_applicationid,
          candidateId: row._ta_candidate_value ?? null,
          code,
          queue: queueOf(row),
          currentEvidenceVersionId: row._ta_currentevidenceversion_value ?? null,
          rowVersion: row.versionnumber !== undefined ? String(row.versionnumber) : null,
        })),
        evidenceVersions: unwrap(versions, 'evidence versions').map((v) => ({
          id: v.ta_evidenceversionid,
          name: v.ta_name ?? '',
          triageReason: v.ta_triagereason ?? null,
        })),
        items: unwrap(items, 'evidence items').map((i) => ({
          id: i.ta_evidenceitemid,
          evidenceVersionId: i._ta_evidenceversion_value ?? '',
          criterionId: i._ta_criterion_value ?? null,
          verdict: i.ta_verdict !== undefined ? (Ta_evidenceitemsta_verdict[i.ta_verdict] as Verdict) : null,
          quote: i.ta_quote ?? null,
          quoteVerified: i.ta_quoteverified === true,
          rationale: i.ta_rationale ?? null,
        })),
        criteria: unwrap(criteria, 'criteria').map((k) => ({
          id: k.ta_criterionid,
          text: k.ta_name ?? '',
          mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
          ordinal: k.ta_ordinal ?? Number.MAX_SAFE_INTEGER,
          evidenceRule: k.ta_evidencerule ?? null,
        })),
      };
    },

    async readQueue(applicationId) {
      const c = unwrap(await Ta_applicationsService.get(applicationId, { select: ['ta_queue', 'versionnumber'] }), 'application');
      return {
        queue: queueOf(c),
        rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null,
      };
    },

    async loadHome(requisitionId): Promise<HomeData> {
      const id = guid(requisitionId);
      const filter = `_ta_requisition_value eq ${id} and statecode eq 0`;
      const latest = { filter, orderBy: ['ta_version desc'], top: 1 };
      const [req, jd, criteria, brief, kit, candidates, log, cards, kitVersions, team] = await Promise.all([
        Ta_requisitionsService.get(id, {
          select: [
            'ta_requisitionid', 'ta_requisitioncode', 'ta_name', 'ta_status', 'ta_level', 'ta_location', 'ta_postingtitle', 'ta_atsrequisitionid',
            '_ta_hiringmanager_value', '_ta_recruiter_value', '_owninguser_value', 'ta_openedat', 'ta_requestedaction', 'ta_lastrun',
            'versionnumber',
          ],
        }),
        Ta_jdversionsService.getAll({ ...latest, select: ['ta_jdversionid', 'ta_version', 'ta_kind', 'ta_versionstatus', 'ta_approvedat', '_ta_approvedby_value', 'createdon'] }),
        Ta_criteriaversionsService.getAll({ ...latest, select: ['ta_criteriaversionid', 'ta_version', 'ta_versionstatus', 'ta_lockedat', '_ta_lockedby_value', 'createdon'] }),
        Ta_marketbriefsService.getAll({ ...latest, select: ['ta_marketbriefid', 'ta_version', 'ta_versionstatus', 'ta_acknowledgedat', '_ta_acknowledgedby_value', 'createdon'] }),
        Ta_interviewkitsService.getAll({ ...latest, select: ['ta_interviewkitid', 'ta_version', 'ta_versionstatus', 'ta_publishedat', '_ta_publishedby_value', 'createdon'] }),
        loadApplications(filter),
        Ta_activitylogsService.getAll({
          select: [
            'ta_activitylogid', 'ta_kind', 'ta_action', 'ta_fromvalue', 'ta_tovalue', '_ta_actor_value', 'ta_source', 'ta_comment',
            'ta_artifact', 'ta_artifactversion', '_ta_application_value', 'ta_occurredat', 'createdon',
          ],
          filter,
          orderBy: ['createdon desc'],
          top: LOG_LIMIT,
        }),
        Ta_scorecardsService.getAll({
          select: ['ta_scorecardid', '_ta_application_value', '_ta_interviewer_value', '_ta_interviewkit_value', 'ta_scorecardstatus', 'ta_dueat'],
          filter,
        }),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', 'ta_version'], filter }),
        loadTeam(filter),
      ]);
      const interviews = await loadInterviews(filter);
      const kitVersion = new Map(unwrap(kitVersions, 'interview kits').map((k) => [k.ta_interviewkitid, k.ta_version ?? null]));
      const summaries = unwrap(cards, 'scorecards').map((c) => scorecardSummary(c, kitVersion));

      const r = unwrap(req, 'requisition');
      const version = (table: string, row: { id: string; version?: number; status?: number; at?: string; by?: string; created?: string } | undefined): ArtifactVersion | null =>
        row
          ? {
              id: row.id,
              table,
              version: row.version ?? 0,
              status: row.status !== undefined ? (VERSION_STATUS as Record<number, string>)[row.status] ?? null : null,
              decidedAt: row.at ?? null,
              decidedById: row.by ?? null,
              createdAt: row.created ?? null,
            }
          : null;
      const j = unwrap(jd, 'JD versions')[0];
      const c = unwrap(criteria, 'criteria versions')[0];
      const b = unwrap(brief, 'market briefs')[0];
      const k = unwrap(kit, 'interview kits')[0];

      const home: HomeData = {
        requisition: {
          id: r.ta_requisitionid,
          code: r.ta_requisitioncode ?? '',
          name: r.ta_name ?? '',
          status: r.ta_status !== undefined ? (Ta_requisitionsta_status[r.ta_status] as RequisitionStatus) : null,
          level: r.ta_level ?? null,
          location: r.ta_location ?? null,
          postingTitle: r.ta_postingtitle ?? null,
          atsId: r.ta_atsrequisitionid ?? null,
          hiringManagerId: r._ta_hiringmanager_value ?? null,
          recruiterId: r._ta_recruiter_value ?? null,
          ownerId: r._owninguser_value ?? null,
          openedAt: r.ta_openedat ?? null,
          requestedAction: r.ta_requestedaction !== undefined ? Ta_requisitionsta_requestedaction[r.ta_requestedaction] : null,
          lastRun: r.ta_lastrun ?? null,
          rowVersion: r.versionnumber !== undefined ? String(r.versionnumber) : null,
        },
        jd: (() => {
          const v = version('ta_jdversion', j && { id: j.ta_jdversionid, version: j.ta_version, status: j.ta_versionstatus, at: j.ta_approvedat, by: j._ta_approvedby_value, created: j.createdon });
          return v && { ...v, kind: jdKind(j?.ta_kind) };
        })(),
        criteria: version('ta_criteriaversion', c && { id: c.ta_criteriaversionid, version: c.ta_version, status: c.ta_versionstatus, at: c.ta_lockedat, by: c._ta_lockedby_value, created: c.createdon }),
        brief: version('ta_marketbrief', b && { id: b.ta_marketbriefid, version: b.ta_version, status: b.ta_versionstatus, at: b.ta_acknowledgedat, by: b._ta_acknowledgedby_value, created: b.createdon }),
        kit: version('ta_interviewkit', k && { id: k.ta_interviewkitid, version: k.ta_version, status: k.ta_versionstatus, at: k.ta_publishedat, by: k._ta_publishedby_value, created: k.createdon }),
        applications: candidates.map(({ row, code }) => ({
          id: row.ta_applicationid,
          candidateId: row._ta_candidate_value ?? null,
          code,
          queue: queueOf(row),
          since: row.createdon ?? null,
          recruiterId: row._ta_recruiter_value ?? null,
        })),
        log: unwrap(log, 'activity log').map((l) => ({
          id: l.ta_activitylogid,
          kind: l.ta_kind !== undefined ? (LOG_KIND[l.ta_kind] as LogKind) : null,
          action: l.ta_action ?? null,
          from: l.ta_fromvalue ?? null,
          to: l.ta_tovalue ?? null,
          actorId: l._ta_actor_value ?? null,
          source: l.ta_source !== undefined ? Ta_activitylogsta_source[l.ta_source] : null,
          comment: l.ta_comment ?? null,
          artifact: l.ta_artifact ?? null,
          artifactVersion: l.ta_artifactversion ?? null,
          applicationId: l._ta_application_value ?? null,
          occurredAt: l.ta_occurredat ?? l.createdon ?? null,
        })),
        scorecards: {
          submitted: summaries.filter((s) => s.submitted).length,
          pending: summaries.filter((s) => !s.submitted).length,
        },
        cards: summaries,
        interviews,
        users: {},
        team: team.map((t) => t.member),
      };
      // When each application entered its queue: the newest Transition row in the loaded log, else when it was created.
      for (const cand of home.applications) {
        const moved = home.log.find((l) => l.applicationId === cand.id && l.kind === 'Transition');
        if (moved?.occurredAt) cand.since = moved.occurredAt;
      }
      home.users = await userNames([
        home.requisition.hiringManagerId,
        home.requisition.recruiterId,
        home.requisition.ownerId,
        ...[home.jd, home.criteria, home.brief, home.kit].map((a) => a?.decidedById ?? null),
        ...home.log.map((l) => l.actorId),
        ...home.cards.map((c) => c.interviewerId),
        ...team.map((t) => t.member.userId),
      ]);
      return home;
    },

    async loadAllRequisitions(): Promise<HomeData[]> {
      const active = 'statecode eq 0';
      const kindOf = (name: string) => Number(Object.entries(Ta_activitylogsta_kind).find(([, k]) => k === name)?.[0]);
      const outcomeKind = kindOf('Outcome');
      const versionCols = ['_ta_requisition_value', 'ta_version', 'ta_versionstatus', 'createdon'];
      const [reqs, jds, criteria, briefs, kits, candidates, outcomes, scorecards, transitions, team] = await Promise.all([
        Ta_requisitionsService.getAll({
          select: [
            'ta_requisitionid', 'ta_requisitioncode', 'ta_name', 'ta_status', 'ta_level', 'ta_location', '_ta_hiringmanager_value',
            '_ta_recruiter_value', '_owninguser_value', 'ta_openedat', 'createdon', 'ta_requestedaction', 'ta_lastrun',
          ],
          filter: active,
        }),
        Ta_jdversionsService.getAll({ select: ['ta_jdversionid', 'ta_kind', ...versionCols], filter: active }),
        Ta_criteriaversionsService.getAll({ select: ['ta_criteriaversionid', ...versionCols], filter: active }),
        Ta_marketbriefsService.getAll({ select: ['ta_marketbriefid', ...versionCols], filter: active }),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', ...versionCols], filter: active }),
        loadApplications(active),
        Ta_activitylogsService.getAll({
          select: ['ta_activitylogid', '_ta_requisition_value', '_ta_application_value', 'ta_action', 'ta_comment', '_ta_actor_value', 'ta_occurredat', 'createdon'],
          filter: `${active} and ta_kind eq ${outcomeKind} and _ta_application_value ne null`,
        }),
        Ta_scorecardsService.getAll({
          select: [
            'ta_scorecardid', '_ta_requisition_value', '_ta_application_value', '_ta_interviewer_value', '_ta_interviewkit_value', 'ta_scorecardstatus',
            'ta_dueat', 'createdon',
          ],
          filter: active,
        }),
        Ta_activitylogsService.getAll({
          select: ['_ta_requisition_value', '_ta_application_value', 'ta_occurredat', 'createdon'],
          filter: `${active} and ta_kind eq ${kindOf('Transition')}`,
        }),
        loadTeam(active),
      ]);
      const allInterviews = await loadInterviews(active);
      /** The newest version per requisition, as an ArtifactVersion. */
      const latest = <T extends { _ta_requisition_value?: string; ta_version?: number; ta_versionstatus?: number; createdon?: string }>(
        rows: T[],
        table: string,
        idOf: (row: T) => string,
      ) => {
        const out = new Map<string, ArtifactVersion>();
        for (const row of rows) {
          const req = row._ta_requisition_value;
          if (!req) continue;
          const seen = out.get(req);
          if (seen && seen.version >= (row.ta_version ?? 0)) continue;
          out.set(req, {
            id: idOf(row),
            table,
            version: row.ta_version ?? 0,
            status: row.ta_versionstatus !== undefined ? ((VERSION_STATUS as Record<number, string>)[row.ta_versionstatus] ?? null) : null,
            decidedAt: null,
            decidedById: null,
            createdAt: row.createdon ?? null,
          });
        }
        return out;
      };
      const jdRows = unwrap(jds, 'job descriptions');
      const jd = latest(jdRows, 'ta_jdversion', (r) => r.ta_jdversionid);
      for (const v of jd.values()) v.kind = jdKind(jdRows.find((r) => r.ta_jdversionid === v.id)?.ta_kind);
      const cv = latest(unwrap(criteria, 'criteria versions'), 'ta_criteriaversion', (r) => r.ta_criteriaversionid);
      const mb = latest(unwrap(briefs, 'market briefs'), 'ta_marketbrief', (r) => r.ta_marketbriefid);
      const kt = latest(unwrap(kits, 'interview kits'), 'ta_interviewkit', (r) => r.ta_interviewkitid);

      const allApplications = candidates;
      const allOutcomes = unwrap(outcomes, 'outcomes');
      const rows = unwrap(reqs, 'requisitions');
      const allScorecards = unwrap(scorecards, 'scorecards');
      const kitVersion = new Map(unwrap(kits, 'interview kits').map((k) => [k.ta_interviewkitid, k.ta_version ?? null]));
      /** The latest Transition time per requisition (no candidate) and per candidate. */
      const since = new Map<string, string>();
      for (const t of unwrap(transitions, 'transitions')) {
        const key = t._ta_application_value ?? (t._ta_requisition_value ? `req:${t._ta_requisition_value}` : null);
        const at = t.ta_occurredat ?? t.createdon;
        if (key && at && (!since.has(key) || since.get(key)! < at)) since.set(key, at);
      }
      const users = await userNames([
        ...rows.flatMap((r) => [r._ta_hiringmanager_value ?? null, r._ta_recruiter_value ?? null, r._owninguser_value ?? null]),
        ...allScorecards.map((c) => c._ta_interviewer_value ?? null),
        ...team.map((t) => t.member.userId),
      ]);
      return rows.map((r) => ({
        requisition: {
          id: r.ta_requisitionid,
          code: r.ta_requisitioncode ?? '',
          name: r.ta_name ?? '',
          status: r.ta_status !== undefined ? (Ta_requisitionsta_status[r.ta_status] as RequisitionStatus) : null,
          level: r.ta_level ?? null,
          location: r.ta_location ?? null,
          hiringManagerId: r._ta_hiringmanager_value ?? null,
          recruiterId: r._ta_recruiter_value ?? null,
          ownerId: r._owninguser_value ?? null,
          openedAt: r.ta_openedat ?? r.createdon ?? null,
          // For where the chain is (domain/progress.ts): what is running, and what the last run said.
          requestedAction: r.ta_requestedaction !== undefined ? Ta_requisitionsta_requestedaction[r.ta_requestedaction] : null,
          lastRun: r.ta_lastrun ?? null,
          rowVersion: null,
          stageSince: since.get(`req:${r.ta_requisitionid}`) ?? null,
        },
        jd: jd.get(r.ta_requisitionid) ?? null,
        criteria: cv.get(r.ta_requisitionid) ?? null,
        brief: mb.get(r.ta_requisitionid) ?? null,
        kit: kt.get(r.ta_requisitionid) ?? null,
        applications: allApplications
          .filter(({ row }) => row._ta_requisition_value === r.ta_requisitionid)
          .map(({ row, code }) => ({
            id: row.ta_applicationid,
            candidateId: row._ta_candidate_value ?? null,
            code,
            queue: queueOf(row),
            since: since.get(row.ta_applicationid) ?? row.createdon ?? null,
          })),
        log: allOutcomes
          .filter((o) => o._ta_requisition_value === r.ta_requisitionid)
          .map((o) => ({
            id: o.ta_activitylogid,
            kind: 'Outcome' as const,
            action: o.ta_action ?? null,
            from: null,
            to: null,
            actorId: o._ta_actor_value ?? null,
            source: null,
            comment: o.ta_comment ?? null,
            artifact: null,
            artifactVersion: null,
            applicationId: o._ta_application_value ?? null,
            occurredAt: o.ta_occurredat ?? o.createdon ?? null,
          })),
        scorecards: {
          submitted: allScorecards.filter((c) => c._ta_requisition_value === r.ta_requisitionid && c.ta_scorecardstatus === 'Submitted').length,
          pending: allScorecards.filter((c) => c._ta_requisition_value === r.ta_requisitionid && c.ta_scorecardstatus !== 'Submitted').length,
          oldestPendingAt:
            allScorecards
              .filter((c) => c._ta_requisition_value === r.ta_requisitionid && c.ta_scorecardstatus !== 'Submitted' && c.createdon)
              .map((c) => c.createdon!)
              .sort()[0] ?? null,
        },
        cards: allScorecards.filter((c) => c._ta_requisition_value === r.ta_requisitionid).map((c) => scorecardSummary(c, kitVersion)),
        interviews: allInterviews.filter((v) => v.requisitionId === r.ta_requisitionid),
        users,
        team: team.filter((t) => t.requisitionId === r.ta_requisitionid).map((t) => t.member),
      }));
    },

    async readRun(requisitionId): Promise<RunState> {
      const r = unwrap(
        await Ta_requisitionsService.get(guid(requisitionId), { select: ['ta_requestedaction', 'ta_lastrun', 'versionnumber'] }),
        'requisition',
      );
      return {
        requestedAction: r.ta_requestedaction !== undefined ? Ta_requisitionsta_requestedaction[r.ta_requestedaction] : null,
        lastRun: r.ta_lastrun ?? null,
        rowVersion: r.versionnumber !== undefined ? String(r.versionnumber) : null,
      };
    },

    async requestAction(requisitionId, action: AiAction) {
      const value = Number(
        Object.entries(Ta_requisitionsta_requestedaction).find(([, label]) => label === action)?.[0],
      ) as keyof typeof Ta_requisitionsta_requestedaction;
      unwrap(await Ta_requisitionsService.update(guid(requisitionId), { ta_requestedaction: value }), 'Requested action');
    },

    async clearAction(requisitionId) {
      unwrap(
        await Ta_requisitionsService.update(guid(requisitionId), { ta_requestedaction: null } as unknown as Partial<Ta_requisitions>),
        'Requested action',
      );
    },

    async listCriteriaVersions(requisitionId) {
      const rows = unwrap(
        await Ta_criteriaversionsService.getAll({
          select: [
            'ta_criteriaversionid', 'ta_version', 'ta_versionstatus', '_ta_jdversion_value', '_ta_lockedby_value', 'ta_lockedat',
            'ta_promptversion', 'ta_model', 'versionnumber',
          ],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
          orderBy: ['ta_version desc'],
        }),
        'criteria versions',
      );
      return rows.map((v) => ({
        id: v.ta_criteriaversionid,
        version: v.ta_version ?? 0,
        status: v.ta_versionstatus !== undefined ? VERSION_STATUS[v.ta_versionstatus] : null,
        jdVersionId: v._ta_jdversion_value ?? null,
        lockedById: v._ta_lockedby_value ?? null,
        lockedAt: v.ta_lockedat ?? null,
        promptVersion: v.ta_promptversion ?? null,
        model: v.ta_model ?? null,
        rowVersion: v.versionnumber !== undefined ? String(v.versionnumber) : null,
      }));
    },

    async loadCriteria(criteriaVersionId) {
      const rows = unwrap(
        await Ta_criterionsService.getAll({
          select: [
            'ta_criterionid', 'ta_ordinal', 'ta_name', 'ta_criteriontype', 'ta_definition', 'ta_evidencerule', 'ta_sourcequote', 'ta_flag',
            'ta_flagreason', 'ta_includedinlock', 'versionnumber',
          ],
          filter: `_ta_criteriaversion_value eq ${guid(criteriaVersionId)} and statecode eq 0`,
          orderBy: ['ta_ordinal asc'],
        }),
        'criteria',
      );
      return rows.map((k) => ({
        id: k.ta_criterionid,
        ordinal: k.ta_ordinal ?? 0,
        text: k.ta_name ?? '',
        mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
        definition: k.ta_definition ?? null,
        evidenceRule: k.ta_evidencerule ?? null,
        sourceQuote: k.ta_sourcequote ?? null,
        flag: (k.ta_flag !== undefined ? Ta_criterionsta_flag[k.ta_flag] : 'None') as CriterionFlag,
        flagReason: k.ta_flagreason ?? null,
        includedInLock: k.ta_includedinlock !== false,
        rowVersion: k.versionnumber !== undefined ? String(k.versionnumber) : null,
      }));
    },

    async loadJdText(jdVersionId) {
      const jd = unwrap(await Ta_jdversionsService.get(guid(jdVersionId), { select: ['ta_text'] }), 'job description');
      return jd.ta_text ?? null;
    },

    async readCriterionVersion(criterionId) {
      const k = unwrap(await Ta_criterionsService.get(guid(criterionId), { select: ['versionnumber'] }), 'criterion');
      return k.versionnumber !== undefined ? String(k.versionnumber) : null;
    },

    // A person's addition to a draft before the lock: no source sentence, never flagged, in the lock unless left out.
    async addCriterion(requisitionId, criteriaVersionId, ordinal, edit) {
      const type = Number(
        Object.entries(Ta_criterionsta_criteriontype).find(([, label]) => label === (edit.mustHave ? 'Must have' : 'Nice to have'))?.[0],
      ) as keyof typeof Ta_criterionsta_criteriontype;
      const none = Number(Object.entries(Ta_criterionsta_flag).find(([, label]) => label === 'None')?.[0]) as keyof typeof Ta_criterionsta_flag;
      unwrap(
        await Ta_criterionsService.create({
          statecode: 0,
          ta_name: edit.text,
          ta_criteriontype: type,
          ta_definition: edit.definition,
          ta_evidencerule: edit.evidenceRule,
          ta_ordinal: ordinal,
          ta_flag: none,
          ta_includedinlock: true,
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
          'ta_criteriaversion@odata.bind': `/ta_criteriaversions(${guid(criteriaVersionId)})`,
        } as Parameters<typeof Ta_criterionsService.create>[0]),
        'the new criterion',
      );
    },

    async updateCriterion(criterionId, edit) {
      const type = Number(
        Object.entries(Ta_criterionsta_criteriontype).find(([, label]) => label === (edit.mustHave ? 'Must have' : 'Nice to have'))?.[0],
      ) as keyof typeof Ta_criterionsta_criteriontype;
      unwrap(
        await Ta_criterionsService.update(guid(criterionId), {
          ta_name: edit.text,
          ta_criteriontype: type,
          ta_definition: edit.definition,
          ta_evidencerule: edit.evidenceRule,
        }),
        'criterion',
      );
    },

    async loadRatings(requisitionId): Promise<RatingsData> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const outcomeKind = Number(Object.entries(Ta_activitylogsta_kind).find(([, k]) => k === 'Outcome')?.[0]);
      const [candidates, kits, cards, items, criteria, outcomes] = await Promise.all([
        loadApplications(filter),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', 'ta_version', 'ta_versionstatus', '_ta_criteriaversion_value'], filter }),
        Ta_scorecardsService.getAll({
          select: [
            'ta_scorecardid', '_ta_application_value', '_ta_interviewkit_value', '_ta_interviewer_value', 'ta_scorecardstatus', 'ta_dueat',
            'ta_submittedat', 'ta_overallnotes',
          ],
          filter,
        }),
        Ta_scorecarditemsService.getAll({ select: ['_ta_scorecard_value', '_ta_criterion_value', 'ta_rating', 'ta_evidenceheard'], filter }),
        Ta_criterionsService.getAll({
          select: ['ta_criterionid', '_ta_criteriaversion_value', 'ta_name', 'ta_criteriontype', 'ta_ordinal', 'ta_includedinlock'],
          filter,
        }),
        Ta_activitylogsService.getAll({
          select: ['_ta_application_value', 'ta_artifactid', 'ta_action', 'ta_comment', '_ta_actor_value', 'ta_occurredat', 'createdon'],
          filter: `${filter} and ta_kind eq ${outcomeKind}`,
          orderBy: ['createdon asc'],
        }),
      ]);
      const scorecards = unwrap(cards, 'scorecards');
      const submitted = new Set(scorecards.filter((s) => s.ta_scorecardstatus === 'Submitted').map((s) => s.ta_scorecardid));
      const data: RatingsData = {
        applications: candidates.map(({ row, code }) => ({ id: row.ta_applicationid, code, queue: queueOf(row) })),
        kits: unwrap(kits, 'interview kits').map((k) => ({
          id: k.ta_interviewkitid,
          version: k.ta_version ?? 0,
          status: k.ta_versionstatus !== undefined ? VERSION_STATUS[k.ta_versionstatus] : null,
          criteriaVersionId: k._ta_criteriaversion_value ?? null,
        })),
        scorecards: scorecards.map((s) => ({
          id: s.ta_scorecardid,
          applicationId: s._ta_application_value ?? null,
          kitId: s._ta_interviewkit_value ?? null,
          interviewerId: s._ta_interviewer_value ?? null,
          submitted: submitted.has(s.ta_scorecardid),
          dueAt: s.ta_dueat ?? null,
          submittedAt: s.ta_submittedat ?? null,
          overallNotes: s.ta_overallnotes ?? null,
        })),
        // Items of scorecards still pending are never read into the app.
        items: unwrap(items, 'scorecard items')
          .filter((i) => i._ta_scorecard_value && submitted.has(i._ta_scorecard_value))
          .map((i) => ({
            scorecardId: i._ta_scorecard_value ?? '',
            criterionId: i._ta_criterion_value ?? null,
            rating: i.ta_rating !== undefined ? (Ta_scorecarditemsta_rating[i.ta_rating] as Rating) : null,
            evidenceHeard: i.ta_evidenceheard ?? null,
          })),
        criteria: unwrap(criteria, 'criteria').map((k) => ({
          id: k.ta_criterionid,
          criteriaVersionId: k._ta_criteriaversion_value ?? '',
          text: k.ta_name ?? '',
          mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
          ordinal: k.ta_ordinal ?? Number.MAX_SAFE_INTEGER,
          includedInLock: k.ta_includedinlock !== false,
        })),
        outcomes: unwrap(outcomes, 'outcomes')
          .filter((o) => o._ta_application_value)
          .map((o) => ({
            applicationId: o._ta_application_value ?? '',
            kitId: o.ta_artifactid ?? null,
            decision: o.ta_action ?? '',
            reason: o.ta_comment ?? null,
            actorId: o._ta_actor_value ?? null,
            at: o.ta_occurredat ?? o.createdon ?? null,
          })),
        users: {},
      };
      data.users = await userNames([...data.scorecards.map((s) => s.interviewerId), ...data.outcomes.map((o) => o.actorId)]);
      return data;
    },

    async listKits(requisitionId): Promise<KitVersionRow[]> {
      const rows = unwrap(
        await Ta_interviewkitsService.getAll({
          select: [
            'ta_interviewkitid', 'ta_version', 'ta_versionstatus', '_ta_criteriaversion_value', '_ta_publishedby_value', 'ta_publishedat',
            'ta_promptversion', 'ta_model', 'versionnumber',
          ],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
          orderBy: ['ta_version desc'],
        }),
        'interview kits',
      );
      const names = await userNames(rows.map((k) => k._ta_publishedby_value ?? null));
      return rows.map((k) => ({
        id: k.ta_interviewkitid,
        version: k.ta_version ?? 0,
        status: k.ta_versionstatus !== undefined ? VERSION_STATUS[k.ta_versionstatus] : null,
        criteriaVersionId: k._ta_criteriaversion_value ?? null,
        publishedBy: (k._ta_publishedby_value && names[k._ta_publishedby_value]) || null,
        publishedAt: k.ta_publishedat ?? null,
        promptVersion: k.ta_promptversion ?? null,
        model: k.ta_model ?? null,
        rowVersion: k.versionnumber !== undefined ? String(k.versionnumber) : null,
      }));
    },

    async loadKit(requisitionId, kit): Promise<KitContent> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [questions, criteria, candidates] = await Promise.all([
        Ta_kitquestionsService.getAll({
          select: [
            'ta_kitquestionid', 'ta_kind', 'ta_name', '_ta_criterion_value', '_ta_application_value', 'ta_gapreason', 'ta_ordinal',
            'ta_rubricbelowbar', 'ta_rubricpartlymeets', 'ta_rubricmeets', 'ta_rubricexceeds', '_ta_interviewlevel_value', 'versionnumber',
          ],
          filter: `_ta_interviewkit_value eq ${guid(kit.id)} and statecode eq 0`,
          orderBy: ['ta_ordinal asc'],
        }),
        Ta_criterionsService.getAll({ select: ['ta_criterionid', '_ta_criteriaversion_value', 'ta_name', 'ta_criteriontype', 'ta_ordinal'], filter }),
        loadApplications(filter),
      ]);
      return {
        questions: unwrap(questions, 'kit questions').map((q) => ({
          id: q.ta_kitquestionid,
          kind: q.ta_kind !== undefined && Ta_kitquestionsta_kind[q.ta_kind] === 'Probe' ? 'Probe' : 'Question',
          text: q.ta_name ?? '',
          criterionId: q._ta_criterion_value ?? null,
          applicationId: q._ta_application_value ?? null,
          gapReason: q.ta_gapreason ?? null,
          ordinal: q.ta_ordinal ?? 0,
          rubric: {
            belowBar: q.ta_rubricbelowbar ?? '',
            partlyMeets: q.ta_rubricpartlymeets ?? '',
            meets: q.ta_rubricmeets ?? '',
            exceeds: q.ta_rubricexceeds ?? '',
          },
          levelId: q._ta_interviewlevel_value ?? null,
          rowVersion: q.versionnumber !== undefined ? String(q.versionnumber) : null,
        })),
        criteria: unwrap(criteria, 'criteria')
          .filter((k) => k._ta_criteriaversion_value === kit.criteriaVersionId)
          .map((k) => ({
            id: k.ta_criterionid,
            text: k.ta_name ?? '',
            mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
            ordinal: k.ta_ordinal ?? Number.MAX_SAFE_INTEGER,
          })),
        applications: candidates.map(({ row, code }) => ({ id: row.ta_applicationid, code })),
      };
    },

    async readKitQuestionVersion(questionId) {
      const q = unwrap(await Ta_kitquestionsService.get(guid(questionId), { select: ['versionnumber'] }), 'kit question');
      return q.versionnumber !== undefined ? String(q.versionnumber) : null;
    },

    async updateKitQuestion(questionId, edit) {
      unwrap(
        await Ta_kitquestionsService.update(guid(questionId), {
          ta_name: edit.text,
          ta_rubricbelowbar: edit.rubric.belowBar,
          ta_rubricpartlymeets: edit.rubric.partlyMeets,
          ta_rubricmeets: edit.rubric.meets,
          ta_rubricexceeds: edit.rubric.exceeds,
          ...levelBind(edit.levelId),
        } as Parameters<typeof Ta_kitquestionsService.update>[1]),
        'kit question',
      );
    },

    // A person's additions and deletions before the kit is published (the page refuses them after).
    async createKitQuestion(requisitionId, kitId, criterionId, ordinal, edit) {
      const question = Number(Object.entries(Ta_kitquestionsta_kind).find(([, k]) => k === 'Question')?.[0]) as keyof typeof Ta_kitquestionsta_kind;
      unwrap(
        await Ta_kitquestionsService.create({
          statecode: 0,
          ta_name: edit.text,
          ta_kind: question,
          ta_ordinal: ordinal,
          ta_rubricbelowbar: edit.rubric.belowBar,
          ta_rubricpartlymeets: edit.rubric.partlyMeets,
          ta_rubricmeets: edit.rubric.meets,
          ta_rubricexceeds: edit.rubric.exceeds,
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
          'ta_interviewkit@odata.bind': `/ta_interviewkits(${guid(kitId)})`,
          'ta_criterion@odata.bind': `/ta_criterions(${guid(criterionId)})`,
          ...levelBind(edit.levelId),
        } as Parameters<typeof Ta_kitquestionsService.create>[0]),
        'the new question',
      );
    },

    async deleteKitQuestion(questionId) {
      unwrap(await Ta_kitquestionsService.delete(guid(questionId)), 'the question');
    },

    // Interview levels and interviews (ADR 0011). Levels, interviewers and dates are not status, so the app writes them;
    // the interview status only through ta_Transition.
    async listLevels(requisitionId) {
      const rows = unwrap(
        await Ta_interviewlevelsService.getAll({
          select: ['ta_interviewlevelid', 'ta_name', 'ta_ordinal', 'ta_lengthminutes', 'ta_focus', 'ta_roundtype'],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
          orderBy: ['ta_ordinal asc'],
        }),
        'interview levels',
      );
      return rows.map((l) => ({
        id: l.ta_interviewlevelid,
        name: l.ta_name ?? '',
        ordinal: l.ta_ordinal ?? 0,
        lengthMinutes: l.ta_lengthminutes ?? null,
        focus: l.ta_focus ?? null,
        roundType: l.ta_roundtype !== undefined && Ta_interviewlevelsta_roundtype[l.ta_roundtype] === 'Recruiter screen' ? 'Recruiter screen' : 'Interview',
      }));
    },

    async addLevel(requisitionId, input) {
      const existing = await this.listLevels(requisitionId);
      if (existing.some((l) => l.name.toLowerCase() === input.name.trim().toLowerCase())) throw new Error(`There is already a level called ${input.name.trim()}.`);
      unwrap(
        await Ta_interviewlevelsService.create({
          statecode: 0,
          ta_name: input.name.trim(),
          ta_ordinal: Math.max(0, ...existing.map((l) => l.ordinal)) + 1,
          ta_lengthminutes: input.lengthMinutes ?? undefined,
          ta_focus: input.focus ?? undefined,
          ta_roundtype: choiceValue(Ta_interviewlevelsta_roundtype, input.roundType ?? 'Interview'),
          ta_correlationid: crypto.randomUUID(),
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
        }),
        'the interview level',
      );
    },

    async updateLevel(levelId, input) {
      unwrap(
        await Ta_interviewlevelsService.update(guid(levelId), {
          ta_name: input.name.trim(),
          ta_lengthminutes: input.lengthMinutes ?? undefined,
          ta_focus: input.focus ?? '',
          ...(input.roundType ? { ta_roundtype: choiceValue(Ta_interviewlevelsta_roundtype, input.roundType) } : {}),
        }),
        'the interview level',
      );
    },

    async reorderLevels(levelIds) {
      for (const [i, id] of levelIds.entries()) unwrap(await Ta_interviewlevelsService.update(guid(id), { ta_ordinal: i + 1 }), 'the interview level');
    },

    async deleteLevel(levelId) {
      const used = unwrap(await Ta_interviewsService.getAll({ select: ['ta_interviewid'], filter: `_ta_interviewlevel_value eq ${guid(levelId)}`, top: 1 }), 'interviews');
      if (used.length) throw new Error('This level has interviews. Cancel them first; a level with interviews stays.');
      unwrap(await Ta_interviewlevelsService.delete(guid(levelId)), 'the interview level');
    },

    async listInterviews(requisitionId) {
      return unwrap(
        await Ta_interviewsService.getAll({ select: INTERVIEW_COLUMNS, filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`, orderBy: ['ta_scheduledat asc'] }),
        'interviews',
      ).map(interviewRow);
    },

    async listMyInterviews(userId) {
      const rows = unwrap(
        await Ta_interviewsService.getAll({ select: INTERVIEW_COLUMNS, filter: `_ta_interviewer_value eq ${guid(userId)} and statecode eq 0`, orderBy: ['ta_scheduledat asc'] }),
        'your interviews',
      ).map(interviewRow);
      const reqIds = [...new Set(rows.map((r) => guid(r.requisitionId)))];
      if (reqIds.length === 0) return [];
      const byReq = `statecode eq 0 and (${reqIds.map((id) => `_ta_requisition_value eq ${id}`).join(' or ')})`;
      const [reqs, candidates, levels] = await Promise.all([
        Ta_requisitionsService.getAll({ select: ['ta_requisitionid', 'ta_requisitioncode', 'ta_name'], filter: reqIds.map((id) => `ta_requisitionid eq ${id}`).join(' or ') }),
        loadApplications(byReq),
        Ta_interviewlevelsService.getAll({ select: ['ta_interviewlevelid', 'ta_name'], filter: byReq }),
      ]);
      const reqRows = new Map(unwrap(reqs, 'requisitions').map((r) => [r.ta_requisitionid, r]));
      const codes = new Map(candidates.map(({ row, code }) => [row.ta_applicationid, code]));
      const names = new Map(unwrap(levels, 'interview levels').map((l) => [l.ta_interviewlevelid, l.ta_name ?? '']));
      return rows
        .filter((r) => reqRows.has(r.requisitionId))
        .map((r) => ({
          ...r,
          requisitionCode: reqRows.get(r.requisitionId)!.ta_requisitioncode ?? '',
          roleTitle: reqRows.get(r.requisitionId)!.ta_name ?? '',
          candidateCode: codes.get(r.applicationId) ?? 'Candidate',
          level: names.get(r.levelId) ?? '',
        }));
    },

    async scheduleInterview(input) {
      const [app, level] = await Promise.all([
        Ta_applicationsService.get(guid(input.applicationId), { select: ['ta_name'] }),
        Ta_interviewlevelsService.get(guid(input.levelId), { select: ['ta_name'] }),
      ]);
      const correlationId = crypto.randomUUID();
      const created = unwrap(
        await Ta_interviewsService.create({
          statecode: 0,
          ta_name: `${unwrap(app, 'the application').ta_name ?? 'Candidate'} ${unwrap(level, 'the level').ta_name ?? 'interview'}`.slice(0, 200),
          ta_scheduledat: input.scheduledAt,
          ta_correlationid: correlationId,
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(input.requisitionId)})`,
          'ta_application@odata.bind': `/ta_applications(${guid(input.applicationId)})`,
          'ta_interviewlevel@odata.bind': `/ta_interviewlevels(${guid(input.levelId)})`,
          'ta_interviewer@odata.bind': `/systemusers(${guid(input.interviewerId)})`,
          ...(input.kitId ? { 'ta_interviewkit@odata.bind': `/ta_interviewkits(${guid(input.kitId)})` } : {}),
        } as Parameters<typeof Ta_interviewsService.create>[0]),
        'the interview',
      );
      try {
        unwrap(
          await Ta_TransitionService.ta_Transition('Interview', created.ta_interviewid, 'Schedule', undefined, input.actorId ? guid(input.actorId) : undefined, 'App', undefined, correlationId),
          'ta_Transition',
        );
      } catch (e) {
        // Refused (not in the Interview queue, or the requisition is not interviewing): no interview is left behind.
        await Ta_interviewsService.delete(created.ta_interviewid);
        throw e;
      }
    },

    async rescheduleInterview(interviewId, change) {
      unwrap(
        await Ta_interviewsService.update(guid(interviewId), {
          ta_scheduledat: change.scheduledAt,
          'ta_interviewer@odata.bind': `/systemusers(${guid(change.interviewerId)})`,
        }),
        'the interview',
      );
    },

    async cancelInterview(interviewId, actorId, reason) {
      unwrap(
        await Ta_TransitionService.ta_Transition('Interview', guid(interviewId), 'Cancel', undefined, actorId ? guid(actorId) : undefined, 'App', reason, crypto.randomUUID()),
        'ta_Transition',
      );
    },

    async submitFeedback(interviewId, fb, actorId) {
      const recommendation = choiceValue(Ta_interviewsta_recommendation, fb.recommendation);
      unwrap(await Ta_interviewsService.update(guid(interviewId), { ta_recommendation: recommendation, ta_feedback: fb.feedback.trim() }), 'your feedback');
      unwrap(
        await Ta_TransitionService.ta_Transition('Interview', guid(interviewId), 'SubmitFeedback', undefined, actorId ? guid(actorId) : undefined, 'App', undefined, crypto.randomUUID()),
        'ta_Transition',
      );
    },

    async listMyScorecards(requisitionId, userId): Promise<ScorecardDetail[]> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [cards, candidates, kits] = await Promise.all([
        Ta_scorecardsService.getAll({
          select: [
            'ta_scorecardid', '_ta_application_value', '_ta_interviewkit_value', '_ta_interviewer_value', 'ta_scorecardstatus', 'ta_dueat',
            'ta_submittedat', 'ta_overallnotes', 'versionnumber',
          ],
          filter: `${filter} and _ta_interviewer_value eq ${guid(userId)}`,
        }),
        loadApplications(filter),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', 'ta_version', '_ta_criteriaversion_value'], filter }),
      ]);
      const codes = new Map(candidates.map(({ row, code }) => [row.ta_applicationid, code]));
      const kitRows = new Map(unwrap(kits, 'interview kits').map((k) => [k.ta_interviewkitid, k]));
      return unwrap(cards, 'scorecards')
        .filter((c) => c._ta_application_value && c._ta_interviewkit_value)
        .map((c) => {
          const kit = kitRows.get(c._ta_interviewkit_value!);
          return {
            id: c.ta_scorecardid,
            applicationId: c._ta_application_value!,
            candidateCode: codes.get(c._ta_application_value!) ?? 'Candidate',
            kitId: c._ta_interviewkit_value!,
            kitVersion: kit?.ta_version ?? 0,
            criteriaVersionId: kit?._ta_criteriaversion_value ?? null,
            interviewerId: c._ta_interviewer_value ?? null,
            submitted: c.ta_scorecardstatus === 'Submitted',
            dueAt: c.ta_dueat ?? null,
            submittedAt: c.ta_submittedat ?? null,
            overallNotes: c.ta_overallnotes ?? null,
            rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null,
          };
        })
        .sort((a, b) => Number(a.submitted) - Number(b.submitted) || a.candidateCode.localeCompare(b.candidateCode));
    },

    async listAllMyScorecards(userId): Promise<MyInterview[]> {
      const cards = unwrap(
        await Ta_scorecardsService.getAll({
          select: [
            'ta_scorecardid', '_ta_requisition_value', '_ta_application_value', '_ta_interviewkit_value', '_ta_interviewer_value', 'ta_scorecardstatus',
            'ta_dueat', 'ta_submittedat', 'ta_overallnotes', 'versionnumber',
          ],
          filter: `statecode eq 0 and _ta_interviewer_value eq ${guid(userId)}`,
        }),
        'scorecards',
      ).filter((c) => c._ta_requisition_value && c._ta_application_value && c._ta_interviewkit_value);
      const reqIds = [...new Set(cards.map((c) => guid(c._ta_requisition_value!)))];
      if (reqIds.length === 0) return [];
      const byReq = `statecode eq 0 and (${reqIds.map((id) => `_ta_requisition_value eq ${id}`).join(' or ')})`;
      const [reqs, candidates, kits] = await Promise.all([
        Ta_requisitionsService.getAll({
          select: ['ta_requisitionid', 'ta_requisitioncode', 'ta_name'],
          filter: reqIds.map((id) => `ta_requisitionid eq ${id}`).join(' or '),
        }),
        loadApplications(byReq),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', 'ta_version', '_ta_criteriaversion_value'], filter: byReq }),
      ]);
      const reqRows = new Map(unwrap(reqs, 'requisitions').map((r) => [r.ta_requisitionid, r]));
      const codes = new Map(candidates.map(({ row, code }) => [row.ta_applicationid, code]));
      const kitRows = new Map(unwrap(kits, 'interview kits').map((k) => [k.ta_interviewkitid, k]));
      return cards
        .filter((c) => reqRows.has(c._ta_requisition_value!))
        .map((c) => {
          const kit = kitRows.get(c._ta_interviewkit_value!);
          const req = reqRows.get(c._ta_requisition_value!)!;
          return {
            id: c.ta_scorecardid,
            requisitionId: req.ta_requisitionid,
            requisitionCode: req.ta_requisitioncode ?? '',
            requisitionName: req.ta_name ?? '',
            applicationId: c._ta_application_value!,
            candidateCode: codes.get(c._ta_application_value!) ?? 'Candidate',
            kitId: c._ta_interviewkit_value!,
            kitVersion: kit?.ta_version ?? 0,
            criteriaVersionId: kit?._ta_criteriaversion_value ?? null,
            interviewerId: c._ta_interviewer_value ?? null,
            submitted: c.ta_scorecardstatus === 'Submitted',
            dueAt: c.ta_dueat ?? null,
            submittedAt: c.ta_submittedat ?? null,
            overallNotes: c.ta_overallnotes ?? null,
            rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null,
          };
        })
        .sort((a, b) => Number(a.submitted) - Number(b.submitted) || (a.dueAt ?? '9').localeCompare(b.dueAt ?? '9') || a.candidateCode.localeCompare(b.candidateCode));
    },

    async loadScorecard(requisitionId, card): Promise<ScorecardContent> {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [items, criteria, questions] = await Promise.all([
        Ta_scorecarditemsService.getAll({
          select: ['ta_scorecarditemid', '_ta_criterion_value', 'ta_rating', 'ta_evidenceheard'],
          filter: `_ta_scorecard_value eq ${guid(card.id)} and statecode eq 0`,
        }),
        Ta_criterionsService.getAll({
          select: ['ta_criterionid', '_ta_criteriaversion_value', 'ta_name', 'ta_criteriontype', 'ta_ordinal', 'ta_includedinlock'],
          filter,
        }),
        Ta_kitquestionsService.getAll({
          select: [
            'ta_kitquestionid', 'ta_kind', 'ta_name', '_ta_criterion_value', '_ta_application_value', 'ta_gapreason', 'ta_ordinal',
            'ta_rubricbelowbar', 'ta_rubricpartlymeets', 'ta_rubricmeets', 'ta_rubricexceeds',
          ],
          filter: `_ta_interviewkit_value eq ${guid(card.kitId)} and statecode eq 0`,
        }),
      ]);
      return {
        entries: unwrap(items, 'ratings')
          .filter((i) => i._ta_criterion_value)
          .map((i) => ({
            criterionId: i._ta_criterion_value!,
            itemId: i.ta_scorecarditemid,
            rating: i.ta_rating !== undefined ? (Ta_scorecarditemsta_rating[i.ta_rating] as Rating) : null,
            evidenceHeard: i.ta_evidenceheard ?? '',
          })),
        criteria: unwrap(criteria, 'criteria')
          .filter((k) => k._ta_criteriaversion_value === card.criteriaVersionId && k.ta_includedinlock !== false)
          .map((k) => ({
            id: k.ta_criterionid,
            text: k.ta_name ?? '',
            mustHave: k.ta_criteriontype !== undefined && Ta_criterionsta_criteriontype[k.ta_criteriontype] === 'Must have',
            ordinal: k.ta_ordinal ?? Number.MAX_SAFE_INTEGER,
          })),
        questions: unwrap(questions, 'kit questions').map((q) => ({
          id: q.ta_kitquestionid,
          kind: q.ta_kind !== undefined && Ta_kitquestionsta_kind[q.ta_kind] === 'Probe' ? 'Probe' : 'Question',
          text: q.ta_name ?? '',
          criterionId: q._ta_criterion_value ?? null,
          applicationId: q._ta_application_value ?? null,
          gapReason: q.ta_gapreason ?? null,
          ordinal: q.ta_ordinal ?? 0,
          rubric: {
            belowBar: q.ta_rubricbelowbar ?? '',
            partlyMeets: q.ta_rubricpartlymeets ?? '',
            meets: q.ta_rubricmeets ?? '',
            exceeds: q.ta_rubricexceeds ?? '',
          },
          levelId: null,
          rowVersion: null,
        })),
      };
    },

    async readScorecardState(scorecardId) {
      const c = unwrap(await Ta_scorecardsService.get(guid(scorecardId), { select: ['ta_scorecardstatus', 'versionnumber'] }), 'scorecard');
      return { rowVersion: c.versionnumber !== undefined ? String(c.versionnumber) : null, submitted: c.ta_scorecardstatus === 'Submitted' };
    },

    async saveScorecard(requisitionId, card, entries, criteria, overallNotes, submit) {
      const names = new Map(criteria.map((c) => [c.id, c.text]));
      for (const e of entries) {
        const rating = e.rating ? ratingValue(e.rating) : null;
        if (e.itemId) {
          unwrap(
            await Ta_scorecarditemsService.update(guid(e.itemId), {
              ta_rating: rating as keyof typeof Ta_scorecarditemsta_rating,
              ta_evidenceheard: e.evidenceHeard,
            }),
            'rating',
          );
        } else {
          unwrap(
            await Ta_scorecarditemsService.create({
              statecode: 0,
              ta_name: (names.get(e.criterionId) ?? 'Criterion').slice(0, 400),
              'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
              'ta_scorecard@odata.bind': `/ta_scorecards(${guid(card.id)})`,
              'ta_criterion@odata.bind': `/ta_criterions(${guid(e.criterionId)})`,
              ...(rating !== null ? { ta_rating: rating } : {}),
              ta_evidenceheard: e.evidenceHeard,
            }),
            'rating',
          );
        }
      }
      unwrap(
        await Ta_scorecardsService.update(guid(card.id), {
          ta_overallnotes: overallNotes,
          ...(submit ? { ta_scorecardstatus: 'Submitted', ta_submittedat: new Date().toISOString() } : {}),
        }),
        'scorecard',
      );
    },

    async listPeople() {
      // An environment can hold thousands of users and a read returns one page, so every page is read: a person on a
      // later page would otherwise be missing from the pickers.
      const rows: { systemuserid: string; fullname?: string }[] = [];
      const seen = new Set<string>();
      let skipToken: string | undefined;
      for (let page = 0; page < PEOPLE_PAGES; page++) {
        const result = await SystemusersService.getAll({
          select: ['systemuserid', 'fullname'],
          filter: 'isdisabled eq false and accessmode eq 0 and applicationid eq null',
          orderBy: ['fullname asc'],
          ...(skipToken ? { skipToken } : {}),
        });
        const fresh = unwrap(result, 'people').filter((u) => !seen.has(u.systemuserid));
        // A page with nothing new means the continuation was not honoured: stop, not loop.
        if (fresh.length === 0) break;
        for (const u of fresh) seen.add(u.systemuserid);
        rows.push(...fresh);
        skipToken = result.skipToken;
        if (!skipToken) break;
      }
      return rows.filter((u) => u.fullname && !u.fullname.startsWith('#')).map((u) => ({ id: u.systemuserid, name: u.fullname ?? '' }));
    },

    async createScorecard(card) {
      unwrap(
        await Ta_scorecardsService.create({
          statecode: 0,
          ta_name: `${card.candidateCode} scorecard, ${card.interviewerName}`.slice(0, 200),
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(card.requisitionId)})`,
          'ta_application@odata.bind': `/ta_applications(${guid(card.applicationId)})`,
          'ta_interviewkit@odata.bind': `/ta_interviewkits(${guid(card.kitId)})`,
          'ta_interviewer@odata.bind': `/systemusers(${guid(card.interviewerId)})`,
          ta_scorecardstatus: 'Pending',
          ...(card.dueAt ? { ta_dueat: card.dueAt } : {}),
          ta_correlationid: crypto.randomUUID(),
        }),
        'scorecard',
      );
    },

    async removeScorecard(scorecardId) {
      const id = guid(scorecardId);
      const [card, items] = await Promise.all([
        Ta_scorecardsService.get(id, { select: ['ta_scorecardstatus'] }),
        Ta_scorecarditemsService.getAll({ select: ['ta_scorecarditemid'], filter: `_ta_scorecard_value eq ${id}`, top: 1 }),
      ]);
      if (unwrap(card, 'scorecard').ta_scorecardstatus === 'Submitted') throw new Error('A submitted scorecard cannot be removed.');
      if (unwrap(items, 'ratings').length > 0) throw new Error('This interviewer has already saved ratings; the scorecard cannot be removed.');
      unwrap(await Ta_scorecardsService.delete(id), 'scorecard');
    },

    async listJds(requisitionId): Promise<JdVersionRow[]> {
      const rows = unwrap(
        await Ta_jdversionsService.getAll({
          select: [
            'ta_jdversionid', 'ta_version', 'ta_kind', 'ta_versionstatus', 'ta_text', '_ta_basedonjdversion_value', 'ta_changesummary',
            '_ta_approvedby_value', 'ta_approvedat', 'ta_promptversion', 'ta_model', 'versionnumber', 'ta_sourcefile_name',
          ],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
          orderBy: ['ta_version desc'],
        }),
        'job descriptions',
      );
      const names = await userNames(rows.map((j) => j._ta_approvedby_value ?? null));
      const out: JdVersionRow[] = rows.map((j) => ({
        id: j.ta_jdversionid,
        version: j.ta_version ?? 0,
        kind: j.ta_kind === 'Optimized' ? 'Optimized' : 'Original',
        status: j.ta_versionstatus !== undefined ? VERSION_STATUS[j.ta_versionstatus] : null,
        text: j.ta_text ?? '',
        basedOnId: j._ta_basedonjdversion_value ?? null,
        changeSummary: j.ta_changesummary ?? null,
        approvedBy: (j._ta_approvedby_value && names[j._ta_approvedby_value]) || null,
        approvedAt: j.ta_approvedat ?? null,
        promptVersion: j.ta_promptversion ?? null,
        model: j.ta_model ?? null,
        rowVersion: j.versionnumber !== undefined ? String(j.versionnumber) : null,
        fileName: j.ta_sourcefile_name ?? null,
      }));
      // A version not yet numbered (just added, or its file still being read) is the newest: first, not last.
      return [...out.filter((j) => !j.version), ...out.filter((j) => j.version)];
    },

    async downloadJdFile(jdVersionId) {
      const jd = unwrap(await Ta_jdversionsService.get(guid(jdVersionId), { select: ['ta_sourcefile_name'] }), 'job description');
      if (!(jd as { ta_sourcefile_name?: string }).ta_sourcefile_name) return null;
      return unwrap(await Ta_jdversionsService.downloadFile(guid(jdVersionId), 'ta_sourcefile'), 'the job description file');
    },

    async readJdVersion(jdVersionId) {
      const j = unwrap(await Ta_jdversionsService.get(guid(jdVersionId), { select: ['versionnumber'] }), 'job description');
      return j.versionnumber !== undefined ? String(j.versionnumber) : null;
    },

    async updateJdText(jdVersionId, text) {
      unwrap(await Ta_jdversionsService.update(guid(jdVersionId), { ta_text: text }), 'job description');
    },

    async decideJd(req) {
      const out = unwrap(
        await TA_AppJDdecisionService.Run({
          jdVersionId: guid(req.jdVersionId),
          decision: req.decision,
          comment: req.comment ?? '',
          actorId: guid(req.actorId),
          rowVersion: req.rowVersion ?? '',
        }),
        'the JD decision',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async listBriefs(requisitionId): Promise<BriefVersionRow[]> {
      const rows = unwrap(
        await Ta_marketbriefsService.getAll({
          select: [
            'ta_marketbriefid', 'ta_version', 'ta_versionstatus', '_ta_criteriaversion_value', 'ta_querysummary', '_ta_acknowledgedby_value',
            'ta_acknowledgedat', 'ta_promptversion', 'ta_model', 'versionnumber', '_ta_marketfetch_value',
          ],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
          orderBy: ['ta_version desc'],
        }),
        'market briefs',
      );
      const names = await userNames(rows.map((b) => b._ta_acknowledgedby_value ?? null));
      return rows.map((b) => ({
        id: b.ta_marketbriefid,
        version: b.ta_version ?? 0,
        status: b.ta_versionstatus !== undefined ? VERSION_STATUS[b.ta_versionstatus] : null,
        criteriaVersionId: b._ta_criteriaversion_value ?? null,
        querySummary: b.ta_querysummary ?? null,
        acknowledgedBy: (b._ta_acknowledgedby_value && names[b._ta_acknowledgedby_value]) || null,
        acknowledgedAt: b.ta_acknowledgedat ?? null,
        promptVersion: b.ta_promptversion ?? null,
        model: b.ta_model ?? null,
        rowVersion: b.versionnumber !== undefined ? String(b.versionnumber) : null,
        fetchId: b._ta_marketfetch_value ?? null,
      }));
    },

    async loadBrief(brief): Promise<BriefContent> {
      const findings = unwrap(
        await Ta_marketfindingsService.getAll({
          select: ['ta_marketfindingid', 'ta_name', 'ta_category', 'ta_confidence', 'ta_citation', '_ta_sourcedatapoint_value'],
          filter: `_ta_marketbrief_value eq ${guid(brief.id)} and statecode eq 0`,
        }),
        'market findings',
      );
      const ids = [...new Set(findings.map((f) => f._ta_sourcedatapoint_value).filter((id): id is string => !!id))].map(guid);
      const pointColumns = [
        'ta_marketdatapointid', 'ta_name', 'ta_metric', 'ta_value', 'ta_currency', 'ta_unit', 'ta_skill', 'ta_location', 'ta_sourcename', 'ta_sourceurl',
        'ta_quote', 'ta_asof',
      ];
      // A brief from web research shows every verified figure of its fetch (ADR 0008); an old one, only those it cites.
      const pointFilter = brief.fetchId
        ? `_ta_marketfetch_value eq ${guid(brief.fetchId)} and statecode eq 0`
        : ids.map((id) => `ta_marketdatapointid eq ${id}`).join(' or ');
      const [points, fetchRow] = await Promise.all([
        pointFilter
          ? Ta_marketdatapointsService.getAll({ select: pointColumns, filter: pointFilter, orderBy: ['ta_name asc'] }).then((r) => unwrap(r, 'market data points'))
          : Promise.resolve([]),
        brief.fetchId
          ? Ta_marketfetchesService.get(guid(brief.fetchId), {
              select: ['ta_marketfetchid', 'ta_fetchedat', 'ta_source', 'ta_kept', 'ta_dropped', 'ta_droppedreasons'],
            }).then((r) => unwrap(r, 'the market fetch'))
          : Promise.resolve(null),
      ]);
      return {
        findings: findings.map((f) => ({
          id: f.ta_marketfindingid,
          text: f.ta_name ?? '',
          category: f.ta_category !== undefined ? (Ta_marketfindingsta_category[f.ta_category] as FindingCategory) : null,
          confidence: f.ta_confidence !== undefined ? Ta_marketfindingsta_confidence[f.ta_confidence] : null,
          citation: f.ta_citation ?? null,
          dataPointId: f._ta_sourcedatapoint_value ?? null,
        })),
        dataPoints: points.map((d) => ({
          id: d.ta_marketdatapointid,
          name: d.ta_name ?? '',
          metric: d.ta_metric !== undefined ? Ta_marketdatapointsta_metric[d.ta_metric] : null,
          value: d.ta_value ?? null,
          currency: d.ta_currency ?? null,
          unit: d.ta_unit ?? null,
          skill: d.ta_skill ?? null,
          location: d.ta_location ?? null,
          sourceName: d.ta_sourcename ?? null,
          sourceUrl: d.ta_sourceurl ?? null,
          quote: d.ta_quote ?? null,
          asOf: d.ta_asof ?? null,
        })),
        fetch: fetchRow
          ? {
              id: fetchRow.ta_marketfetchid,
              fetchedAt: fetchRow.ta_fetchedat ?? null,
              source: fetchRow.ta_source ?? null,
              kept: fetchRow.ta_kept ?? null,
              dropped: fetchRow.ta_dropped ?? null,
              droppedReasons: fetchRow.ta_droppedreasons ?? null,
            }
          : null,
      };
    },

    // The in-app assistant (ADR 0018): the flow runs the prompt and checks the answer's shape. A run that fails is the
    // chat's to handle (it answers by its fixed rules), so the failure comes back as a result, not an exception.
    async askAssistant(req) {
      const result = await TA_AppassistantanswerService.Run({ question: req.question, historyJson: req.historyJson, factsJson: req.factsJson });
      if (!result.success) return { result: 'failed', answer: '', promptVersion: null, message: graphMessage(result.error?.message) ?? 'the assistant flow could not be reached' };
      const out = result.data;
      return { result: out.result ?? 'failed', answer: out.answer ?? '', promptVersion: out.promptversion ?? null, message: out.message ?? '' };
    },

    async acknowledgeBrief(req) {
      const out = unwrap(
        await TA_AppbriefacknowledgeService.Run({
          marketBriefId: guid(req.marketBriefId),
          comment: req.comment ?? '',
          actorId: guid(req.actorId),
          rowVersion: req.rowVersion ?? '',
        }),
        'the acknowledgement',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async decideKit(req) {
      const out = unwrap(
        await TA_AppkitdecisionService.Run({
          interviewKitId: guid(req.interviewKitId),
          decision: req.decision,
          comment: req.comment ?? '',
          actorId: guid(req.actorId),
          rowVersion: req.rowVersion ?? '',
        }),
        'the kit decision',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async recordOutcome(req) {
      const out = unwrap(
        await TA_ApprecordoutcomeService.Run({
          applicationId: guid(req.applicationId),
          interviewKitId: req.interviewKitId ? guid(req.interviewKitId) : '',
          decision: req.decision,
          reason: req.reason ?? '',
          actorId: guid(req.actorId),
        }),
        'the outcome',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async reopenCriteria(req) {
      const out = unwrap(
        await TA_AppreopencriteriaService.Run({ criteriaVersionId: guid(req.criteriaVersionId), actorId: guid(req.actorId), rowVersion: req.rowVersion ?? '' }),
        'the reopened criteria',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async decideCriteria(req) {
      const out = unwrap(
        await TA_AppcriteriadecisionService.Run({
          criteriaVersionId: guid(req.criteriaVersionId),
          decision: req.decision,
          leaveOut: req.leaveOutIds.map(guid).join(','),
          comment: req.comment ?? '',
          actorId: guid(req.actorId),
          rowVersion: req.rowVersion ?? '',
        }),
        'the criteria decision',
      );
      return { result: out.result ?? 'refused', message: out.message ?? '' };
    },

    async requisitionTransition(requisitionId, action, actorId, comment) {
      const out = unwrap(
        await Ta_TransitionService.ta_Transition(
          'Requisition',
          guid(requisitionId),
          action,
          undefined,
          actorId ? guid(actorId) : undefined,
          'App',
          comment ?? undefined,
          crypto.randomUUID(),
        ),
        'ta_Transition',
      );
      return { from: String(out.From ?? ''), to: String(out.To ?? '') };
    },

    async transition(req) {
      const out = unwrap(
        await Ta_TransitionService.ta_Transition(
          'Application',
          req.applicationId,
          req.action,
          undefined,
          req.actorId ?? undefined,
          'App',
          req.comment ?? undefined,
          req.correlationId,
        ),
        'ta_Transition',
      );
      return { from: String(out.From ?? ''), to: String(out.To ?? '') };
    },

    async uploadResume(requisitionId, applicationId, file) {
      const app = unwrap(await Ta_applicationsService.get(guid(applicationId), { select: ['ta_name'] }), 'the application');
      await attachResume(requisitionId, applicationId, app.ta_name ?? 'Application', file);
    },

    async setApplicationRecruiter(applicationId, recruiterId) {
      unwrap(
        await Ta_applicationsService.update(guid(applicationId), {
          'ta_recruiter@odata.bind': recruiterId ? `/systemusers(${guid(recruiterId)})` : null,
        } as unknown as Partial<Ta_applications>),
        'the recruiter',
      );
    },

    async removeApplication(applicationId) {
      const id = guid(applicationId);
      const app = unwrap(await Ta_applicationsService.get(id, { select: ['ta_queue', 'ta_name'] }), 'the application');
      const outcomeKind = Number(Object.entries(Ta_activitylogsta_kind).find(([, k]) => k === 'Outcome')?.[0]);
      const [cards, outcomes] = await Promise.all([
        Ta_scorecardsService.getAll({ select: ['ta_scorecardid'], filter: `_ta_application_value eq ${id} and statecode eq 0`, top: 1 }),
        Ta_activitylogsService.getAll({ select: ['ta_activitylogid'], filter: `_ta_application_value eq ${id} and ta_kind eq ${outcomeKind}`, top: 1 }),
      ]);
      const blocker = removeBlocker({ queue: queueOf(app), cards: unwrap(cards, 'scorecards'), outcome: unwrap(outcomes, 'outcomes')[0] ?? null });
      if (blocker) throw new Error(blocker);
      // Resume and evidence point at the application without cascading; they go first, then the application.
      const versions = unwrap(await Ta_evidenceversionsService.getAll({ select: ['ta_evidenceversionid'], filter: `_ta_application_value eq ${id}` }), 'evidence versions');
      for (const v of versions) {
        const items = unwrap(await Ta_evidenceitemsService.getAll({ select: ['ta_evidenceitemid'], filter: `_ta_evidenceversion_value eq ${guid(v.ta_evidenceversionid)}` }), 'evidence items');
        for (const i of items) unwrap(await Ta_evidenceitemsService.delete(i.ta_evidenceitemid), 'an evidence item');
        unwrap(await Ta_evidenceversionsService.delete(v.ta_evidenceversionid), 'an evidence version');
      }
      const resumes = unwrap(await Ta_resumesService.getAll({ select: ['ta_resumeid'], filter: `_ta_application_value eq ${id}` }), 'resumes');
      for (const r of resumes) unwrap(await Ta_resumesService.delete(r.ta_resumeid), 'a resume');
      unwrap(await Ta_applicationsService.delete(id), 'the application');
    },

    async createRequisition(input, jd, actorId) {
      const atsId = input.atsId?.trim();
      if (atsId) {
        // One requisition per ATS number, so the same one is not opened twice.
        const taken = unwrap(await Ta_requisitionsService.getAll({ select: ['ta_requisitioncode'], filter: `ta_atsrequisitionid eq '${atsId.replace(/'/g, "''")}' and statecode eq 0`, top: 1 }), 'requisitions');
        if (taken.length > 0) throw new Error(`ATS requisition ${atsId} is already in GTAOS as ${taken[0]!.ta_requisitioncode ?? 'another requisition'}.`);
      }
      const id = unwrap(
        await Ta_requisitionsService.create({
          statecode: 0,
          ...(atsId ? { ta_atsrequisitionid: atsId } : {}),
          ta_name: input.name.trim(),
          ta_level: input.level.trim(),
          ta_location: input.location.trim(),
          ...(input.postingTitle?.trim() ? { ta_postingtitle: input.postingTitle.trim() } : {}),
          ta_openedat: new Date().toISOString(),
          ...people(input),
          ta_correlationid: crypto.randomUUID(),
        }),
        'the requisition',
      ).ta_requisitionid;
      // Its first status comes from the kernel like every other: Open (no status -> Draft), logged.
      unwrap(
        await Ta_TransitionService.ta_Transition('Requisition', id, 'Open', undefined, actorId ?? undefined, 'App', 'Opened in GTAOS', crypto.randomUUID()),
        'ta_Transition',
      );
      await createJd(id, jd);
      return id;
    },

    async updateRequisition(requisitionId, input) {
      unwrap(
        await Ta_requisitionsService.update(guid(requisitionId), {
          ta_name: input.name.trim(),
          ta_level: input.level.trim(),
          ta_location: input.location.trim(),
          // Emptied: Inbox matching falls back to the role title.
          ...(input.postingTitle !== undefined ? { ta_postingtitle: input.postingTitle.trim() || (null as unknown as string) } : {}),
          ...(input.atsId !== undefined ? { ta_atsrequisitionid: input.atsId.trim() || (null as unknown as string) } : {}),
          ...people(input),
        }),
        'the requisition',
      );
    },

    async deleteRequisition(requisitionId) {
      const r = unwrap(await Ta_requisitionsService.get(guid(requisitionId), { select: ['ta_status'] }), 'the requisition');
      const blocker = deleteBlocker(r.ta_status !== undefined ? Ta_requisitionsta_status[r.ta_status] : null);
      if (blocker) throw new Error(blocker);
      // Every case-file table has a parental Requisition lookup, so the whole case file goes with it (rule 6).
      unwrap(await Ta_requisitionsService.delete(guid(requisitionId)), 'the requisition');
    },

    async addJdVersion(requisitionId, jd) {
      await createJd(guid(requisitionId), jd);
    },

    // Adding a candidate is not a queue or status decision, so the app writes the rows itself (ADR 0005), as it writes
    // scorecards. The resume upload starts TA - Auto parse resume, which reads the file and has ta_Redact redact it.
    async addCandidate(requisitionId, file) {
      const reqCode = await requisitionCode(requisitionId);
      const candidateId = unwrap(
        await Ta_candidatesService.create({ statecode: 0, ta_name: 'New candidate', ta_correlationid: crypto.randomUUID() }),
        'the new candidate',
      ).ta_candidateid;
      const code = unwrap(await Ta_candidatesService.get(candidateId, { select: ['ta_candidatecode'] }), 'the candidate code').ta_candidatecode ?? 'Candidate';
      unwrap(await Ta_candidatesService.update(candidateId, { ta_name: code }), 'the candidate name');
      let applicationId: string;
      try {
        applicationId = await createApplication(requisitionId, reqCode, candidateId, code);
      } catch (e) {
        await Ta_candidatesService.delete(candidateId); // no application, so no candidate either
        throw e;
      }
      await attachResume(requisitionId, applicationId, `${code} on ${reqCode}`, file);
      return code;
    },

    async addExistingCandidate(requisitionId, candidateId) {
      const reqCode = await requisitionCode(requisitionId);
      const code = unwrap(await Ta_candidatesService.get(guid(candidateId), { select: ['ta_candidatecode', 'ta_name'] }), 'the candidate');
      const label = code.ta_candidatecode ?? code.ta_name ?? 'The candidate';
      // Their newest original resume, on any requisition: copied, then read and redacted again here.
      const theirs = unwrap(
        await Ta_applicationsService.getAll({ select: ['ta_applicationid', '_ta_requisition_value'], filter: `_ta_candidate_value eq ${guid(candidateId)} and statecode eq 0` }),
        'their applications',
      );
      if (theirs.some((a) => a._ta_requisition_value === requisitionId)) throw new Error(`${label} has already applied to ${reqCode}.`);
      const resumes = theirs.length
        ? unwrap(
            await Ta_resumesService.getAll({
              select: ['ta_resumeid', 'ta_originalfile_name', 'createdon'],
              filter: `statecode eq 0 and ta_originalfile ne null and (${theirs.map((a) => `_ta_application_value eq ${guid(a.ta_applicationid)}`).join(' or ')})`,
              orderBy: ['createdon desc'],
              top: 1,
            }),
            'their resume',
          )
        : [];
      const newest = resumes[0] as (Ta_resumes & { ta_originalfile_name?: string }) | undefined;
      if (!newest) throw new Error(`${label} has no resume file to copy. Add their resume to an application in the back office first.`);
      const bytes = unwrap(await Ta_resumesService.downloadFile(newest.ta_resumeid, 'ta_originalfile'), 'their resume file');
      const name = newest.ta_originalfile_name || `${label} resume.pdf`;
      const applicationId = await createApplication(requisitionId, reqCode, guid(candidateId), label);
      await attachResume(requisitionId, applicationId, `${label} on ${reqCode}`, new File([bytes as BlobPart], name));
      return label;
    },

    async loadResume(applicationId) {
      const rows = unwrap(
        await Ta_resumesService.getAll({
          select: ['ta_resumeid', 'ta_originalfile_name', 'ta_redactedtext', 'ta_parsestatus', 'createdon'],
          filter: `_ta_application_value eq ${guid(applicationId)} and statecode eq 0`,
          orderBy: ['createdon desc'],
          top: 1,
        }),
        'the resume',
      );
      const r = rows[0] as (Ta_resumes & { ta_originalfile_name?: string }) | undefined;
      if (!r) return null;
      return {
        id: r.ta_resumeid,
        fileName: r.ta_originalfile_name || null,
        redactedText: r.ta_redactedtext ?? null,
        parseStatus: r.ta_parsestatus !== undefined ? Ta_resumesta_parsestatus[r.ta_parsestatus] : null,
        createdAt: r.createdon ?? null,
      };
    },

    async downloadResumeFile(resumeId) {
      return unwrap(await Ta_resumesService.downloadFile(guid(resumeId), 'ta_originalfile'), 'the resume file');
    },

    async logResumeView(requisitionId, applicationId, actorId) {
      unwrap(
        await Ta_activitylogsService.create({
          statecode: 0,
          ta_name: 'Viewed original resume',
          ta_kind: ACCESS_KIND as Ta_activitylogsta_kind,
          ta_action: 'ViewOriginalResume',
          ta_source: 710000000,
          ta_occurredat: new Date().toISOString(),
          ta_correlationid: crypto.randomUUID(),
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
          'ta_application@odata.bind': `/ta_applications(${guid(applicationId)})`,
          ...(actorId ? { 'ta_actor@odata.bind': `/systemusers(${guid(actorId)})` } : {}),
        }),
        'the access log row',
      );
    },

    // Inbox intake (ADR 0007). Sources and the Dismissed or Matched status are not status or queue decisions, so the
    // app writes them directly; Matched starts TA - Inbox import, which adds the candidate.
    async myMailbox() {
      const id = await this.currentUserId();
      if (!id) return null;
      const u = unwrap(await SystemusersService.get(guid(id), { select: ['internalemailaddress'] }), 'your user record');
      return u.internalemailaddress ?? null;
    },

    async listMailFolders(mailbox) {
      const base = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(mailbox.trim())}/mailFolders`;
      const get = async (url: string): Promise<GraphFolder[]> => {
        const res = await Office365OutlookService.HttpRequest(`${url}${url.includes('?') ? '&' : '?'}$top=100&$select=id,displayName,childFolderCount`, 'GET');
        if (!res.success) throw new Error(res.error?.message ?? 'Outlook refused the request');
        return ((res.data as { value?: GraphFolder[] } | undefined)?.value ?? []).map((f) => ({ id: f.id, displayName: f.displayName, childFolderCount: f.childFolderCount }));
      };
      // Child folders four levels down, which covers any folder a person files applications in.
      const withChildren = async (folders: GraphFolder[], depth: number): Promise<GraphFolder[]> =>
        Promise.all(
          folders.map(async (f) =>
            depth > 0 && (f.childFolderCount ?? 0) > 0 ? { ...f, children: await withChildren(await get(`${base}/${encodeURIComponent(f.id)}/childFolders`), depth - 1) } : f,
          ),
        );
      return folderPaths(await withChildren(await get(base), 4));
    },

    async listInboxSources() {
      const rows = unwrap(
        await Ta_inboxsourcesService.getAll({
          select: ['ta_inboxsourceid', '_ta_recruiter_value', 'ta_mailbox', 'ta_folderid', 'ta_folder', 'ta_rules', 'ta_active', 'ta_checkedupto', 'ta_lastrun'],
          filter: 'statecode eq 0',
          orderBy: ['createdon asc'],
        }),
        'watched folders',
      );
      return rows.map(
        (r): InboxSource => ({
          id: r.ta_inboxsourceid,
          recruiterId: r._ta_recruiter_value ?? null,
          mailbox: r.ta_mailbox ?? '',
          folderId: r.ta_folderid ?? '',
          folder: r.ta_folder ?? r.ta_folderid ?? '',
          rules: parseRules(r.ta_rules),
          active: r.ta_active === true,
          checkedUpTo: r.ta_checkedupto ?? null,
          lastRun: r.ta_lastrun ?? null,
        }),
      );
    },

    async addInboxSource(input, recruiterId) {
      const week = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      unwrap(
        await Ta_inboxsourcesService.create({
          statecode: 0,
          ta_name: `${input.folder} in ${input.mailbox}`.slice(0, 200),
          ta_mailbox: input.mailbox.trim(),
          ta_folderid: input.folderId,
          ta_folder: input.folder.slice(0, 400),
          ta_rules: JSON.stringify(cleanRules(input.rules)),
          ta_active: true,
          // The first read takes the last 7 days of mail; after that, only what is newer.
          ta_checkedupto: week,
          ...(recruiterId ? { 'ta_recruiter@odata.bind': `/systemusers(${guid(recruiterId)})` } : {}),
          ta_correlationid: crypto.randomUUID(),
        } as Parameters<typeof Ta_inboxsourcesService.create>[0]),
        'the watched folder',
      );
    },

    async setInboxSourceRules(sourceId, rules) {
      unwrap(await Ta_inboxsourcesService.update(guid(sourceId), { ta_rules: JSON.stringify(cleanRules(rules)) }), 'the folder rules');
    },

    async setInboxSourceActive(sourceId, active) {
      unwrap(await Ta_inboxsourcesService.update(guid(sourceId), { ta_active: active }), 'the watched folder');
    },

    async removeInboxSource(sourceId) {
      unwrap(await Ta_inboxsourcesService.delete(guid(sourceId)), 'the watched folder');
    },

    // Workspace (ADR 0010). A person's own tasks are not decisions, so the app writes them directly.
    async listTasks(ownerId) {
      const rows = unwrap(
        await Ta_tasksService.getAll({
          select: TASK_COLUMNS,
          filter: `_ta_owneruser_value eq ${guid(ownerId)} and statecode eq 0`,
          orderBy: ['ta_dueat asc'],
        }),
        'your tasks',
      );
      return rows.map(taskRow);
    },

    async createTask(ownerId, input) {
      return unwrap(
        await Ta_tasksService.create({
          statecode: 0,
          ...taskFields(input),
          ...(input.requisitionId ? { 'ta_requisition@odata.bind': `/ta_requisitions(${guid(input.requisitionId)})` } : {}),
          ...(input.applicationId ? { 'ta_application@odata.bind': `/ta_applications(${guid(input.applicationId)})` } : {}),
          'ta_owneruser@odata.bind': `/systemusers(${guid(ownerId)})`,
          ta_taskstatus: taskStatusValue('Open'),
          ta_correlationid: crypto.randomUUID(),
        } as Parameters<typeof Ta_tasksService.create>[0]),
        'the task',
      ).ta_taskid;
    },

    async updateTask(id, input) {
      // A null bind clears the lookup, so a task can be moved off a requisition or candidate.
      const binds = {
        'ta_requisition@odata.bind': input.requisitionId ? `/ta_requisitions(${guid(input.requisitionId)})` : null,
        'ta_application@odata.bind': input.applicationId ? `/ta_applications(${guid(input.applicationId)})` : null,
      };
      unwrap(await Ta_tasksService.update(guid(id), { ...taskFields(input), ...binds } as unknown as Partial<Ta_tasks>), 'the task');
    },

    async setTaskStatus(id, status) {
      const completed = status === 'Done' ? new Date().toISOString() : null;
      unwrap(
        await Ta_tasksService.update(guid(id), { ta_taskstatus: taskStatusValue(status), ta_completedat: completed } as unknown as Partial<Ta_tasks>),
        'the task',
      );
    },

    async deleteTask(id) {
      unwrap(await Ta_tasksService.delete(guid(id)), 'the task');
    },

    // Watchlists (ADR 0012). The entries are reference data the app writes; the check and the decision are the kernel's.
    async readWatchlistFlag(candidateId) {
      const a = unwrap(
        await Ta_candidatesService.get(guid(candidateId), {
          select: ['ta_watchliststatus', 'ta_watchlisthits', 'ta_watchlistcheckedat', 'ta_watchlistdecision', 'ta_watchlistreason', '_ta_watchlistdecidedby_value', 'ta_watchlistdecidedat'],
        }),
        'the watchlist check',
      );
      const { entries, hits } = parseHits(a.ta_watchlisthits);
      return {
        status: a.ta_watchliststatus !== undefined ? (Ta_candidatesta_watchliststatus[a.ta_watchliststatus] as WatchlistFlag['status']) : null,
        hits,
        entries,
        checkedAt: a.ta_watchlistcheckedat ?? null,
        decision: a.ta_watchlistdecision !== undefined ? (Ta_candidatesta_watchlistdecision[a.ta_watchlistdecision] as WatchlistDecision) : null,
        reason: a.ta_watchlistreason ?? null,
        decidedBy: a._ta_watchlistdecidedby_value ?? null,
        decidedAt: a.ta_watchlistdecidedat ?? null,
      };
    },

    async decideWatchlist(candidateId, decision, reason, actorId) {
      unwrap(
        await Ta_CheckWatchlistService.ta_CheckWatchlist(
          undefined,
          decision,
          reason.trim() || undefined,
          actorId ? guid(actorId) : undefined,
          'App',
          crypto.randomUUID(),
          guid(candidateId),
        ),
        'ta_CheckWatchlist',
      );
    },

    // Open requisition matches (ADR 0013): written by the flow and the kernel; the app sets Fit requested at and Match status.
    async loadFit(candidateId) {
      const [c, rows] = await Promise.all([
        Ta_candidatesService.get(guid(candidateId), { select: ['ta_fitrequestedat', 'ta_lastrun'] }),
        Ta_requisitionmatchesService.getAll({ select: MATCH_COLUMNS, filter: `_ta_candidate_value eq ${guid(candidateId)} and statecode eq 0`, orderBy: ['createdon desc'] }),
      ]);
      const candidate = unwrap(c, 'the candidate') as Ta_candidates;
      return {
        requestedAt: candidate.ta_fitrequestedat ?? null,
        lastRun: candidate.ta_lastrun ?? null,
        matches: unwrap(rows, 'the open requisition matches').map((m) => ({
          id: m.ta_requisitionmatchid,
          requisitionId: m._ta_requisition_value ?? '',
          queue: m.ta_triagequeue !== undefined ? (Ta_requisitionmatchesta_triagequeue[m.ta_triagequeue] as Queue) : null,
          reason: m.ta_triagereason ?? null,
          status: m.ta_matchstatus !== undefined ? (Ta_requisitionmatchesta_matchstatus[m.ta_matchstatus] as MatchStatus) : 'Suggested',
          createdAt: m.createdon ?? null,
          evidence: parseFitEvidence(m.ta_evidence),
        })),
      };
    },

    async requestFit(candidateId) {
      unwrap(
        await Ta_candidatesService.update(guid(candidateId), { ta_fitrequestedat: new Date().toISOString() } as unknown as Partial<Ta_candidates>),
        'the open requisition check',
      );
    },

    async setMatchStatus(matchId, status) {
      unwrap(
        await Ta_requisitionmatchesService.update(guid(matchId), { ta_matchstatus: choiceValue(Ta_requisitionmatchesta_matchstatus, status) } as unknown as Partial<Ta_requisitionmatches>),
        'the match',
      );
    },

    // The recruiter screening form (ADR 0014). Questions and answers are not status, so the app writes them; the screen
    // is submitted through ta_Transition SubmitFeedback, which checks the form in the kernel.
    async listStandardQuestions() {
      return unwrap(
        await Ta_screeningquestionsService.getAll({
          select: ['ta_screeningquestionid', 'ta_name', 'ta_answertype', 'ta_answerchoices', 'ta_required', 'ta_ordinal'],
          filter: 'statecode eq 0',
          orderBy: ['ta_ordinal asc'],
        }),
        'screening questions',
      ).map((q) => ({ id: q.ta_screeningquestionid, ordinal: q.ta_ordinal ?? 0, ...questionFields(q, Ta_screeningquestionsta_answertype) }));
    },

    async reorderStandardQuestions(ids) {
      for (const [i, id] of ids.entries()) unwrap(await Ta_screeningquestionsService.update(guid(id), { ta_ordinal: i + 1 }), 'the screening question');
    },

    async saveStandardQuestion(id, input) {
      const fields = {
        ta_name: input.text.trim().slice(0, 400),
        ta_answertype: choiceValue(Ta_screeningquestionsta_answertype, input.answerType),
        ta_answerchoices: input.choices ?? '',
        ta_required: input.required,
      };
      if (id) {
        unwrap(await Ta_screeningquestionsService.update(guid(id), fields), 'the screening question');
        return;
      }
      const existing = await this.listStandardQuestions();
      unwrap(
        await Ta_screeningquestionsService.create({
          statecode: 0,
          ...fields,
          ta_ordinal: Math.max(0, ...existing.map((q) => q.ordinal)) + 1,
          ta_correlationid: crypto.randomUUID(),
        } as Parameters<typeof Ta_screeningquestionsService.create>[0]),
        'the screening question',
      );
    },

    async deleteStandardQuestion(id) {
      unwrap(await Ta_screeningquestionsService.delete(guid(id)), 'the screening question');
    },

    async listRoundQuestions(requisitionId) {
      const screening = choiceValue(Ta_kitquestionsta_kind, 'Screening');
      return unwrap(
        await Ta_kitquestionsService.getAll({
          select: ['ta_kitquestionid', 'ta_name', 'ta_answertype', 'ta_answerchoices', 'ta_required', 'ta_ordinal', '_ta_interviewlevel_value'],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and ta_kind eq ${screening} and statecode eq 0`,
          orderBy: ['ta_ordinal asc'],
        }),
        'screening questions',
      ).map((q) => ({ id: q.ta_kitquestionid, ordinal: q.ta_ordinal ?? 0, levelId: q._ta_interviewlevel_value ?? null, ...questionFields(q, Ta_kitquestionsta_answertype) }));
    },

    async addRoundQuestions(requisitionId, levelId, questions) {
      const existing = (await this.listRoundQuestions(requisitionId)).filter((q) => q.levelId === levelId);
      let ordinal = Math.max(0, ...existing.map((q) => q.ordinal));
      for (const q of questions) {
        unwrap(
          await Ta_kitquestionsService.create({
            statecode: 0,
            ta_name: q.text.trim().slice(0, 400),
            ta_kind: choiceValue(Ta_kitquestionsta_kind, 'Screening'),
            ta_ordinal: ++ordinal,
            ta_answertype: choiceValue(Ta_kitquestionsta_answertype, q.answerType),
            ta_answerchoices: q.choices ?? undefined,
            ta_required: q.required,
            'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
            'ta_interviewlevel@odata.bind': `/ta_interviewlevels(${guid(levelId)})`,
          } as Parameters<typeof Ta_kitquestionsService.create>[0]),
          'the screening question',
        );
      }
    },

    async updateRoundQuestion(id, input) {
      unwrap(
        await Ta_kitquestionsService.update(guid(id), {
          ta_name: input.text.trim().slice(0, 400),
          ta_answertype: choiceValue(Ta_kitquestionsta_answertype, input.answerType),
          ta_answerchoices: input.choices ?? '',
          ta_required: input.required,
        }),
        'the screening question',
      );
    },

    async deleteRoundQuestion(id) {
      const used = unwrap(await Ta_screeninganswersService.getAll({ select: ['ta_screeninganswerid'], filter: `_ta_kitquestion_value eq ${guid(id)}`, top: 1 }), 'answers');
      if (used.length) throw new Error('This question has answers on a screen, so it stays. Edit its words instead.');
      unwrap(await Ta_kitquestionsService.delete(guid(id)), 'the screening question');
    },

    async listScreeningAnswers(requisitionId) {
      return unwrap(
        await Ta_screeninganswersService.getAll({
          select: [
            'ta_screeninganswerid', '_ta_interview_value', '_ta_application_value', '_ta_kitquestion_value', 'ta_name', 'ta_answertype', 'ta_answer',
            '_ta_answeredby_value', 'ta_answeredat',
          ],
          filter: `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`,
        }),
        'screening answers',
      ).map((a) => ({
        id: a.ta_screeninganswerid,
        interviewId: a._ta_interview_value ?? null,
        applicationId: a._ta_application_value ?? '',
        questionId: a._ta_kitquestion_value ?? '',
        question: a.ta_name ?? '',
        answerType: answerTypeOf(Ta_screeninganswersta_answertype, a.ta_answertype),
        answer: a.ta_answer ?? '',
        answeredBy: a._ta_answeredby_value ?? null,
        answeredAt: a.ta_answeredat ?? null,
      }));
    },

    async saveScreeningAnswers(interview, answers, actorId) {
      const current = unwrap(await Ta_interviewsService.get(guid(interview.id), { select: ['ta_interviewstatus'] }), 'the interview');
      if (current.ta_interviewstatus !== undefined && Ta_interviewsta_interviewstatus[current.ta_interviewstatus] !== 'Scheduled') {
        throw new Error('This screen is no longer open: submitted or cancelled answers cannot be changed.');
      }
      await writeAnswers(`_ta_interview_value eq ${guid(interview.id)}`, { requisitionId: interview.requisitionId, applicationId: interview.applicationId, interviewId: interview.id }, answers, actorId);
    },

    async saveApplicationAnswers(requisitionId, applicationId, answers, actorId) {
      await writeAnswers(`_ta_application_value eq ${guid(applicationId)} and _ta_interview_value eq null`, { requisitionId, applicationId, interviewId: null }, answers, actorId);
    },

    async listWatchlistEntries() {
      const rows = await everyWatchlistEntry({ select: WATCHLIST_COLUMNS, filter: 'statecode eq 0', orderBy: ['ta_name asc'] }, 'the watchlists');
      return rows.map((r) => ({
        id: r.ta_watchlistentryid,
        list: r.ta_list !== undefined ? (Ta_watchlistentrysta_list[r.ta_list] as WatchlistName) : 'India employer',
        name: r.ta_name ?? '',
        aliases: r.ta_alsoknownas ?? null,
        entryType: r.ta_entrytype ?? null,
        address: r.ta_address ?? null,
        city: r.ta_city ?? null,
        state: r.ta_state ?? null,
        colour: r.ta_colourcode ?? null,
        dnh: r.ta_dnhstatus ?? null,
        listedAt: r.ta_listedat ?? null,
        serial: r.ta_serial ?? null,
      }));
    },

    async replaceWatchlist(list, entries, onProgress) {
      const value = choiceValue(Ta_watchlistentrysta_list, list);
      const old = await everyWatchlistEntry({ select: ['ta_watchlistentryid'], filter: `ta_list eq ${value}` }, 'the watchlist');
      const total = old.length + entries.length;
      let done = 0;
      const tick = () => onProgress?.(++done, total);
      await inBatches(old, async (r) => {
        unwrap(await Ta_watchlistentrysService.delete(r.ta_watchlistentryid), 'an old watchlist entry');
        tick();
      });
      const correlationId = crypto.randomUUID();
      const cut = (v: string | null, n: number) => (v === null ? undefined : v.slice(0, n));
      await inBatches(entries, async (e) => {
        unwrap(
          await Ta_watchlistentrysService.create({
            statecode: 0,
            ta_name: e.name.slice(0, 400),
            ta_list: value,
            ta_alsoknownas: cut(e.aliases, 2000),
            ta_entrytype: cut(e.entryType, 100),
            ta_address: cut(e.address, 2000),
            ta_city: cut(e.city, 100),
            ta_state: cut(e.state, 100),
            ta_colourcode: cut(e.colour, 50),
            ta_dnhstatus: cut(e.dnh, 50),
            ta_listedat: cut(e.listedAt, 50),
            ta_serial: cut(e.serial, 20),
            ta_correlationid: correlationId,
          } as Parameters<typeof Ta_watchlistentrysService.create>[0]),
          `the watchlist entry ${e.name}`,
        );
        tick();
      });
    },

    async recheckWatchlist() {
      const out = unwrap(await Ta_CheckWatchlistService.ta_CheckWatchlist(undefined, undefined, undefined, undefined, 'App', crypto.randomUUID()), 'ta_CheckWatchlist');
      return Number(out.Checked ?? 0);
    },

    // The person's own calendar through their Office 365 Outlook connection; times come back in UTC. The connector
    // accepts only some Graph paths (not /me/calendarView), so ask the default calendar's view, which expands
    // recurring meetings; if that is refused too, take events that start in the range (no recurring occurrences).
    async listCalendarEvents(start, end) {
      const select = '$select=subject,start,end,isAllDay,location,onlineMeeting,bodyPreview,organizer,isCancelled&$top=200';
      const range = `startDateTime=${encodeURIComponent(start)}&endDateTime=${encodeURIComponent(end)}`;
      const filter = `$filter=${encodeURIComponent(`start/dateTime ge '${start.slice(0, 19)}' and start/dateTime lt '${end.slice(0, 19)}'`)}`;
      const get = (url: string) => Office365OutlookService.HttpRequest(url, 'GET', undefined, undefined, 'Prefer: outlook.timezone="UTC"');
      let res = await get(`https://graph.microsoft.com/v1.0/me/calendar/calendarView?${range}&${select}&$orderby=start/dateTime`);
      if (!res.success) res = await get(`https://graph.microsoft.com/v1.0/me/events?${filter}&${select}&$orderby=start/dateTime`);
      if (!res.success) throw new Error(graphMessage(res.error?.message) ?? 'Outlook refused the request');
      const events = (res.data as { value?: GraphEvent[] } | undefined)?.value ?? [];
      return events.filter((e) => !e.isCancelled).map(calendarEvent);
    },

    async listInboxMessages() {
      const rows = unwrap(
        await Ta_inboxmessagesService.getAll({
          select: [
            'ta_inboxmessageid', 'ta_name', 'ta_sender', 'ta_receivedat', 'ta_inboxstatus', 'ta_detail', '_ta_inboxsource_value',
            '_ta_requisition_value', '_ta_application_value', 'ta_attachment_name',
          ],
          filter: 'statecode eq 0',
          orderBy: ['ta_receivedat desc'],
          top: 300,
        }),
        'inbox emails',
      );
      return rows.map((r) => {
        const row = r as typeof r & { ta_attachment_name?: string };
        return {
          id: row.ta_inboxmessageid,
          subject: row.ta_name ?? '',
          sender: row.ta_sender ?? null,
          receivedAt: row.ta_receivedat ?? null,
          status: row.ta_inboxstatus !== undefined ? (Ta_inboxmessagesta_inboxstatus[row.ta_inboxstatus] as InboxStatus) : null,
          detail: row.ta_detail ?? null,
          sourceId: row._ta_inboxsource_value ?? null,
          requisitionId: row._ta_requisition_value ?? null,
          applicationId: row._ta_application_value ?? null,
          attachmentName: row.ta_attachment_name || null,
        };
      });
    },

    // Refresh on the Inbox page: TA - App check inbox reads the watched folders now, as the 5-minute flow does.
    async checkInbox() {
      const out = unwrap(await TA_AppcheckinboxService.Run({}), 'the Outlook check');
      if (out.result !== 'ok') throw new Error(out.message || 'the check did not finish');
      return { added: Number(out.added ?? 0) || 0 };
    },

    async assignInboxMessage(messageId, requisitionId) {
      unwrap(
        await Ta_inboxmessagesService.update(guid(messageId), {
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
          ta_inboxstatus: choiceValue(Ta_inboxmessagesta_inboxstatus, 'Matched'),
          ta_detail: 'Assigned in GTAOS; adding the candidate',
        } as Parameters<typeof Ta_inboxmessagesService.update>[1]),
        'the email',
      );
    },

    async listVideoInterviews(requisitionId) {
      const filter = `_ta_requisition_value eq ${guid(requisitionId)} and statecode eq 0`;
      const [interviews, answers, kits, questions] = await Promise.all([
        Ta_videointerviewsService.getAll({
          select: [
            'ta_videointerviewid', '_ta_application_value', '_ta_interviewkit_value', 'ta_videointerviewstatus', 'createdon', 'ta_expiresat',
            'ta_submittedat', 'ta_reviewedat', '_ta_reviewedby_value', 'ta_reviewcomment',
          ],
          filter,
          orderBy: ['createdon desc'],
        }),
        Ta_videoanswersService.getAll({
          select: ['ta_videoanswerid', '_ta_videointerview_value', '_ta_kitquestion_value', 'ta_ordinal', 'ta_answerstartedat', 'ta_answerendedat', 'ta_flags', 'ta_recordingpath'],
          filter,
          orderBy: ['ta_ordinal asc'],
        }),
        Ta_interviewkitsService.getAll({ select: ['ta_interviewkitid', 'ta_version'], filter }),
        Ta_kitquestionsService.getAll({ select: ['ta_kitquestionid', 'ta_name'], filter }),
      ]);
      const kitVersion = new Map(unwrap(kits, 'interview kits').map((k) => [k.ta_interviewkitid, k.ta_version ?? null]));
      const question = new Map(unwrap(questions, 'kit questions').map((q) => [q.ta_kitquestionid, q.ta_name ?? null]));
      const answerRows = unwrap(answers, 'video answers');
      return unwrap(interviews, 'video interviews').map(
        (v): VideoInterview => ({
          id: v.ta_videointerviewid,
          applicationId: v._ta_application_value ?? '',
          status: v.ta_videointerviewstatus !== undefined ? (Ta_videointerviewsta_videointerviewstatus[v.ta_videointerviewstatus] as VideoStatus) : null,
          kitVersion: v._ta_interviewkit_value ? (kitVersion.get(v._ta_interviewkit_value) ?? null) : null,
          invitedAt: v.createdon ?? null,
          expiresAt: v.ta_expiresat ?? null,
          submittedAt: v.ta_submittedat ?? null,
          reviewedAt: v.ta_reviewedat ?? null,
          reviewedById: v._ta_reviewedby_value ?? null,
          reviewComment: v.ta_reviewcomment ?? null,
          answers: answerRows
            .filter((a) => a._ta_videointerview_value === v.ta_videointerviewid)
            .map((a) => ({
              id: a.ta_videoanswerid,
              ordinal: a.ta_ordinal ?? null,
              question: a._ta_kitquestion_value ? (question.get(a._ta_kitquestion_value) ?? null) : null,
              startedAt: a.ta_answerstartedat ?? null,
              endedAt: a.ta_answerendedat ?? null,
              flags: parseFlags(a.ta_flags),
              hasRecording: !!a.ta_recordingpath,
            })),
        }),
      );
    },

    async withdrawVideoInterview(videoInterviewId, actorId, reason) {
      unwrap(
        await Ta_TransitionService.ta_Transition(
          'VideoInterview',
          guid(videoInterviewId),
          'Withdraw',
          undefined,
          actorId ? guid(actorId) : undefined,
          'App',
          reason,
          crypto.randomUUID(),
        ),
        'ta_Transition',
      );
    },

    async dismissInboxMessage(messageId) {
      unwrap(
        await Ta_inboxmessagesService.update(guid(messageId), {
          ta_inboxstatus: choiceValue(Ta_inboxmessagesta_inboxstatus, 'Dismissed'),
          ta_detail: 'Dismissed in GTAOS',
        }),
        'the email',
      );
    },

    // The hiring team (ADR 0006) is not a status or queue decision, so the app writes it directly, as it writes
    // applications. The alternate key refuses a person twice in one role.
    async addTeamMember(requisitionId, userId, role) {
      const r = unwrap(await Ta_requisitionsService.get(guid(requisitionId), { select: ['ta_requisitioncode', '_ta_hiringmanager_value', '_ta_recruiter_value'] }), 'the requisition');
      const name = (await userNames([userId]))[userId] ?? 'Someone';
      if ((role === 'Hiring manager' && r._ta_hiringmanager_value === guid(userId)) || (role === 'Recruiter' && r._ta_recruiter_value === guid(userId)))
        throw new Error(`${name} is already the primary ${role.toLowerCase()}.`);
      const res = await Ta_hiringteammembersService.create({
        statecode: 0,
        ta_name: `${name} as ${role.toLowerCase()} on ${r.ta_requisitioncode ?? 'the requisition'}`.slice(0, 200),
        'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
        'ta_user@odata.bind': `/systemusers(${guid(userId)})`,
        ta_teamrole: teamRoleValue(role),
        ta_correlationid: crypto.randomUUID(),
      });
      if (!res.success && /duplicate|already exists|matching key/i.test(res.error?.message ?? '')) throw new Error(`${name} is already on the team as ${role.toLowerCase()}.`);
      unwrap(res, 'the team member');
    },

    async removeTeamMember(memberId) {
      unwrap(await Ta_hiringteammembersService.delete(guid(memberId)), 'the team member');
    },

    async makePrimary(requisitionId, memberId) {
      const m = unwrap(await Ta_hiringteammembersService.get(guid(memberId), { select: ['_ta_user_value', 'ta_teamrole'] }), 'the team member');
      const role = m.ta_teamrole !== undefined ? Ta_hiringteammembersta_teamrole[m.ta_teamrole] : null;
      if (role !== 'Hiring manager' && role !== 'Recruiter') throw new Error('Only a hiring manager or recruiter can be made primary.');
      const column = role === 'Hiring manager' ? 'ta_hiringmanager' : 'ta_recruiter';
      const r = unwrap(await Ta_requisitionsService.get(guid(requisitionId), { select: [`_${column}_value`, 'ta_requisitioncode'] }), 'the requisition') as Record<string, string | undefined>;
      const previous = r[`_${column}_value`];
      unwrap(await Ta_requisitionsService.update(guid(requisitionId), { [`${column}@odata.bind`]: `/systemusers(${m._ta_user_value})` }), 'the requisition');
      // The previous primary stays on the team in the same role, in the row the new primary leaves.
      if (previous) {
        const name = (await userNames([previous]))[previous] ?? 'Someone';
        unwrap(
          await Ta_hiringteammembersService.update(guid(memberId), {
            'ta_user@odata.bind': `/systemusers(${previous})`,
            ta_name: `${name} as ${role.toLowerCase()} on ${r.ta_requisitioncode ?? 'the requisition'}`.slice(0, 200),
          }),
          'the team member',
        );
      } else {
        unwrap(await Ta_hiringteammembersService.delete(guid(memberId)), 'the team member');
      }
    },
  };
}

/** A choice's number from its label, for the generated enums (value -> label). */
function choiceValue<E extends Record<number, string>>(choice: E, label: string): keyof E & number {
  return Number(Object.entries(choice).find(([, l]) => l === label)![0]) as keyof E & number;
}

function answerTypeOf<E extends Record<number, string>>(choice: E, value: keyof E | undefined): AnswerType {
  const label = value !== undefined ? choice[value as number] : undefined;
  return (ANSWER_TYPES as readonly string[]).includes(label ?? '') ? (label as AnswerType) : 'Text';
}

/** A screening question's fields, from the standard list or a round (the same columns on both tables). */
function questionFields<E extends Record<number, string>>(
  q: Pick<Ta_screeningquestions | Ta_kitquestions, 'ta_name' | 'ta_answerchoices' | 'ta_required'> & { ta_answertype?: keyof E },
  choice: E,
) {
  return { text: q.ta_name ?? '', answerType: answerTypeOf(choice, q.ta_answertype), choices: q.ta_answerchoices ?? null, required: q.ta_required === true };
}

/** One screening answer row per question for an interview, or for an application before any interview (ADR 0014, 0016). */
async function writeAnswers(
  where: string,
  on: { requisitionId: string; applicationId: string; interviewId: string | null },
  answers: { question: ScreeningQuestionRow; answer: string }[],
  actorId: string | null,
): Promise<void> {
  const existing = new Map(
    unwrap(await Ta_screeninganswersService.getAll({ select: ['ta_screeninganswerid', '_ta_kitquestion_value'], filter: `${where} and statecode eq 0` }), 'screening answers').map((a) => [
      a._ta_kitquestion_value ?? '',
      a.ta_screeninganswerid,
    ]),
  );
  const correlationId = crypto.randomUUID();
  for (const { question, answer } of answers) {
    const id = existing.get(question.id);
    const text = answer.trim();
    if (!text) {
      if (id) unwrap(await Ta_screeninganswersService.delete(id), 'the answer');
      continue;
    }
    const fields = {
      ta_name: question.text.slice(0, 400),
      ta_answertype: choiceValue(Ta_screeninganswersta_answertype, question.answerType),
      ta_answer: text.slice(0, 2000),
      ta_answeredat: new Date().toISOString(),
      ...(actorId ? { 'ta_answeredby@odata.bind': `/systemusers(${guid(actorId)})` } : {}),
    };
    if (id) {
      unwrap(await Ta_screeninganswersService.update(id, fields as Parameters<typeof Ta_screeninganswersService.update>[1]), 'the answer');
    } else {
      unwrap(
        await Ta_screeninganswersService.create({
          statecode: 0,
          ...fields,
          ta_correlationid: correlationId,
          'ta_requisition@odata.bind': `/ta_requisitions(${guid(on.requisitionId)})`,
          'ta_application@odata.bind': `/ta_applications(${guid(on.applicationId)})`,
          ...(on.interviewId ? { 'ta_interview@odata.bind': `/ta_interviews(${guid(on.interviewId)})` } : {}),
          'ta_kitquestion@odata.bind': `/ta_kitquestions(${guid(question.id)})`,
        } as Parameters<typeof Ta_screeninganswersService.create>[0]),
        'the answer',
      );
    }
  }
}

function teamRoleValue(role: TeamRole): Ta_hiringteammembersta_teamrole {
  return Number(Object.entries(Ta_hiringteammembersta_teamrole).find(([, label]) => label === role)![0]) as Ta_hiringteammembersta_teamrole;
}

/** Hiring team rows with their requisition. */
async function loadTeam(filter: string): Promise<{ requisitionId: string | null; member: TeamMember }[]> {
  const rows = unwrap(
    await Ta_hiringteammembersService.getAll({ select: ['ta_hiringteammemberid', '_ta_requisition_value', '_ta_user_value', 'ta_teamrole'], filter }),
    'the hiring team',
  );
  return rows
    .filter((t) => t._ta_user_value && t.ta_teamrole !== undefined)
    .map((t) => ({
      requisitionId: t._ta_requisition_value ?? null,
      member: { id: t.ta_hiringteammemberid, userId: t._ta_user_value!, role: Ta_hiringteammembersta_teamrole[t.ta_teamrole!] as TeamRole },
    }));
}

/** The hiring manager and recruiter lookups; a person not chosen is left as it is. */
function people(input: RequisitionInput): Record<string, string> {
  return {
    ...(input.hiringManagerId ? { 'ta_hiringmanager@odata.bind': `/systemusers(${guid(input.hiringManagerId)})` } : {}),
    ...(input.recruiterId ? { 'ta_recruiter@odata.bind': `/systemusers(${guid(input.recruiterId)})` } : {}),
  };
}

/**
 * A JD with its text and requisition only, as the back office adds one: TA - Auto extract criteria gives it the next
 * version, Kind Original and its name, then runs Extract criteria on the newest version. A file goes in Source file
 * with no text: TA - Auto read JD file reads it into the text, which starts the same flow.
 */
async function createJd(requisitionId: string, jd: JdSource): Promise<void> {
  const id = unwrap(
    await Ta_jdversionsService.create({
      statecode: 0,
      ...(jd.kind === 'text' ? { ta_text: jd.text } : {}),
      'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
      ta_correlationid: crypto.randomUUID(),
    }),
    'the job description',
  ).ta_jdversionid;
  if (jd.kind === 'text') return;
  const uploaded = await Ta_jdversionsService.upload(id, 'ta_sourcefile', jd.file);
  if (!uploaded.success) {
    await Ta_jdversionsService.delete(id); // a JD with neither text nor file would sit empty
    throw new Error(`The job description file did not upload: ${uploaded.error?.message ?? 'unknown error'}. Try again, or paste the text.`);
  }
}

async function requisitionCode(requisitionId: string): Promise<string> {
  return unwrap(await Ta_requisitionsService.get(guid(requisitionId), { select: ['ta_requisitioncode'] }), 'the requisition').ta_requisitioncode ?? 'the requisition';
}

/** One application per candidate per requisition: the alternate key refuses a second, which reads as "already applied". */
async function createApplication(requisitionId: string, reqCode: string, candidateId: string, code: string): Promise<string> {
  const res = await Ta_applicationsService.create({
    statecode: 0,
    ta_name: `${code} on ${reqCode}`,
    'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
    'ta_candidate@odata.bind': `/ta_candidates(${guid(candidateId)})`,
    ta_correlationid: crypto.randomUUID(),
  });
  if (!res.success && /duplicate|already exists|matching key/i.test(res.error?.message ?? '')) throw new Error(`${code} has already applied to ${reqCode}.`);
  return unwrap(res, 'the application').ta_applicationid;
}

/** A resume row on the application, then its file: the upload is what starts TA - Auto parse resume. */
async function attachResume(requisitionId: string, applicationId: string, name: string, file: File): Promise<void> {
  const resumeId = unwrap(
    await Ta_resumesService.create({
      statecode: 0,
      ta_name: `${name} resume`.slice(0, 100),
      'ta_requisition@odata.bind': `/ta_requisitions(${guid(requisitionId)})`,
      'ta_application@odata.bind': `/ta_applications(${guid(applicationId)})`,
      ta_correlationid: crypto.randomUUID(),
    }),
    'the resume',
  ).ta_resumeid;
  const uploaded = await Ta_resumesService.upload(resumeId, 'ta_originalfile', file);
  if (!uploaded.success) throw new Error(`The candidate was added, but the resume upload failed: ${uploaded.error?.message ?? 'unknown error'}. Upload it again in the back office.`);
}

// A kit question's level: bound, cleared, or (left out) unchanged.
function levelBind(levelId: string | null | undefined): Record<string, string | null> {
  if (levelId === undefined) return {};
  return { 'ta_interviewlevel@odata.bind': levelId ? `/ta_interviewlevels(${guid(levelId)})` : null };
}

const INTERVIEW_COLUMNS = [
  'ta_interviewid', '_ta_requisition_value', '_ta_application_value', '_ta_interviewlevel_value', '_ta_interviewer_value', 'ta_scheduledat',
  'ta_interviewstatus', '_ta_interviewkit_value', 'ta_overallrating', 'ta_recommendation', 'ta_feedback', 'ta_submittedat', 'versionnumber',
];

/** Interviews for the home and dashboard. An environment without the interview table yet (ADR 0011) has none. */
async function loadInterviews(filter: string): Promise<InterviewRow[]> {
  try {
    return unwrap(await Ta_interviewsService.getAll({ select: INTERVIEW_COLUMNS, filter }), 'interviews').map(interviewRow);
  } catch {
    return [];
  }
}

function interviewRow(v: Ta_interviews): InterviewRow {
  return {
    id: v.ta_interviewid,
    requisitionId: v._ta_requisition_value ?? '',
    applicationId: v._ta_application_value ?? '',
    levelId: v._ta_interviewlevel_value ?? '',
    interviewerId: v._ta_interviewer_value ?? null,
    scheduledAt: v.ta_scheduledat ?? null,
    status: v.ta_interviewstatus !== undefined ? (Ta_interviewsta_interviewstatus[v.ta_interviewstatus] as InterviewStatus) : null,
    kitId: v._ta_interviewkit_value ?? null,
    rating: v.ta_overallrating !== undefined ? (Ta_interviewsta_overallrating[v.ta_overallrating] as Rating) : null,
    recommendation: v.ta_recommendation !== undefined ? (Ta_interviewsta_recommendation[v.ta_recommendation] as Recommendation) : null,
    feedback: v.ta_feedback ?? null,
    submittedAt: v.ta_submittedat ?? null,
    rowVersion: v.versionnumber !== undefined ? String(v.versionnumber) : null,
  };
}

const TASK_COLUMNS = [
  'ta_taskid',
  'ta_name',
  'ta_dueat',
  'ta_priority',
  'ta_taskstatus',
  '_ta_owneruser_value',
  '_ta_requisition_value',
  '_ta_application_value',
  'ta_notes',
  'ta_completedat',
  'createdon',
];

function taskRow(r: Ta_tasks): TaskRow {
  return {
    id: r.ta_taskid,
    title: r.ta_name ?? '',
    dueAt: r.ta_dueat ?? null,
    priority: r.ta_priority !== undefined ? Ta_tasksta_priority[r.ta_priority] : 'Normal',
    status: r.ta_taskstatus !== undefined ? Ta_tasksta_taskstatus[r.ta_taskstatus] : 'Open',
    ownerId: r._ta_owneruser_value ?? null,
    requisitionId: r._ta_requisition_value ?? null,
    applicationId: r._ta_application_value ?? null,
    notes: r.ta_notes ?? null,
    completedAt: r.ta_completedat ?? null,
    createdAt: r.createdon ?? null,
  };
}

function taskFields(input: TaskInput) {
  return {
    ta_name: input.title.trim().slice(0, 200),
    ta_dueat: input.dueAt,
    ta_priority: taskPriorityValue(input.priority),
    ta_notes: input.notes?.trim() || null,
  };
}

function taskPriorityValue(priority: TaskPriority): Ta_tasksta_priority {
  return Number(Object.entries(Ta_tasksta_priority).find(([, label]) => label === priority)![0]) as Ta_tasksta_priority;
}

const MATCH_COLUMNS: (keyof Ta_requisitionmatches)[] = [
  'ta_requisitionmatchid',
  '_ta_requisition_value',
  'ta_triagequeue',
  'ta_triagereason',
  'ta_matchstatus',
  'ta_evidence',
  'createdon',
];

const WATCHLIST_COLUMNS: (keyof Ta_watchlistentrys)[] = [
  'ta_watchlistentryid',
  'ta_name',
  'ta_list',
  'ta_alsoknownas',
  'ta_entrytype',
  'ta_address',
  'ta_city',
  'ta_state',
  'ta_colourcode',
  'ta_dnhstatus',
  'ta_listedat',
  'ta_serial',
];

/** Runs the work a few rows at a time: a list of hundreds is saved without one call per row in sequence. */
async function inBatches<T>(rows: T[], work: (row: T) => Promise<void>, size = 8): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    await Promise.all(rows.slice(i, i + size).map(work));
  }
}

function taskStatusValue(status: TaskStatus): Ta_tasksta_taskstatus {
  return Number(Object.entries(Ta_tasksta_taskstatus).find(([, label]) => label === status)![0]) as Ta_tasksta_taskstatus;
}

/** The message inside a Graph or Dataverse error body, when the connector passes one back as JSON. */
function graphMessage(raw: string | undefined): string | undefined {
  try {
    return (JSON.parse(raw ?? '') as { error?: { message?: string } }).error?.message ?? raw;
  } catch {
    return raw;
  }
}

interface GraphEvent {
  id: string;
  subject?: string;
  start?: { dateTime: string; timeZone?: string };
  end?: { dateTime: string; timeZone?: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  location?: { displayName?: string };
  onlineMeeting?: { joinUrl?: string } | null;
  bodyPreview?: string;
  organizer?: { emailAddress?: { name?: string } };
}

/** Graph gives UTC wall time without an offset ("2026-11-21T14:00:00.0000000"); mark it as UTC. */
function utc(dateTime: string | undefined): string {
  if (!dateTime) return '';
  return /[zZ]|[+-]\d\d:\d\d$/.test(dateTime) ? dateTime : `${dateTime.replace(/\.\d+$/, '')}Z`;
}

/** An all-day event is a date, not an instant: keep its midnight as the viewer's local midnight. */
function localDate(dateTime: string | undefined): string {
  return (dateTime ?? '').replace(/\.\d+$/, '');
}

function calendarEvent(e: GraphEvent): CalendarEvent {
  const time = e.isAllDay ? localDate : utc;
  return {
    id: e.id,
    subject: e.subject ?? '',
    start: time(e.start?.dateTime),
    end: time(e.end?.dateTime),
    isAllDay: e.isAllDay === true,
    location: e.location?.displayName || null,
    joinUrl: e.onlineMeeting?.joinUrl ?? null,
    preview: e.bodyPreview || null,
    organizer: e.organizer?.emailAddress?.name ?? null,
  };
}

/** A JD version's kind column: the intake JD or the JD agent's rewrite. */
function jdKind(kind: string | null | undefined): 'Original' | 'Optimized' | null {
  return kind === 'Optimized' ? 'Optimized' : kind === 'Original' ? 'Original' : null;
}

const APPLICATION_COLUMNS = [
  'ta_applicationid',
  'ta_name',
  '_ta_candidate_value',
  '_ta_requisition_value',
  'ta_queue',
  '_ta_currentevidenceversion_value',
  '_ta_recruiter_value',
  'versionnumber',
  'createdon',
];

/** Applications with the code every screen shows: their candidate's (C-0042), unique within a requisition. */
async function loadApplications(filter: string): Promise<{ row: Ta_applications; code: string }[]> {
  const rows = unwrap(await Ta_applicationsService.getAll({ select: APPLICATION_COLUMNS, filter }), 'applications');
  const codes = await candidateCodes(rows.map((r) => r._ta_candidate_value ?? null));
  return rows.map((row) => ({ row, code: codes.get(row._ta_candidate_value ?? '') ?? row.ta_name?.split(' on ')[0] ?? row.ta_applicationid }));
}

async function candidateCodes(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))].map(guid);
  const codes = new Map<string, string>();
  // A few ids per query keeps the filter well under URL limits.
  for (let i = 0; i < unique.length; i += 40) {
    const chunk = unique.slice(i, i + 40);
    const rows = unwrap(
      await Ta_candidatesService.getAll({ select: ['ta_candidateid', 'ta_candidatecode', 'ta_name'], filter: chunk.map((id) => `ta_candidateid eq ${id}`).join(' or ') }),
      'candidates',
    );
    for (const c of rows) codes.set(c.ta_candidateid, c.ta_candidatecode ?? c.ta_name ?? c.ta_candidateid);
  }
  return codes;
}

function queueOf(row: { ta_queue?: Ta_applications['ta_queue'] }): Queue | null {
  return row.ta_queue !== undefined ? (Ta_applicationsta_queue[row.ta_queue] as Queue) : null;
}

function scorecardSummary(
  c: { ta_scorecardid: string; _ta_application_value?: string; _ta_interviewer_value?: string; _ta_interviewkit_value?: string; ta_scorecardstatus?: string; ta_dueat?: string },
  kitVersion: Map<string, number | null>,
): ScorecardSummary {
  return {
    id: c.ta_scorecardid,
    applicationId: c._ta_application_value ?? null,
    interviewerId: c._ta_interviewer_value ?? null,
    submitted: c.ta_scorecardstatus === 'Submitted',
    dueAt: c.ta_dueat ?? null,
    kitVersion: c._ta_interviewkit_value ? (kitVersion.get(c._ta_interviewkit_value) ?? null) : null,
  };
}

function ratingValue(rating: Rating): keyof typeof Ta_scorecarditemsta_rating {
  return Number(Object.entries(Ta_scorecarditemsta_rating).find(([, label]) => label === rating)?.[0]) as keyof typeof Ta_scorecarditemsta_rating;
}

async function userNames(ids: (string | null)[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))].map(guid);
  if (unique.length === 0) return {};
  const rows = unwrap(
    await SystemusersService.getAll({ select: ['systemuserid', 'fullname'], filter: unique.map((id) => `systemuserid eq ${id}`).join(' or ') }),
    'users',
  );
  return Object.fromEntries(rows.map((u) => [u.systemuserid, u.fullname ?? u.systemuserid]));
}

function unwrap<T>(result: IOperationResult<T>, what: string): T {
  if (!result.success) {
    // Dataverse passes a refusal back as its JSON error body: show the message inside it. A Custom API's message is the
    // kernel's own sentence (why it refused), so it stands alone.
    const message = graphMessage(result.error?.message) ?? 'unknown error';
    throw new Error(what.startsWith('ta_') ? message : `Could not load ${what}: ${message}`);
  }
  return result.data;
}

/** Ids come from Dataverse or the app URL; refuse anything that is not a GUID before it reaches a filter. */
function guid(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error(`Not a valid id: ${id}`);
  }
  return id;
}
