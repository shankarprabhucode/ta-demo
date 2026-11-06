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

export interface TaOsData {
  currentUserId(): Promise<string | null>;
  listRequisitions(): Promise<Requisition[]>;
  loadBoard(requisitionId: string): Promise<BoardData>;
  readQueue(candidateId: string): Promise<QueueState>;
  /** Calls ta_Transition with Scope Candidate and Source App. */
  transition(request: TransitionRequest): Promise<TransitionResult>;
}
