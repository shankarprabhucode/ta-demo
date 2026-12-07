// The app's view of the case file. The Dataverse adapter maps generated services onto these shapes,
// so screens and domain logic never see OData names and tests can use a fake.

export const QUEUES = ['Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review', 'Interview', 'Hold'] as const;
export type Queue = (typeof QUEUES)[number];

export const VERDICTS = ['Met', 'Partly met', 'Unclear'] as const;
export type Verdict = (typeof VERDICTS)[number];

export type QueueAction = 'MoveToInterview' | 'PutOnHold' | 'ReturnToReview';

export interface Requisition {
  id: string;
  code: string;
  name: string;
  status: string | null;
}

/**
 * One candidate on one requisition (ADR 0005): `ta_application`. `id` is the application; `candidateId` the person.
 * `code` is the candidate's code (C-0042), unique within a requisition, and the only label shown.
 */
export interface ApplicationRow {
  id: string;
  candidateId: string | null;
  code: string;
  queue: Queue | null;
  currentEvidenceVersionId: string | null;
  /** Dataverse row version when the read returned one; the queue value is the stale check otherwise. */
  rowVersion: string | null;
}

export interface EvidenceVersionRow {
  id: string;
  name: string;
  triageReason: string | null;
}

export interface EvidenceItemRow {
  id: string;
  evidenceVersionId: string;
  criterionId: string | null;
  verdict: Verdict | null;
  quote: string | null;
  quoteVerified: boolean;
  rationale: string | null;
}

export interface CriterionRow {
  id: string;
  text: string;
  mustHave: boolean;
  ordinal: number;
  /** What the resume must show; the screening "why" panel quotes it. */
  evidenceRule?: string | null;
}

export interface BoardData {
  applications: ApplicationRow[];
  evidenceVersions: EvidenceVersionRow[];
  items: EvidenceItemRow[];
  criteria: CriterionRow[];
}

export interface QueueState {
  queue: Queue | null;
  rowVersion: string | null;
}

export interface TransitionRequest {
  applicationId: string;
  action: QueueAction;
  actorId: string | null;
  comment: string | null;
  correlationId: string;
}

export interface TransitionResult {
  from: string;
  to: string;
}

/** The in-app assistant (ADR 0018). */
export interface AssistantDataSource {
  /**
   * Runs TA - App assistant answer: the prompt writes an answer from the facts given (people as tokens, candidates as
   * codes) and the flow checks its shape. `result` is "ok" with the answer's JSON in `answer`, otherwise "failed" with
   * why in `message`; the chat then answers by its fixed rules.
   */
  askAssistant(request: { question: string; historyJson: string; factsJson: string }): Promise<{ result: string; answer: string; promptVersion: string | null; message: string }>;
}

export interface TaOsData
  extends HomeDataSource, CriteriaDataSource, RatingsDataSource, KitDataSource, ScorecardDataSource, InterviewDataSource, MarketDataSource, JdDataSource, InboxDataSource, VideoDataSource, WorkspaceDataSource, WatchlistDataSource, FitDataSource, ScreeningDataSource, AssistantDataSource {
  currentUserId(): Promise<string | null>;
  /** The signed-in person's display name, for "Viewing as". */
  userName(userId: string): Promise<string | null>;
  listRequisitions(): Promise<Requisition[]>;
  loadBoard(requisitionId: string): Promise<BoardData>;
  readQueue(applicationId: string): Promise<QueueState>;
  /** Calls ta_Transition with Scope Application and Source App. */
  transition(request: TransitionRequest): Promise<TransitionResult>;
  /**
   * A new candidate applies: a candidate, an application on the requisition and a resume with the file. The upload starts
   * TA - Auto parse resume. Returns the new candidate's code.
   */
  addCandidate(requisitionId: string, file: File): Promise<string>;
  /** An existing candidate applies to this requisition too, with a copy of their newest resume. Returns their code. */
  addExistingCandidate(requisitionId: string, candidateId: string): Promise<string>;
  /** A newer resume for an application: read and redacted again; matching re-screens it. */
  uploadResume(requisitionId: string, applicationId: string, file: File): Promise<void>;
  /** The newest resume on an application: its redacted text, which is what every prompt reads, and the original's name. */
  loadResume(applicationId: string): Promise<ResumeView | null>;
  /** The original resume file, with personal data: the app logs the view (logResumeView) before it shows it. */
  downloadResumeFile(resumeId: string): Promise<Uint8Array | null>;
  /** An Access row in the Activity log: who opened this application's original resume, and when. */
  logResumeView(requisitionId: string, applicationId: string, actorId: string | null): Promise<void>;
  /** Undoes a mistaken add: only an Unscreened application with no scorecard and no outcome; refuses otherwise. */
  removeApplication(applicationId: string): Promise<void>;
  /** The recruiter who owns a candidate on this requisition; null clears it. Not a status or queue, so the app writes it. */
  setApplicationRecruiter(applicationId: string, recruiterId: string | null): Promise<void>;
  /**
   * Opens a requisition as the Teams New requisition form does: the row, Open through ta_Transition (Draft), and the JD,
   * whose save starts Extract criteria. Returns the requisition id.
   */
  createRequisition(input: RequisitionInput, jd: JdSource, actorId: string | null): Promise<string>;
  /** Role title, level, location, hiring manager and recruiter. Never the status. */
  updateRequisition(requisitionId: string, input: RequisitionInput): Promise<void>;
  /** Only a Draft requisition; deletes its whole case file. Refuses otherwise. */
  deleteRequisition(requisitionId: string): Promise<void>;
  /** A revised original JD: the next version, Kind Original; its save starts Extract criteria. */
  addJdVersion(requisitionId: string, jd: JdSource): Promise<void>;
  /** Adds a person to the hiring team in one role (ADR 0006); refuses someone already in that role or primary in it. */
  addTeamMember(requisitionId: string, userId: string, role: TeamRole): Promise<void>;
  removeTeamMember(memberId: string): Promise<void>;
  /** Makes a hiring team member the primary hiring manager or recruiter; the previous primary joins the team in their place. */
  makePrimary(requisitionId: string, memberId: string): Promise<void>;
}

