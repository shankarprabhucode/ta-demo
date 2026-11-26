import type { Rating } from '../data/types';

// Text rules from the component sheet: dates read "Nov 6, 4:17 PM", never an ISO timestamp.

const when = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const long = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Nov 6, 4:17 PM". */
export function formatWhen(iso: string | null | undefined): string {
  const d = parse(iso);
  return d ? when.format(d) : '';
}

/** "Nov 6". */
export function formatDay(iso: string | null | undefined): string {
  const d = parse(iso);
  return d ? day.format(d) : '';
}

/** "Mon, Nov 10", for due dates. */
export function formatDue(iso: string | null | undefined): string {
  const d = parse(iso);
  return d ? weekday.format(d) : '';
}

/** "Friday, Nov 6", for the dashboard header. */
export function formatToday(now: Date): string {
  return long.format(now);
}

/** Replaces ISO timestamps inside free text (the flows write them into Last run) with the readable form. */
export function readableTimes(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z/g, (iso) => formatWhen(iso));
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from `iso` to `now`; null when unknown. */
export function daysSince(iso: string | null | undefined, now: Date): number | null {
  const d = parse(iso);
  return d ? Math.max(0, Math.floor((now.getTime() - d.getTime()) / DAY)) : null;
}

/** Joins codes into "C-1004 to C-1008" when they run in sequence, else a comma list. */
export function codeList(codes: string[]): string {
  const sorted = [...codes].sort();
  if (sorted.length <= 2) return sorted.join(', ');
  const nums = sorted.map((c) => /^(.*?)(\d+)$/.exec(c));
  const run = nums.every((m, i) => m && m[1] === nums[0]![1] && Number(m[2]) === Number(nums[0]![2]) + i);
  return run ? `${sorted[0]} to ${sorted[sorted.length - 1]}` : sorted.join(', ');
}

/** The rating's word without its number: "Partly meets". */
export const RATING_WORD: Record<Rating, string> = { '1 Below bar': 'Below bar', '2 Partly meets': 'Partly meets', '3 Meets': 'Meets', '4 Exceeds': 'Exceeds' };

/** "Shankar Prabhu" → "SP"; one word gives its first two letters. */
export function initialsOf(name: string): string {
  const words = name.replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length === 1 ? words[0]!.slice(0, 2) : words[0]![0]! + words.at(-1)![0]!;
  return letters.toUpperCase();
}
