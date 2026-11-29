import type { HomeData } from '../data/types';

/**
 * The chain from a job description to the first decisions (ADR 0019): read the file, extract criteria, research the
 * market, build the brief. Each step starts by itself; this says where the chain is, from what the flows already
 * write on the requisition (Requested action and Last run) and the versions that exist. It reads nothing else and
 * decides nothing: a person still locks the criteria and acknowledges the brief.
 */

export type ProgressStatus = 'done' | 'running' | 'waiting' | 'attention';

export interface ProgressStep {
  key: 'jd' | 'criteria' | 'research' | 'brief';
  label: string;
  status: ProgressStatus;
  /** What is happening or what went wrong; empty when there is nothing to add. */
  note: string;
}

export interface Progress {
  steps: ProgressStep[];
  /** processing: something runs or is about to; ready: a draft waits for a person; attention: a step stopped. */
  overall: 'processing' | 'ready' | 'attention' | 'idle';
  headline: string;
}

/** A job description saved this recently is about to be picked up by TA - Auto extract criteria. */
export const STARTING_MS = 3 * 60_000;
/** How long the assistant may take to answer a research request before the step asks for a person. */
export const RESEARCH_WAIT_MS = 6 * 60_000;

/** "… at 2026-11-25T11:58:00Z": when the flow wrote Last run. */
function ranAt(lastRun: string): number | null {
  const m = /\bat (\d{4}-\d{2}-\d{2}T[\d:.]+Z)/.exec(lastRun);
  const t = m ? Date.parse(m[1]!) : NaN;
  return Number.isNaN(t) ? null : t;
}

/** What a failed flow wrote after "<title> FAILED at <time>: ". */
const reason = (lastRun: string) => lastRun.replace(/^.*? FAILED at \S+:?\s*/, '').trim() || 'The step failed; the Activity tab says why.';

export function progressOf(home: HomeData, now: Date): Progress {
  const { requisition: r, jd, criteria, brief } = home;
  const action = r.requestedAction;
  const last = r.lastRun ?? '';
  const failed = (title: string) => last.startsWith(`${title} FAILED`);
  const since = (iso: string | null | undefined) => (iso ? now.getTime() - Date.parse(iso) : Infinity);
  const lastAt = ranAt(last);
  const step = (key: ProgressStep['key'], label: string, status: ProgressStatus, note = ''): ProgressStep => ({ key, label, status, note });

  // 1. The job description: version 0 is a file still being read.
  const reading = jd?.version === 0;
  const jdStep = !jd
    ? step('jd', 'Job description', 'waiting', 'No job description yet')
    : reading && (last.includes('FAILED') || /no text/i.test(last))
      ? step('jd', 'Job description', 'attention', failed('Extract criteria') ? reason(last) : last)
      : reading
        ? step('jd', 'Job description', 'running', 'Reading the job description file')
        : action === 'Optimize JD'
          ? step('jd', 'Job description', 'running', 'Rewriting the job description from the locked criteria')
          : failed('Optimize JD')
            ? step('jd', 'Job description', 'attention', reason(last))
            : step('jd', 'Job description', 'done');

  // 2. Criteria.
  const hasText = !!jd && !reading;
  const criteriaStep =
    action === 'Extract criteria'
      ? step('criteria', 'Criteria', 'running', 'Extracting criteria from the job description')
      : criteria
        ? step('criteria', 'Criteria', 'done')
        : failed('Extract criteria')
          ? step('criteria', 'Criteria', 'attention', reason(last))
          : hasText && since(jd.createdAt) < STARTING_MS
            ? step('criteria', 'Criteria', 'running', 'Starting to extract criteria')
            : step('criteria', 'Criteria', 'waiting');

  // 3 and 4. Market research, then the brief. A newer request counts over a brief that already exists (a refetch).
  const asked = last.startsWith('Fetch market data:') && lastAt !== null && (!brief?.createdAt || lastAt > Date.parse(brief.createdAt));
  const building = action === 'Build market brief';
  const fetching = action === 'Fetch market data';
  const briefFailed = failed('Build market brief');
  let research: ProgressStep;
  if (fetching) research = step('research', 'Market research', 'running', 'Asking the assistant for market research');
  else if (building || briefFailed) research = step('research', 'Market research', 'done');
  else if (failed('Fetch market data')) research = step('research', 'Market research', 'attention', reason(last));
  else if (asked && now.getTime() - lastAt! < RESEARCH_WAIT_MS) research = step('research', 'Market research', 'running', 'The assistant is researching the market on the web');
  else if (asked) research = step('research', 'Market research', 'attention', `No answer from the assistant yet. Ask it in Teams: Fetch market data for ${r.code}`);
  else if (brief) research = step('research', 'Market research', 'done');
  else research = step('research', 'Market research', 'waiting');

  let briefStep: ProgressStep;
  if (building) briefStep = step('brief', 'Market brief', 'running', 'Checking each figure against its source and writing the brief');
  else if (briefFailed) briefStep = step('brief', 'Market brief', 'attention', reason(last));
  else if (brief && research.status === 'done') briefStep = step('brief', 'Market brief', 'done');
  else briefStep = step('brief', 'Market brief', 'waiting');

  const steps = [jdStep, criteriaStep, research, briefStep];
  const running = steps.find((s) => s.status === 'running');
  const stopped = steps.find((s) => s.status === 'attention');
  const proposed = [jd, criteria, brief].some((v) => v?.status === 'Proposed');
  if (running) return { steps, overall: 'processing', headline: running.note };
  // Another AI action (Optimize JD, Run matching) has the requisition.
  if (action) return { steps, overall: 'processing', headline: `${action} is running` };
  if (stopped) return { steps, overall: 'attention', headline: `${stopped.label} needs a look` };
  if (proposed) return { steps, overall: 'ready', headline: 'Ready for review' };
  return { steps, overall: 'idle', headline: '' };
}

/** How each status reads beside its step. */
export const PROGRESS_TEXT: Record<ProgressStatus, string> = { done: 'Done', running: 'Running', waiting: 'Waiting', attention: 'Needs a look' };

/** The last AI run as the Brief shows it: which action, what it said in a sentence, and whether it failed. */
export function lastRunSummary(lastRun: string | null | undefined): { action: string; text: string; failed: boolean } | null {
  const raw = (lastRun ?? '').trim();
  if (!raw) return null;
  const failed = /^(.*?) FAILED\b/.exec(raw);
  if (failed) return { action: failed[1]!, text: reason(raw), failed: true };
  const at = raw.indexOf(': ');
  if (at < 0) return { action: 'AI run', text: raw, failed: false };
  // "… at 2026-11-26T19:04:00Z" reads as " · <time>" once the caller has made the time readable.
  return { action: raw.slice(0, at), text: raw.slice(at + 2).replace(/^./, (c) => c.toUpperCase()), failed: false };
}
