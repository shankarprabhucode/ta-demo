// The app's view of the case file. The Dataverse adapter maps generated services onto these shapes,
// so screens and domain logic never see OData names and tests can use a fake.

export const QUEUES = ['Unscreened', 'Strong evidence', 'Mixed', 'Unclear', 'Needs review', 'Interview', 'Hold'] as const;
export type Queue = (typeof QUEUES)[number];

export const VERDICTS = ['Met', 'Partly met', 'Unclear'] as const;
export type Verdict = (typeof VERDICTS)[number];

export type CandidateAction = 'MoveToInterview' | 'PutOnHold' | 'ReturnToReview';

export interface Requisition {
  id: string;
  code: string;
  name: string;
  status: string | null;
}

export interface CandidateRow {
  id: string;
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
}

export interface BoardData {
  candidates: CandidateRow[];
  evidenceVersions: EvidenceVersionRow[];
  items: EvidenceItemRow[];
  criteria: CriterionRow[];
}

export interface QueueState {
  queue: Queue | null;
  rowVersion: string | null;
}

export interface TransitionRequest {
  candidateId: string;
  action: CandidateAction;
  actorId: string | null;
  comment: string | null;
  correlationId: string;
}

export interface TransitionResult {
  from: string;
  to: string;
}

export interface TaOsData extends HomeDataSource {
  currentUserId(): Promise<string | null>;
  listRequisitions(): Promise<Requisition[]>;
  loadBoard(requisitionId: string): Promise<BoardData>;
  readQueue(candidateId: string): Promise<QueueState>;
  /** Calls ta_Transition with Scope Candidate and Source App. */
  transition(request: TransitionRequest): Promise<TransitionResult>;
}

// Requisition home

export const STATUSES = ['Draft', 'Criteria review', 'Criteria locked', 'Screening', 'Interviewing', 'Decision pending', 'Closed'] as const;
export type RequisitionStatus = (typeof STATUSES)[number];

export const AI_ACTIONS = ['Extract criteria', 'Build market brief', 'Run matching', 'Build interview kit'] as const;
export type AiAction = (typeof AI_ACTIONS)[number];

export const LOG_KINDS = ['Transition', 'Decision', 'Outcome', 'Reminder', 'Error'] as const;
export type LogKind = (typeof LOG_KINDS)[number];

export interface RequisitionDetail {
  id: string;
  code: string;
  name: string;
  status: RequisitionStatus | null;
  level: string | null;
  location: string | null;
  hiringManagerId: string | null;
  recruiterId: string | null;
  ownerId: string | null;
  openedAt: string | null;
  requestedAction: string | null;
  lastRun: string | null;
  rowVersion: string | null;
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
  candidateId: string | null;
  occurredAt: string | null;
}

export interface HomeData {
  requisition: RequisitionDetail;
  jd: ArtifactVersion | null;
  criteria: ArtifactVersion | null;
  brief: ArtifactVersion | null;
  kit: ArtifactVersion | null;
  candidates: { id: string; code: string; queue: Queue | null }[];
  log: LogRow[];
  /** Display names of the users the page mentions, by system user id. */
  users: Record<string, string>;
}

export interface RunState {
  requestedAction: string | null;
  lastRun: string | null;
  rowVersion: string | null;
}

export interface HomeDataSource {
  loadHome(requisitionId: string): Promise<HomeData>;
  readRun(requisitionId: string): Promise<RunState>;
  /** Sets Requested action on the requisition; the matching flow does the work and writes Last run. */
  requestAction(requisitionId: string, action: AiAction): Promise<void>;
}
