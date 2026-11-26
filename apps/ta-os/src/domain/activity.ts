import type { LogRow } from '../data/types';
import { formatDue } from './format';
import { stageOf } from './stages';

/** The activity filter: a real radio group on Home and the Activity tab. Errors show under All. */
export const ACTIVITY_FILTERS = ['All', 'Decisions', 'Stage changes', 'Reminders'] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export type Provenance = 'human' | 'automated' | 'error';

export interface ActivityLine {
  id: string;
  at: string | null;
  provenance: Provenance;
  /** "Shankar locked criteria v11", never "LockCriteria · Card(no comment)". */
  sentence: string;
  /** The person's comment or reason, shown beneath. */
  note: string | null;
  /** An outcome recorded without a reason: a validation gap, flagged rather than shown as text. */
  missingReason: boolean;
}

const VERBS: Record<string, string> = {
  LockCriteria: 'locked',
  Approve: 'approved',
  Publish: 'published',
  Acknowledge: 'acknowledged',
  RequestChanges: 'asked for changes to',
};

const MOVES: Record<string, (code: string) => string> = {
  MoveToInterview: (c) => `moved ${c} to Interview`,
  PutOnHold: (c) => `put ${c} on hold`,
  ReturnToReview: (c) => `returned ${c} to review`,
};

/** Video interview steps (ADR 0003). Start, Submit and Expire are the candidate's or the clock's, not the actor's. */
const VIDEO: Record<string, (who: string, code: string) => string> = {
  Invite: (who, c) => `${who} invited ${c} to a video interview`,
  Start: (_, c) => `${c} started the video interview`,
  Submit: (_, c) => `${c} submitted the video interview`,
  MarkReviewed: (who, c) => `${who} marked ${c}'s video interview reviewed`,
  Expire: (_, c) => `${c}'s video interview link expired`,
  Withdraw: (who, c) => `${who} withdrew ${c}'s video interview`,
};

/** Interviews (ADR 0011): scheduled, the interviewer's scorecard, or cancelled. */
const INTERVIEW: Record<string, (who: string, code: string) => string> = {
  Schedule: (who, c) => `${who} scheduled an interview for ${c}`,
  SubmitFeedback: (who, c) => `${who} submitted a scorecard for ${c}`,
  Cancel: (who, c) => `${who} cancelled an interview for ${c}`,
};

/** "Criteria version" v11 -> "criteria v11"; "JD version" v2 -> "JD v2". */
function artifactName(row: LogRow): string {
  const name = (row.artifact ?? 'version').replace(/ version$/i, '');
  const shown = name === 'JD' ? name : name.toLowerCase();
  return row.artifactVersion ? `${shown} v${row.artifactVersion}` : shown;
}