export interface ResumeView {
  id: string;
  /** The original file's name; null when the resume has no file. */
  fileName: string | null;
  /** Personal data replaced by placeholders; null until it is read and redacted. */
  redactedText: string | null;
  parseStatus: 'Pending' | 'Parsed' | 'Failed' | null;
  createdAt: string | null;
}

/**
 * The job description for a new JD version: its text, or a file that TA - Auto read JD file reads into the text
 * (which then starts Extract criteria).
 */
export type JdSource = { kind: 'text'; text: string } | { kind: 'file'; file: File };

// Requisition home

export interface RequisitionInput {
  /** The number this requisition has in the ATS, when it has one. GTAOS's own code (REQ-1000…) is always automatic. */
  atsId?: string;
  name: string;
  /** The grade band, A to F with a sub-level where there is one (B2); kept in the Level column. Optional. */
  level: string;
  /** One place, or several separated by commas. */
  location: string;
  /** The job title as posted (LinkedIn, the careers site): Inbox intake matches email subjects to it. Empty: the role title. */
  postingTitle?: string;
  hiringManagerId: string | null;
  recruiterId: string | null;
}

export const STATUSES = ['Draft', 'Criteria review', 'Criteria locked', 'Screening', 'Interviewing', 'Decision pending', 'Closed'] as const;
export type RequisitionStatus = (typeof STATUSES)[number];

export const AI_ACTIONS = ['Extract criteria', 'Optimize JD', 'Build market brief', 'Run matching', 'Build interview kit', 'Fetch market data'] as const;
export type AiAction = (typeof AI_ACTIONS)[number];

export const LOG_KINDS = ['Transition', 'Decision', 'Outcome', 'Reminder', 'Error', 'Access', 'Watchlist'] as const;
export type LogKind = (typeof LOG_KINDS)[number];

export interface RequisitionDetail {
  id: string;
  code: string;
  name: string;
  status: RequisitionStatus | null;
  level: string | null;
  location: string | null;
  postingTitle?: string | null;
  /** The requisition's number in the ATS; null when none was given. */
  atsId?: string | null;
  hiringManagerId: string | null;
  recruiterId: string | null;
  ownerId: string | null;
  openedAt: string | null;
  requestedAction: string | null;
  lastRun: string | null;
  rowVersion: string | null;
  /** When the current status began: the latest requisition Transition row. Loaded for the dashboard only. */
  stageSince?: string | null;
}

/** The latest version of one artifact: JD, criteria, market brief or interview kit. */
export interface ArtifactVersion {
  id: string;
  table: string;
  version: number;
  status: string | null;
  /** When it was locked, approved, acknowledged or published, and by whom. */
  decidedAt: string | null;
  decidedById: string | null;
  /** When this version was created; how long a proposed one has waited. Loaded for the dashboard only. */
  createdAt?: string | null;
  /** JD versions only: the intake JD, or the JD agent's rewrite. The number does not say which. */
  kind?: 'Original' | 'Optimized' | null;
}

export interface LogRow {
  id: string;
  kind: LogKind | null;
  action: string | null;
  from: string | null;
  to: string | null;
  actorId: string | null;
  source: string | null;
  comment: string | null;
  artifact: string | null;
  artifactVersion: number | null;
  applicationId: string | null;
  occurredAt: string | null;
}

export interface HomeData {
  requisition: RequisitionDetail;
  jd: ArtifactVersion | null;
  criteria: ArtifactVersion | null;
  brief: ArtifactVersion | null;
  kit: ArtifactVersion | null;
  /**
   * One per candidate on the requisition (ADR 0005): `id` is the application, `candidateId` the person, `code` the
   * candidate's code. `since`: when it entered the current queue (latest Transition row about it, else created).
   */
  /** `recruiterId`: the recruiter who owns the candidate on this requisition, when one is assigned. */
  applications: { id: string; candidateId: string | null; code: string; queue: Queue | null; since?: string | null; recruiterId?: string | null }[];
  log: LogRow[];
  /** Scorecards on the requisition by status; never their ratings. `oldestPendingAt` is for the dashboard only. */
  scorecards: { submitted: number; pending: number; oldestPendingAt?: string | null };
  /** Every scorecard on the requisition: who, for whom, on which kit version, due when. Never its ratings. */
  cards: ScorecardSummary[];
  /** Every interview on the requisition (ADR 0011), for who still owes feedback. Its rating is not used here. */
  interviews?: InterviewRow[];
  /** Display names of the users the page mentions, by system user id. */
  users: Record<string, string>;
  /** People on the requisition besides its primary hiring manager and recruiter (ADR 0006). */
  team?: TeamMember[];
}

