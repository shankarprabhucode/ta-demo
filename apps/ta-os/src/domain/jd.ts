import type { JdDataSource, JdDecision, JdVersionRow } from '../data/types';
import { canDecide, canEdit } from './criteria';

/** Only the JD agent's rewrite is reviewed here; original versions are read-only on this page. */
export function canEditJd(jd: JdVersionRow): boolean {
  return jd.kind === 'Optimized' && canEdit(jd.status);
}

export function canDecideJd(jd: JdVersionRow): boolean {
  return jd.kind === 'Optimized' && canDecide(jd.status);
}

/** The flow stores "Changes:" and "Compliance:" lists in Change summary; anything else is shown as one change. */
export function parseChangeSummary(text: string | null): { changes: string[]; compliance: string[] } {
  const out = { changes: [] as string[], compliance: [] as string[] };
  if (!text?.trim()) return out;
  let target: string[] | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^changes:?$/i.test(line)) target = out.changes;
    else if (/^compliance:?$/i.test(line)) target = out.compliance;
    else if (line) (target ?? out.changes).push(line.replace(/^[-•]\s*/, ''));
  }
  return out;
}

export interface CompareLine {
  text: string;
  /** In both versions, only in the original (removed), or only in the rewrite (added). */
  change: 'same' | 'removed' | 'added';
}

function paragraphs(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Paragraph comparison by longest common subsequence: the original with removals marked, the rewrite with additions. */
export function compareJds(original: string, rewrite: string): { left: CompareLine[]; right: CompareLine[] } {
  const a = paragraphs(original);
  const b = paragraphs(rewrite);
  const key = (s: string) => s.replace(/\s+/g, ' ').toLowerCase();
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = key(a[i]) === key(b[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const left: CompareLine[] = [];
  const right: CompareLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]) === key(b[j])) {
      left.push({ text: a[i++], change: 'same' });
      right.push({ text: b[j++], change: 'same' });
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      left.push({ text: a[i++], change: 'removed' });
    } else {
      right.push({ text: b[j++], change: 'added' });
    }
  }
  while (i < a.length) left.push({ text: a[i++], change: 'removed' });
  while (j < b.length) right.push({ text: b[j++], change: 'added' });
  return { left, right };
}

export class JdRefusedError extends Error {}

export async function saveJdText(data: JdDataSource, jd: JdVersionRow, text: string): Promise<void> {
  if (!canEditJd(jd)) throw new JdRefusedError('Only a draft or proposed rewrite can be edited.');
  const clean = text.trim();
  if (clean.length < 200) throw new JdRefusedError('The job description needs at least 200 characters.');
  const now = await data.readJdVersion(jd.id);
  if (jd.rowVersion !== null && now !== null && now !== jd.rowVersion) {
    throw new JdRefusedError('This JD version changed since the page loaded. Refresh and edit again.');
  }
  await data.updateJdText(jd.id, clean);
}

export async function decideJd(
  data: JdDataSource,
  input: { jd: JdVersionRow; decision: JdDecision; comment: string; actorId: string | null },
): Promise<void> {
  const comment = input.comment.trim();
  if (input.decision === 'RequestChanges' && !comment) throw new JdRefusedError('Enter a comment to request changes.');
  if (!input.actorId) throw new JdRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.decideJd({
    jdVersionId: input.jd.id,
    decision: input.decision,
    comment: comment || null,
    actorId: input.actorId,
    rowVersion: input.jd.rowVersion,
  });
  if (out.result !== 'ok') throw new JdRefusedError(out.message || 'The decision was refused.');
}