export function activityLine(row: LogRow, users: Record<string, string>, codes: Record<string, string>): ActivityLine {
  const actor = (row.actorId && users[row.actorId]) || null;
  const who = actor ?? 'The system';
  const code = (row.applicationId && codes[row.applicationId]) || 'a candidate';
  const action = row.action ?? '';
  const base = { id: row.id, at: row.occurredAt, provenance: (actor ? 'human' : 'automated') as Provenance, note: row.comment?.trim() || null, missingReason: false };

  switch (row.kind) {
    case 'Decision':
      if (action === 'WatchlistDecision') return { ...base, sentence: `${who} ${row.to === 'Cleared' ? 'cleared' : 'confirmed'} the watchlist hit on ${code}` };
      return { ...base, sentence: `${who} ${VERBS[action] ?? action.toLowerCase()} ${artifactName(row)}` };
    case 'Watchlist':
      return { ...base, provenance: 'automated', sentence: `Watchlist check found a ${(row.to || 'possible match').toLowerCase()} on ${code}` };
    case 'Outcome':
      return { ...base, sentence: `${who} recorded ${action === 'Close' ? 'Do not proceed' : action || 'an outcome'} for ${code}`, missingReason: !base.note };
    case 'Reminder':
      return { ...base, provenance: 'automated', sentence: `Reminder sent${action ? `: ${action}` : ''}` };
    case 'Error':
      return { ...base, provenance: 'error', sentence: `${action || 'A flow'} failed` };
    case 'Access':
      return { ...base, provenance: 'human', sentence: `${who} opened ${code}'s original resume` };
    default: {
      if (row.applicationId) {
        const video = row.artifact === 'Video interview' ? VIDEO[action] : undefined;
        if (video) return { ...base, sentence: video(who, code) };
        const interview = row.artifact === 'Interview' ? INTERVIEW[action] : undefined;
        if (interview) return { ...base, sentence: interview(who, code) };
        const move = MOVES[action];
        if (move) return { ...base, sentence: `${who} ${move(code)}` };
        return { ...base, sentence: `${code} moved from ${row.from || 'Unscreened'} to ${row.to || 'Unscreened'}` };
      }
      if (row.from || row.to) {
        const from = stageOf(row.from || null);
        const to = stageOf(row.to || null);
        const by = actor ? ` by ${actor}` : '';
        if (!row.from) return { ...base, sentence: actor ? `${actor} opened the requisition` : 'The requisition was opened' };
        return { ...base, sentence: from === to ? `${row.to || 'Status'}${by}` : `Stage moved from ${from} to ${to}${by}` };
      }
      return { ...base, sentence: actor ? `${actor} ran ${action || 'a step'}` : `AI ran ${action || 'a step'}` };
    }
  }
}

export function matchesFilter(row: LogRow, filter: ActivityFilter): boolean {
  switch (filter) {
    case 'Decisions':
      return row.kind === 'Decision' || row.kind === 'Outcome' || (row.kind === 'Transition' && !!row.applicationId);
    case 'Stage changes':
      return row.kind === 'Transition' && !row.applicationId;
    case 'Reminders':
      return row.kind === 'Reminder';
    default:
      return true;
  }
}

/** Newest first. Rows without a time sort last. */
export function activity(log: LogRow[], filter: ActivityFilter, users: Record<string, string>, codes: Record<string, string>): ActivityLine[] {
  return log
    .filter((r) => matchesFilter(r, filter))
    .sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))
    .map((r) => activityLine(r, users, codes));
}

/** The requisition Activity tab's filters (design U). */
export const ACTIVITY_VIEWS = ['All', 'Decisions', 'Moves', 'Automated'] as const;
export type ActivityView = (typeof ACTIVITY_VIEWS)[number];

function inView(row: LogRow, line: ActivityLine, view: ActivityView): boolean {
  if (view === 'Decisions') return row.kind === 'Decision' || row.kind === 'Outcome';
  if (view === 'Moves') return row.kind === 'Transition';
  if (view === 'Automated') return line.provenance !== 'human';
  return true;
}

export interface ActivityEntry {
  line: ActivityLine;
  /** How many of the same line in a row this one stands for (1 unless repeats are grouped). */
  count: number;
}

export interface ActivityDay {
  /** "Today", "Yesterday" or "Wed, Nov 25". */
  label: string;
  entries: ActivityEntry[];
}

/**
 * The log by day, newest first. With `groupRepeats`, the same line several times in a row on one day (a reminder sent
 * again, a step run again) shows once with its count, at its newest time.
 */
export function activityDays(log: LogRow[], view: ActivityView, groupRepeats: boolean, users: Record<string, string>, codes: Record<string, string>, now: Date): ActivityDay[] {
  const days: ActivityDay[] = [];
  const dayOf = (iso: string | null) => {
    if (!iso) return 'No date';
    const d = new Date(iso);
    const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : formatDue(iso);
  };
  for (const row of [...log].sort((a, b) => (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''))) {
    const line = activityLine(row, users, codes);
    if (!inView(row, line, view)) continue;
    const label = dayOf(row.occurredAt);
    let day = days[days.length - 1];
    if (!day || day.label !== label) days.push((day = { label, entries: [] }));
    const last = day.entries[day.entries.length - 1];
    if (groupRepeats && last && last.line.sentence === line.sentence && last.line.note === line.note) last.count += 1;
    else day.entries.push({ line, count: 1 });
  }
  return days;
}
