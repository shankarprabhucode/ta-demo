import type {
  BoardData,
  CandidateAction,
  CandidateRow,
  Queue,
  TaOsData,
  TransitionResult,
  Verdict,
} from '../data/types';

/** Column order on the screen. Unscreened first: matching has not run for those candidates yet. */
export const BOARD_COLUMNS: readonly Queue[] = [
  'Unscreened',
  'Strong evidence',
  'Mixed',
  'Unclear',
  'Needs review',
  'Interview',
  'Hold',
];

export interface CriterionEvidence {
  criterionId: string | null;
  criterion: string;
  mustHave: boolean;
  evidenceRule?: string | null;
  verdict: Verdict | null;
  quote: string | null;
  quoteVerified: boolean;
  rationale: string | null;
}

export interface BoardCandidate extends CandidateRow {
  evidenceVersionName: string | null;
  triageReason: string | null;
  evidence: CriterionEvidence[];
}

export type Board = Record<Queue, BoardCandidate[]>;

/** Joins a candidate to its current evidence version. Candidates sort by code, never by how much evidence they have. */
export function buildBoard(data: BoardData): Board {
  const versions = new Map(data.evidenceVersions.map((v) => [v.id, v]));
  const criteria = new Map(data.criteria.map((c) => [c.id, c]));

  const board = Object.fromEntries(BOARD_COLUMNS.map((q) => [q, [] as BoardCandidate[]])) as Board;

  const sorted = [...data.candidates].sort((a, b) => a.code.localeCompare(b.code));
  for (const candidate of sorted) {
    const version = candidate.currentEvidenceVersionId ? versions.get(candidate.currentEvidenceVersionId) : undefined;
    const ordinal = (e: CriterionEvidence) => (e.criterionId ? criteria.get(e.criterionId)?.ordinal : undefined) ?? Number.MAX_SAFE_INTEGER;
    const evidence = version
      ? data.items
          .filter((item) => item.evidenceVersionId === version.id)
          .map((item): CriterionEvidence => {
            const criterion = item.criterionId ? criteria.get(item.criterionId) : undefined;
            return {
              criterionId: item.criterionId,
              criterion: criterion?.text ?? 'Criterion not found',
              mustHave: criterion?.mustHave ?? false,
              evidenceRule: criterion?.evidenceRule ?? null,
              verdict: item.verdict,
              quote: item.quote,
              quoteVerified: item.quoteVerified,
              rationale: item.rationale,
            };
          })
          .sort((a, b) => Number(b.mustHave) - Number(a.mustHave) || ordinal(a) - ordinal(b))
      : [];

    board[candidate.queue ?? 'Unscreened'].push({
      ...candidate,
      evidenceVersionName: version?.name ?? null,
      triageReason: version?.triageReason ?? null,
      evidence,
    });
  }

  return board;
}

/**
 * Buttons offered for a queue. This is a display hint only: ta_Transition holds the allowed transitions and refuses
 * anything else, and its refusal is shown to the person.
 */
export function offeredActions(queue: Queue | null): CandidateAction[] {
  switch (queue) {
    case 'Strong evidence':
    case 'Mixed':
    case 'Unclear':
    case 'Needs review':
      return ['MoveToInterview', 'PutOnHold'];
    case 'Interview':
      return ['PutOnHold'];
    case 'Hold':
      return ['MoveToInterview', 'ReturnToReview'];
    default:
      return [];
  }
}

export const ACTION_LABELS: Record<CandidateAction, string> = {
  MoveToInterview: 'Move to interview',
  PutOnHold: 'Put on hold',
  ReturnToReview: 'Return to review',
};

export class StaleCandidateError extends Error {
  constructor(code: string) {
    super(`${code} was changed by someone else since this screen loaded. Refresh and try again.`);
    this.name = 'StaleCandidateError';
  }
}

export class MissingReasonError extends Error {
  constructor() {
    super('A reason is required to put a candidate on hold.');
    this.name = 'MissingReasonError';
  }
}

/**
 * Re-reads the candidate and refuses if it changed since the screen loaded, then asks the kernel to move it.
 * The row version is compared when both reads carry one; the queue is always compared.
 */
export async function moveCandidate(
  data: Pick<TaOsData, 'readQueue' | 'transition'>,
  candidate: CandidateRow,
  action: CandidateAction,
  options: { actorId: string | null; comment?: string | null; newId?: () => string },
): Promise<TransitionResult> {
  const comment = options.comment?.trim() || null;
  if (action === 'PutOnHold' && !comment) {
    throw new MissingReasonError();
  }

  const current = await data.readQueue(candidate.id);
  const versionChanged = candidate.rowVersion !== null && current.rowVersion !== null && candidate.rowVersion !== current.rowVersion;
  if (current.queue !== candidate.queue || versionChanged) {
    throw new StaleCandidateError(candidate.code);
  }

  return data.transition({
    candidateId: candidate.id,
    action,
    actorId: options.actorId,
    comment,
    correlationId: (options.newId ?? (() => crypto.randomUUID()))(),
  });
}