export const TEAM_ROLES = ['Hiring manager', 'Recruiter', 'Coordinator'] as const;
/** A label, not a permission (access control is phase 2). */
export type TeamRole = (typeof TEAM_ROLES)[number];

/** One `ta_hiringteammember` row: a person on the requisition's hiring team in one role. */
export interface TeamMember {
  id: string;
  userId: string;
  role: TeamRole;
}

export interface ScorecardSummary {
  id: string;
  applicationId: string | null;
  interviewerId: string | null;
  submitted: boolean;
  dueAt: string | null;
  kitVersion: number | null;
}

export interface RunState {
  requestedAction: string | null;
  lastRun: string | null;
  rowVersion: string | null;
}

export type RequisitionAction = 'AllScorecardsIn' | 'AllFeedbackIn' | 'CloseRequisition';

export interface HomeDataSource {
  loadHome(requisitionId: string): Promise<HomeData>;
  /**
   * Every requisition with what the list and dashboard need: latest versions, candidates, scorecard counts and outcome rows (the log holds only
   * Outcome rows here). A few queries across all requisitions, not per requisition.
   */
  loadAllRequisitions(): Promise<HomeData[]>;
  /** Calls ta_Transition with Scope Requisition and Source App. */
  requisitionTransition(requisitionId: string, action: RequisitionAction, actorId: string | null, comment: string | null): Promise<TransitionResult>;
  readRun(requisitionId: string): Promise<RunState>;
  /** Sets Requested action on the requisition; the matching flow does the work and writes Last run. */
  requestAction(requisitionId: string, action: AiAction): Promise<void>;
  /** Clears Requested action: a request nothing picked up stops waiting, and the button can be pressed again. */
  clearAction(requisitionId: string): Promise<void>;
}

// Criteria review

export const FLAGS = ['None', 'Vague', 'Untestable', 'Discriminatory', 'Inflated'] as const;
export type CriterionFlag = (typeof FLAGS)[number];

export interface CriteriaVersionRow {
  id: string;
  version: number;
  status: string | null;
  jdVersionId: string | null;
  lockedById: string | null;
  lockedAt: string | null;
  promptVersion: string | null;
  model: string | null;
  rowVersion: string | null;
}

export interface CriterionDetail {
  id: string;
  ordinal: number;
  text: string;
  mustHave: boolean;
  definition: string | null;
  evidenceRule: string | null;
  sourceQuote: string | null;
  flag: CriterionFlag;
  flagReason: string | null;
  includedInLock: boolean;
  rowVersion: string | null;
}

export interface CriterionEdit {
  text: string;
  mustHave: boolean;
  definition: string;
  evidenceRule: string;
}

export type CriteriaDecision = 'LockCriteria' | 'RequestChanges';

export interface CriteriaDecisionRequest {
  criteriaVersionId: string;
  decision: CriteriaDecision;
  leaveOutIds: string[];
  comment: string | null;
  actorId: string;
  rowVersion: string | null;
}

export interface CriteriaDecisionResult {
  result: 'ok' | 'refused' | string;
  message: string;
}

export interface CriteriaDataSource {
  listCriteriaVersions(requisitionId: string): Promise<CriteriaVersionRow[]>;
  loadCriteria(criteriaVersionId: string): Promise<CriterionDetail[]>;
  readCriterionVersion(criterionId: string): Promise<string | null>;
  /** The text of the JD version the criteria were drawn from, for the protected-ground wording check. */
  loadJdText(jdVersionId: string): Promise<string | null>;
  updateCriterion(criterionId: string, edit: CriterionEdit): Promise<void>;
  /** A criterion a person adds to a draft before the lock, after the last one. */
  addCriterion(requisitionId: string, criteriaVersionId: string, ordinal: number, edit: CriterionEdit): Promise<void>;
  /** Runs the "TA - App criteria decision" flow: the Teams card's lock and request-changes steps. */
  decideCriteria(request: CriteriaDecisionRequest): Promise<CriteriaDecisionResult>;
  /**
   * Runs "TA - App reopen criteria" (ADR 0020): an editable copy of the newest locked version as the next version,
   * Proposed, for a person to change and lock. The locked version stays as it is.
   */
  reopenCriteria(request: { criteriaVersionId: string; actorId: string; rowVersion: string | null }): Promise<CriteriaDecisionResult>;
}

// Ratings and outcome

export const RATINGS = ['1 Below bar', '2 Partly meets', '3 Meets', '4 Exceeds'] as const;
export type Rating = (typeof RATINGS)[number];

