import { FLAG_KINDS, type FlagKind, type ProctoringFlag, type VideoInterview } from '../data/types';

// Video interviews (ADR 0003): how TA OS shows what the interview site recorded.

const FLAG_LABEL: Record<FlagKind, string> = {
  'tab-hidden': 'Tab switched',
  'window-blur': 'Window left',
  'fullscreen-left': 'Left full screen',
  'second-display': 'Second display',
  'no-face': 'No face',
  'several-faces': 'More than one face',
};

/** The flags saved on an answer; anything unreadable is left out rather than shown wrong. */
export function parseFlags(json: string | null | undefined): ProctoringFlag[] {
  if (!json) return [];
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (f): f is ProctoringFlag =>
        typeof f === 'object' &&
        f !== null &&
        (FLAG_KINDS as readonly string[]).includes((f as ProctoringFlag).kind) &&
        Number.isFinite((f as ProctoringFlag).startMs) &&
        Number.isFinite((f as ProctoringFlag).endMs),
    );
  } catch {
    return [];
  }
}

/** Minutes and seconds into the answer, e.g. 1:05. */
export function offset(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** "No face 0:30–0:36"; a moment shorter than a second shows one time. */
export function flagText(f: ProctoringFlag): string {
  const from = offset(f.startMs);
  const to = offset(f.endMs);
  return `${FLAG_LABEL[f.kind]} ${from === to ? from : `${from}–${to}`}`;
}

/** Withdraw takes back an invite the candidate has not finished. */
export function canWithdraw(v: VideoInterview): boolean {
  return v.status === 'Invited' || v.status === 'In progress';
}

/** Each application's newest video interview. */
export function latestByApplication(interviews: VideoInterview[]): Record<string, VideoInterview> {
  const latest: Record<string, VideoInterview> = {};
  for (const v of interviews) {
    const seen = latest[v.applicationId];
    if (!seen || (v.invitedAt ?? '') > (seen.invitedAt ?? '')) latest[v.applicationId] = v;
  }
  return latest;
}
