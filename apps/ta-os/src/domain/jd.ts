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

/** One edit an AI rewrite made to the original (Optimize JD v2), or a line of an older free-text summary (v1). */
export type JdEdit =
  | { kind: 'removed' | 'rewritten'; before: string; after: string; reason: string }
  | { kind: 'note'; tag: 'Compliance' | 'Scope' | 'Clarity'; text: string };

/**
 * The rewrite's edits for the JD page: v2 stores `{"changes": [...]}`; v1 stored "Changes:" and "Compliance:" lines,
 * often saying the same thing twice, so those become notes with repeats dropped.
 */
export function jdEdits(text: string | null): JdEdit[] {
  if (!text?.trim()) return [];
  if (text.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as { changes?: { kind?: string; before?: string; after?: string; reason?: string }[] };
      return (parsed.changes ?? [])
        .filter((c) => (c.kind === 'removed' || c.kind === 'rewritten') && c.before?.trim())
        .map((c) => ({ kind: c.kind as 'removed' | 'rewritten', before: c.before!.trim(), after: (c.after ?? '').trim(), reason: (c.reason ?? '').trim() }));
    } catch {
      // A cut or hand-edited value: read it as text below.
    }
  }
  const { changes, compliance } = parseChangeSummary(text);
  const seen = new Set<string>();
  const notes: JdEdit[] = [];
  for (const [tag, line] of [
    ...compliance.map((t) => ['Compliance', t] as const),
    ...changes.map((t) => [/scope|criteri|nice to have|removed|dropped/i.test(t) ? 'Scope' : 'Clarity', t] as const),
  ]) {
    const key = line.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({ kind: 'note', tag, text: line });
  }
  return notes;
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

export type JdBlock = { kind: 'h1' | 'h2' | 'h3' | 'p'; text: string } | { kind: 'ul'; items: string[] };

/**
 * Markdown as the prompt writes it (#, ##, ###, - and * lists, **bold**) into blocks to render, so "##" is never shown
 * as text. Plain text without headings gets its first short line as the title.
 */
export function jdBlocks(text: string): JdBlock[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const marked = lines.some((l) => /^#{1,3}\s/.test(l));
  const out: JdBlock[] = [];
  let list: string[] | null = null;
  lines.forEach((line, i) => {
    if (!line) {
      list = null;
      return;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const item = /^[-*•]\s+(.*)$/.exec(line);
    if (item) {
      if (!list) {
        list = [];
        out.push({ kind: 'ul', items: list });
      }
      list.push(item[1]!);
      return;
    }
    list = null;
    if (heading) out.push({ kind: (['h1', 'h2', 'h3'] as const)[heading[1]!.length - 1]!, text: heading[2]! });
    else if (!marked && i === lines.findIndex(Boolean) && line.length <= 80) out.push({ kind: 'h1', text: line });
    else out.push({ kind: 'p', text: line });
  });
  return out;
}

/** "**bold** rest" -> segments; the screen renders bold ones in a strong tag. */
export function inlineBold(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((t) => (t.startsWith('**') && t.endsWith('**') ? { text: t.slice(2, -2), bold: true } : { text: t, bold: false }));
}

export interface WordChange {
  text: string;
  change: 'same' | 'removed' | 'added';
}

/** Word-level difference between two paragraphs, so a capitalisation fix marks one word, not a whole line. */
export function wordDiff(a: string, b: string): WordChange[] {
  const x = a.split(/(\s+)/).filter((w) => w !== '');
  const y = b.split(/(\s+)/).filter((w) => w !== '');
  const lcs = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) lcs[i]![j] = x[i] === y[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const out: WordChange[] = [];
  const push = (text: string, change: WordChange['change']) => {
    const last = out[out.length - 1];
    if (last && last.change === change) last.text += text;
    else out.push({ text, change });
  };
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      push(x[i]!, 'same');
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) push(x[i++]!, 'removed');
    else push(y[j++]!, 'added');
  }
  while (i < x.length) push(x[i++]!, 'removed');
  while (j < y.length) push(y[j++]!, 'added');
  return out;
}

export type CompareParagraph = { kind: 'same'; text: string } | { kind: 'changed'; words: WordChange[] } | { kind: 'removed'; text: string } | { kind: 'added'; text: string };

/**
 * One reading of the rewrite against the original: unchanged paragraphs plain, a reworded paragraph diffed word by
 * word, and whole paragraphs that were dropped or added marked as such. Headings are compared as paragraphs.
 */
export function inlineCompare(original: string, rewrite: string): CompareParagraph[] {
  const { left, right } = compareJds(original, rewrite);
  const out: CompareParagraph[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const l = left[i];
    const r = right[j];
    if (l?.change === 'same' && r?.change === 'same') {
      out.push({ kind: 'same', text: r.text });
      i++;
      j++;
    } else if (l?.change === 'removed' && r?.change === 'added' && similar(l.text, r.text)) {
      out.push({ kind: 'changed', words: wordDiff(l.text, r.text) });
      i++;
      j++;
    } else if (l?.change === 'removed') {
      out.push({ kind: 'removed', text: l.text });
      i++;
    } else if (r) {
      out.push({ kind: 'added', text: r.text });
      j++;
    } else i++;
  }
  return out;
}

/** Paragraphs sharing at least half their words are the same paragraph reworded. */
function similar(a: string, b: string): boolean {
  const wa = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const wb = b.toLowerCase().split(/\W+/).filter(Boolean);
  const shared = wb.filter((w) => wa.has(w)).length;
  return shared >= Math.max(1, Math.min(wa.size, wb.length) / 2);
}

/** One line of the original JD beside the rewrite: struck, with the reason in a word, when it was left out. */
export interface OriginalLine {
  text: string;
  /** Why it was left out ("Discriminatory", "Inflated", "Removed"); null when it stayed. */
  tag: string | null;
}

const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The original JD's lines for the review page (design P): a line is struck when a criterion drawn from it was left out
 * of the lock, or the rewrite removed it. Matching ignores case and punctuation; a line that matches nothing stays.
 */
export function originalLines(text: string, leftOut: { quote: string | null; tag: string }[]): OriginalLine[] {
  const out = leftOut.map((l) => ({ key: squash(l.quote ?? ''), tag: l.tag })).filter((l) => l.key.length >= 8);
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(#{1,3}|[-*•])\s+/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const key = squash(line);
      const hit = out.find((l) => key.includes(l.key) || (key.length >= 8 && l.key.includes(key)));
      return { text: line, tag: hit?.tag ?? null };
    });
}