export const OUTCOMES = ['Proceed', 'Hold', 'Close'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface KitRow {
  id: string;
  version: number;
  status: string | null;
  criteriaVersionId: string | null;
}

export interface ScorecardRow {
  id: string;
  applicationId: string | null;
  kitId: string | null;
  interviewerId: string | null;
  submitted: boolean;
  dueAt: string | null;
  submittedAt: string | null;
  overallNotes: string | null;
}

export interface ScorecardItemRow {
  scorecardId: string;
  criterionId: string | null;
  rating: Rating | null;
  evidenceHeard: string | null;
}

export interface KitCriterionRow {
  id: string;
  criteriaVersionId: string;
  text: string;
  mustHave: boolean;
  ordinal: number;
  includedInLock: boolean;
}

export interface OutcomeRow {
  applicationId: string;
  kitId: string | null;
  decision: string;
  reason: string | null;
  actorId: string | null;
  at: string | null;
}

export interface RatingsData {
  applications: { id: string; code: string; queue: Queue | null }[];
  kits: KitRow[];
  scorecards: ScorecardRow[];
  items: ScorecardItemRow[];
  criteria: KitCriterionRow[];
  outcomes: OutcomeRow[];
  users: Record<string, string>;
}

export interface OutcomeRequest {
  applicationId: string;
  /** The published kit, or null when the interviews had none (ADR 0015). */
  interviewKitId: string | null;
  decision: Outcome;
  reason: string | null;
  actorId: string;
}

export interface RatingsDataSource {
  loadRatings(requisitionId: string): Promise<RatingsData>;
  /** Runs the "TA - App record outcome" flow: the Teams outcome card's steps. */
  recordOutcome(request: OutcomeRequest): Promise<{ result: string; message: string }>;
}

// Interview kit review

export interface KitVersionRow {
  id: string;
  version: number;
  status: string | null;
  criteriaVersionId: string | null;
  /** Display name of the person who published it. */
  publishedBy: string | null;
  publishedAt: string | null;
  promptVersion: string | null;
  model: string | null;
  rowVersion: string | null;
}

export interface Rubric {
  belowBar: string;
  partlyMeets: string;
  meets: string;
  exceeds: string;
}

export interface KitQuestionRow {
  id: string;
  kind: 'Question' | 'Probe';
  text: string;
  criterionId: string | null;
  applicationId: string | null;
  gapReason: string | null;
  ordinal: number;
  rubric: Rubric;
  /** The interview level it is asked at (ADR 0011); null: every level. */
  levelId: string | null;
  rowVersion: string | null;
}

export interface KitContent {
  questions: KitQuestionRow[];
  criteria: { id: string; text: string; mustHave: boolean; ordinal: number }[];
  applications: { id: string; code: string }[];
}

export interface KitQuestionEdit {
  text: string;
  rubric: Rubric;
  /** The interview level; null: every level. Left out: unchanged. */
  levelId?: string | null;
}

export type KitDecision = 'Publish' | 'RequestChanges';

export interface KitDecisionRequest {
  interviewKitId: string;
  decision: KitDecision;
  comment: string | null;
  actorId: string;
  rowVersion: string | null;
}

export interface KitDataSource {
  listKits(requisitionId: string): Promise<KitVersionRow[]>;
  loadKit(requisitionId: string, kit: Pick<KitVersionRow, 'id' | 'criteriaVersionId'>): Promise<KitContent>;
  readKitQuestionVersion(questionId: string): Promise<string | null>;
  updateKitQuestion(questionId: string, edit: KitQuestionEdit): Promise<void>;
  /** A question a person adds on one criterion of a kit that is not published yet. */
  createKitQuestion(requisitionId: string, kitId: string, criterionId: string, ordinal: number, edit: KitQuestionEdit): Promise<void>;
  /** Deletes a question or probe of a kit that is not published yet. */
  deleteKitQuestion(questionId: string): Promise<void>;
  /** Runs the "TA - App kit decision" flow: the Teams kit card's publish and request-changes steps. */
  decideKit(request: KitDecisionRequest): Promise<{ result: string; message: string }>;
}

// Interview levels and interviews (ADR 0011)

export const ROUND_TYPES = ['Interview', 'Recruiter screen'] as const;
export type RoundType = (typeof ROUND_TYPES)[number];

export interface InterviewLevel {
  id: string;
  name: string;
  ordinal: number;
  lengthMinutes: number | null;
  focus: string | null;
  /** Recruiter screen: the round whose interview carries the screening form (ADR 0014). */
  roundType: RoundType;
}

export interface InterviewLevelInput {
  name: string;
  lengthMinutes: number | null;
  focus: string | null;
  /** Left out: Interview on a new level, unchanged on an edit. */
  roundType?: RoundType;
}

/** What an interviewer recommends (ADR 0015): never a decision, never counted, totalled or ranked. */
export const RECOMMENDATIONS = ['Move ahead', 'Hold', 'Reject'] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const INTERVIEW_STATUSES = ['Scheduled', 'Feedback submitted', 'Cancelled'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

/** One interview: an application at one level, with one interviewer and a date. Its rating is the interviewer's alone. */
export interface InterviewRow {
  id: string;
  requisitionId: string;
  applicationId: string;
  levelId: string;
  interviewerId: string | null;
  scheduledAt: string | null;
  status: InterviewStatus | null;
  kitId: string | null;
  /** Interviews submitted before ADR 0015 only. */
  rating: Rating | null;
  recommendation: Recommendation | null;
  feedback: string | null;
  submittedAt: string | null;
  rowVersion: string | null;
}

/** An interview on the interviewer's own lists (My day, Tasks, Calendar), across requisitions. */
export interface MyInterviewRow extends InterviewRow {
  requisitionCode: string;
  roleTitle: string;
  candidateCode: string;
  level: string;
}

export interface NewInterview {
  requisitionId: string;
  applicationId: string;
  levelId: string;
  interviewerId: string;
  scheduledAt: string;
  /** The published kit, when there is one; interviews no longer need one (ADR 0015). */
  kitId: string | null;
  actorId: string | null;
}

export interface InterviewDataSource {
  listLevels(requisitionId: string): Promise<InterviewLevel[]>;
  addLevel(requisitionId: string, input: InterviewLevelInput): Promise<void>;
  updateLevel(levelId: string, input: InterviewLevelInput): Promise<void>;
  /** The levels in their new order (ordinal 1, 2, …). */
  reorderLevels(levelIds: string[]): Promise<void>;
  /** Refuses a level that has interviews. */
  deleteLevel(levelId: string): Promise<void>;
  listInterviews(requisitionId: string): Promise<InterviewRow[]>;
  /** The person's interviews on every open requisition. */
  listMyInterviews(userId: string): Promise<MyInterviewRow[]>;
  /** Creates the interview, then ta_Transition Schedule; a refused one is removed again. No invitation is sent. */
  scheduleInterview(input: NewInterview): Promise<void>;
  /** A new interviewer or date for a scheduled interview: not a status, so the app writes it. */
  rescheduleInterview(interviewId: string, change: { interviewerId: string; scheduledAt: string }): Promise<void>;
  /** ta_Transition Cancel, with the reason. */
  cancelInterview(interviewId: string, actorId: string | null, reason: string): Promise<void>;
  /** The interviewer's recommendation and feedback, then ta_Transition SubmitFeedback, which checks both. */
  submitFeedback(interviewId: string, feedback: { recommendation: Recommendation; feedback: string }, actorId: string | null): Promise<void>;
}

// Recruiter screening form (ADR 0014)

export const ANSWER_TYPES = ['Text', 'Number', 'Yes or no', 'Date', 'Choice'] as const;
export type AnswerType = (typeof ANSWER_TYPES)[number];

export interface ScreeningQuestionInput {
  text: string;
  answerType: AnswerType;
  /** One per ";" or line, for Choice. */
  choices: string | null;
  required: boolean;
}

/** A question on the TA team's standard list, or on one requisition's Recruiter screen round (then with its level). */
export interface ScreeningQuestionRow extends ScreeningQuestionInput {
  id: string;
  ordinal: number;
  levelId?: string | null;
}

/** One answer the recruiter recorded on a screen: a fact from the call, never a score. */
export interface ScreeningAnswerRow {
  id: string;
  /** Null for an answer recorded at the Recruiter screen step, before any interview (ADR 0016). */
  interviewId: string | null;
  applicationId: string;
  questionId: string;
  /** The question as it was asked, kept with the answer. */
  question: string;
  answerType: AnswerType;
  answer: string;
  answeredBy: string | null;
  answeredAt: string | null;
}

export interface ScreeningDataSource {
  listStandardQuestions(): Promise<ScreeningQuestionRow[]>;
  /** null id: a new question, placed last. */
  saveStandardQuestion(id: string | null, input: ScreeningQuestionInput): Promise<void>;
  deleteStandardQuestion(id: string): Promise<void>;
  /** The standard questions in their new order (ordinal 1, 2, …). */
  reorderStandardQuestions(ids: string[]): Promise<void>;
  /** The screening questions of every Recruiter screen round on the requisition, in order. */
  listRoundQuestions(requisitionId: string): Promise<ScreeningQuestionRow[]>;
  /** Adds questions to a round, after its last one. */
  addRoundQuestions(requisitionId: string, levelId: string, questions: ScreeningQuestionInput[]): Promise<void>;
  updateRoundQuestion(id: string, input: ScreeningQuestionInput): Promise<void>;
  /** Refuses a question that has answers. */
  deleteRoundQuestion(id: string): Promise<void>;
  listScreeningAnswers(requisitionId: string): Promise<ScreeningAnswerRow[]>;
  /** Writes one answer row per question (a blank answer clears it). Submit is ta_Transition SubmitFeedback, which checks the form. */
  saveScreeningAnswers(interview: InterviewRow, answers: { question: ScreeningQuestionRow; answer: string }[], actorId: string | null): Promise<void>;
  /**
   * The Recruiter screen step (ADR 0016): one answer row per question on the application, with no interview (a blank
   * answer clears it). Never a status or queue; the move that follows is ta_Transition.
   */
  saveApplicationAnswers(requisitionId: string, applicationId: string, answers: { question: ScreeningQuestionRow; answer: string }[], actorId: string | null): Promise<void>;
}

// Scorecard entry

export interface ScorecardDetail {
  id: string;
  applicationId: string;
  candidateCode: string;
  kitId: string;
  kitVersion: number;
  criteriaVersionId: string | null;
  interviewerId: string | null;
  submitted: boolean;
  dueAt: string | null;
  submittedAt: string | null;
  overallNotes: string | null;
  rowVersion: string | null;
}

export interface ScorecardEntry {
  criterionId: string;
  /** The existing item row, or null until the first save creates it. */
  itemId: string | null;
  rating: Rating | null;
  evidenceHeard: string;
}

export interface ScorecardContent {
  entries: ScorecardEntry[];
  criteria: { id: string; text: string; mustHave: boolean; ordinal: number }[];
  questions: KitQuestionRow[];
}

export interface NewScorecard {
  requisitionId: string;
  applicationId: string;
  candidateCode: string;
  kitId: string;
  interviewerId: string;
  interviewerName: string;
  dueAt: string | null;
}

/** A scorecard on the Interviews page, which lists them across requisitions. */
export interface MyInterview extends ScorecardDetail {
  requisitionId: string;
  requisitionCode: string;
  requisitionName: string;
}

export interface ScorecardDataSource {
  listMyScorecards(requisitionId: string, userId: string): Promise<ScorecardDetail[]>;
  /** The person's scorecards on every open requisition. */
  listAllMyScorecards(userId: string): Promise<MyInterview[]>;
  loadScorecard(requisitionId: string, card: ScorecardDetail): Promise<ScorecardContent>;
  readScorecardState(scorecardId: string): Promise<{ rowVersion: string | null; submitted: boolean }>;
  /** Creates or updates one item per entry, then the scorecard's notes, and when submitting its status and time. */
  saveScorecard(
    requisitionId: string,
    card: ScorecardDetail,
    entries: ScorecardEntry[],
    criteria: { id: string; text: string }[],
    overallNotes: string,
    submit: boolean,
  ): Promise<void>;
  listPeople(): Promise<{ id: string; name: string }[]>;
  createScorecard(card: NewScorecard): Promise<void>;
  /** Only a pending scorecard with no ratings; refuses otherwise. */
  removeScorecard(scorecardId: string): Promise<void>;
}

// Market brief

export const FINDING_CATEGORIES = ['Availability', 'Pay', 'Scarce skills'] as const;
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

export interface BriefVersionRow {
  id: string;
  version: number;
  status: string | null;
  criteriaVersionId: string | null;
  querySummary: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  promptVersion: string | null;
  model: string | null;
  rowVersion: string | null;
  /** The web research this brief was built from (ADR 0008); null for a brief from the old synthetic dataset. */
  fetchId: string | null;
}

export interface DataPointRow {
  id: string;
  name: string;
  metric: string | null;
  value: number | null;
  currency: string | null;
  /** What the figure counts, as the source states it: per year, per hour, days, roles, percent. */
  unit?: string | null;
  skill?: string | null;
  location?: string | null;
  sourceName: string | null;
  sourceUrl?: string | null;
  /** The source's own sentence, as the agent's reply quoted it; checked by ta_VerifyMarket. */
  quote?: string | null;
  asOf: string | null;
}

/** One web research run (ADR 0008): when, from where, and how many figures survived verification. */
export interface MarketFetch {
  id: string;
  fetchedAt: string | null;
  source: string | null;
  kept: number | null;
  dropped: number | null;
  droppedReasons: string | null;
}

export interface FindingRow {
  id: string;
  text: string;
  category: FindingCategory | null;
  confidence: 'High' | 'Medium' | 'Low' | null;
  citation: string | null;
  dataPointId: string | null;
}

export interface BriefContent {
  findings: FindingRow[];
  /** Every verified figure of the brief's fetch, or for an old brief only the cited ones. */
  dataPoints: DataPointRow[];
  fetch: MarketFetch | null;
}

export interface MarketDataSource {
  listBriefs(requisitionId: string): Promise<BriefVersionRow[]>;
  loadBrief(brief: BriefVersionRow): Promise<BriefContent>;
  /** Runs the "TA - App brief acknowledge" flow: the Teams brief card's steps. */
  acknowledgeBrief(request: { marketBriefId: string; comment: string | null; actorId: string; rowVersion: string | null }): Promise<{
    result: string;
    message: string;
  }>;
}

// Job description review

export interface JdVersionRow {
  id: string;
  version: number;
  kind: 'Original' | 'Optimized';
  status: string | null;
  text: string;
  basedOnId: string | null;
  changeSummary: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  promptVersion: string | null;
  model: string | null;
  rowVersion: string | null;
  /** The uploaded file, when the JD came as one; until TA - Auto read JD file has read it, the text is empty. */
  fileName: string | null;
}

export type JdDecision = 'Approve' | 'RequestChanges';

export interface JdDataSource {
  listJds(requisitionId: string): Promise<JdVersionRow[]>;
  readJdVersion(jdVersionId: string): Promise<string | null>;
  /** The JD file as it was uploaded, to show as it is; null when the JD was pasted as text. */
  downloadJdFile(jdVersionId: string): Promise<Uint8Array | null>;
  updateJdText(jdVersionId: string, text: string): Promise<void>;
  /** Runs the "TA - App JD decision" flow. */
  decideJd(request: { jdVersionId: string; decision: JdDecision; comment: string | null; actorId: string; rowVersion: string | null }): Promise<{
    result: string;
    message: string;
  }>;
}

// Inbox intake (ADR 0007)

export const INBOX_STATUSES = ['Received', 'Matched', 'Unmatched', 'No resume', 'Imported', 'Already applied', 'Dismissed', 'Failed'] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

/** The part of an email a rule looks in. */
export const RULE_FIELDS = ['subject', 'sender', 'body'] as const;
export type RuleField = (typeof RULE_FIELDS)[number];

/**
 * What happens to an email: send it to one requisition, find the requisition whose posting title is in the subject,
 * leave it under Needs you, or ignore it (never recorded).
 */
export const RULE_ACTIONS = ['requisition', 'title', 'person', 'ignore'] as const;
export type RuleAction = (typeof RULE_ACTIONS)[number];

export interface RuleOutcome {
  then: RuleAction;
  /** Only for `requisition`. */
  requisitionId?: string | null;
}

export interface InboxRule extends RuleOutcome {
  field: RuleField;
  /** Matched in any letter case. */
  contains: string;
}

/** A folder's rules (schemas/inbox-rules.v1.json): checked top to bottom, the first match wins, else `otherwise`. */
export interface InboxRules {
  version: 1;
  rules: InboxRule[];
  otherwise: RuleOutcome;
}

/** A mailbox folder TA - Inbox intake reads every 5 minutes. */
export interface InboxSource {
  id: string;
  recruiterId: string | null;
  mailbox: string;
  folderId: string;
  /** The folder's path as picked, e.g. "Inbox / LinkedIn applicants". */
  folder: string;
  rules: InboxRules;
  active: boolean;
  checkedUpTo: string | null;
  lastRun: string | null;
}

export interface InboxSourceInput {
  mailbox: string;
  folderId: string;
  folder: string;
  rules: InboxRules;
}

/** One email intake read. Synthetic mail only in phase 1 (rule 1). */
export interface InboxMessage {
  id: string;
  subject: string;
  sender: string | null;
  receivedAt: string | null;
  status: InboxStatus | null;
  detail: string | null;
  sourceId: string | null;
  requisitionId: string | null;
  applicationId: string | null;
  attachmentName: string | null;
}

export interface MailFolder {
  id: string;
  path: string;
}

export interface InboxDataSource {
  /** The signed-in person's own mailbox address, or null when the user record has none. */
  myMailbox(): Promise<string | null>;
  /** Every folder of a mailbox, as the signed-in person sees it through Office 365 Outlook. */
  listMailFolders(mailbox: string): Promise<MailFolder[]>;
  listInboxSources(): Promise<InboxSource[]>;
  addInboxSource(input: InboxSourceInput, recruiterId: string | null): Promise<void>;
  setInboxSourceRules(sourceId: string, rules: InboxRules): Promise<void>;
  setInboxSourceActive(sourceId: string, active: boolean): Promise<void>;
  removeInboxSource(sourceId: string): Promise<void>;
  /** The newest emails first; at most a few hundred. */
  listInboxMessages(): Promise<InboxMessage[]>;
  /**
   * Reads the watched folders now (TA - App check inbox), as the 5-minute flow does; resolves with how many new emails it
   * kept. Rejects when the check could not run or did not finish.
   */
  checkInbox(): Promise<{ added: number }>;
  /** Sets the requisition and Matched, which starts TA - Inbox import. Also how a Failed email is tried again. */
  assignInboxMessage(messageId: string, requisitionId: string): Promise<void>;
  dismissInboxMessage(messageId: string): Promise<void>;
}

// Video interviews (ADR 0003). The interview API writes them; GTAOS shows them and can withdraw an invite.

export const VIDEO_STATUSES = ['Invited', 'In progress', 'Submitted', 'Reviewed', 'Expired', 'Withdrawn'] as const;
export type VideoStatus = (typeof VIDEO_STATUSES)[number];

/** What the kernel's Proctoring flags (schemas/proctoring-flags.v1.json). */
export const FLAG_KINDS = ['tab-hidden', 'window-blur', 'fullscreen-left', 'second-display', 'no-face', 'several-faces'] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];

/** A moment for a reviewer to watch. Never totalled, ranked or scored (rules 4 and 9). */
export interface ProctoringFlag {
  kind: FlagKind;
  /** Milliseconds from the start of the answer. */
  startMs: number;
  endMs: number;
}

export interface VideoAnswer {
  id: string;
  ordinal: number | null;
  /** The kit question asked. */
  question: string | null;
  startedAt: string | null;
  endedAt: string | null;
  flags: ProctoringFlag[];
  hasRecording: boolean;
}

export interface VideoInterview {
  id: string;
  applicationId: string;
  status: VideoStatus | null;
  kitVersion: number | null;
  invitedAt: string | null;
  expiresAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedById: string | null;
  reviewComment: string | null;
  /** In question order. */
  answers: VideoAnswer[];
}

export interface VideoDataSource {
  /** Every video interview on the requisition, with its answers, newest first. */
  listVideoInterviews(requisitionId: string): Promise<VideoInterview[]>;
  /** ta_Transition Withdraw: the recruiter takes back an invite that is Invited or In progress. */
  withdrawVideoInterview(videoInterviewId: string, actorId: string | null, reason: string): Promise<void>;
}

// Workspace (ADR 0010): a person's own tasks (ta_task) and their Outlook calendar, read only.

export const TASK_PRIORITIES = ['High', 'Normal', 'Low'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_STATUSES = ['Open', 'Done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** One `ta_task` row: a person's own task. Never a decision. */
export interface TaskRow {
  id: string;
  title: string;
  dueAt: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  ownerId: string | null;
  requisitionId: string | null;
  applicationId: string | null;
  notes: string | null;
  completedAt: string | null;
  createdAt: string | null;
}

export interface TaskInput {
  title: string;
  dueAt: string | null;
  priority: TaskPriority;
  requisitionId: string | null;
  applicationId: string | null;
  notes: string | null;
}

/** One event of the person's Outlook calendar (Microsoft Graph calendarView), times in ISO with an offset or UTC. */
export interface CalendarEvent {
  id: string;
  subject: string;
  start: string;
  end: string;
  isAllDay: boolean;
  location: string | null;
  /** The Teams join link, when it is an online meeting. */
  joinUrl: string | null;
  /** The first part of the body, where codes may also be. */
  preview: string | null;
  organizer: string | null;
}

export interface WorkspaceDataSource {
  /** The person's own tasks, open and done, newest first. */
  listTasks(ownerId: string): Promise<TaskRow[]>;
  /** Creates a task owned by `ownerId`; returns its id. */
  createTask(ownerId: string, input: TaskInput): Promise<string>;
  updateTask(id: string, input: TaskInput): Promise<void>;
  /** Done sets Completed at; Open clears it. */
  setTaskStatus(id: string, status: TaskStatus): Promise<void>;
  deleteTask(id: string): Promise<void>;
  /** The signed-in person's Outlook events from `start` to `end` (ISO), through the Office 365 Outlook connector. */
  listCalendarEvents(start: string, end: string): Promise<CalendarEvent[]>;
}

// The employer and university watchlists (ADR 0012). The kernel checks each redacted resume; a person decides on a hit.
export const WATCHLISTS = ['India employer', 'India university', 'USA company'] as const;
export type WatchlistName = (typeof WATCHLISTS)[number];
export const WATCHLIST_STATUSES = ['Clear', 'Possible match', 'Match'] as const;
export type WatchlistStatus = (typeof WATCHLIST_STATUSES)[number];
export const WATCHLIST_DECISIONS = ['Cleared', 'Confirmed'] as const;
export type WatchlistDecision = (typeof WATCHLIST_DECISIONS)[number];

/** One watchlist entry found in a resume, as the kernel wrote it. */
export interface WatchlistHit {
  entryId: string;
  list: WatchlistName | null;
  entry: string;
  /** The name or alias that matched. */
  matched: string;
  strength: 'Match' | 'Possible match';
  /** The redacted resume line holding it. */
  line: string;
  colour: string | null;
  dnh: string | null;
}

/** An application's watchlist check and the person's decision on it. */
export interface WatchlistFlag {
  /** Null until the kernel has checked a redacted resume. */
  status: WatchlistStatus | null;
  hits: WatchlistHit[];
  /** How many entries the check ran against. */
  entries: number | null;
  checkedAt: string | null;
  decision: WatchlistDecision | null;
  reason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
}

export interface NewWatchlistEntry {
  list: WatchlistName;
  name: string;
  aliases: string | null;
  entryType: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  colour: string | null;
  dnh: string | null;
  listedAt: string | null;
  serial: string | null;
}

export interface WatchlistEntryRow extends NewWatchlistEntry {
  id: string;
}

export interface WatchlistDataSource {
  /** The person's watchlist check (ADR 0013: on the candidate, one decision for every application). */
  readWatchlistFlag(candidateId: string): Promise<WatchlistFlag>;
  /** ta_CheckWatchlist with a decision: the kernel checks it and writes the Activity log row. */
  decideWatchlist(candidateId: string, decision: WatchlistDecision, reason: string, actorId: string | null): Promise<void>;
  listWatchlistEntries(): Promise<WatchlistEntryRow[]>;
  /** Replaces one list's entries with a new upload (reference data, written by the app). */
  replaceWatchlist(list: WatchlistName, entries: Omit<NewWatchlistEntry, 'list'>[], onProgress?: (done: number, total: number) => void): Promise<void>;
  /** ta_CheckWatchlist with nothing: every application with a redacted resume is checked again. Returns how many. */
  recheckWatchlist(): Promise<number>;
}

// Open requisitions a candidate may fit (ADR 0013): the matching prompt per open requisition, verified and sorted by the
// kernel with the screening rules. Suggestions only; a recruiter adds the candidate or dismisses the match.
export const MATCH_STATUSES = ['Suggested', 'Added', 'Dismissed'] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export interface FitEvidence {
  criterionId: string;
  criterion: string | null;
  mustHave: boolean;
  verdict: Verdict;
  quote: string;
  verified: boolean;
}

export interface RequisitionMatch {
  id: string;
  requisitionId: string;
  /** Strong evidence, Mixed, Unclear or Needs review; null until the kernel has verified it. */
  queue: Queue | null;
  reason: string | null;
  status: MatchStatus;
  createdAt: string | null;
  evidence: FitEvidence[];
}

export interface CandidateFit {
  /** When the last check was asked for; a run is under way while it is newer than lastRun's time. */
  requestedAt: string | null;
  lastRun: string | null;
  matches: RequisitionMatch[];
}

export interface FitDataSource {
  loadFit(candidateId: string): Promise<CandidateFit>;
  /** Sets the candidate's Fit requested at, which starts TA - Match open requisitions. */
  requestFit(candidateId: string): Promise<void>;
  setMatchStatus(matchId: string, status: MatchStatus): Promise<void>;
}
