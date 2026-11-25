import type { NewWatchlistEntry, WatchlistFlag, WatchlistHit, WatchlistName } from '../data/types';
import { WATCHLISTS } from '../data/types';

/**
 * The employer and university watchlists (ADR 0012). The TA team keeps them in Excel; here a sheet is pasted (tab
 * separated, as Excel copies) or uploaded as CSV, its header row is found by its column names, and each row becomes an
 * entry. The kernel checks every redacted resume against the entries; this file only reads the lists and the result.
 */

type Field = keyof Omit<NewWatchlistEntry, 'list'>;

// Header cells, lower case with spaces squeezed, as the three sheets name them (and close variants).
const HEADERS: [Field, RegExp][] = [
  ['serial', /^(sr\.? ?no\.?|s\.? ?no\.?|serial( no\.?)?|#)$/],
  ['aliases', /(alternate|second name|also known as|aka|other names?|alias)/],
  ['name', /(name of the establishment|university\/institution name|institution name|university name|company name|employer name|establishment|^name$)/],
  ['entryType', /^type\b/],
  ['address', /(detailed address|address)/],
  ['city', /^city$/],
  ['state', /^state$/],
  ['colour', /^colou?r( code)?$/],
  ['dnh', /^dnh( status)?$/],
  ['listedAt', /^(timestamp|time stamp|date added|listed (at|on))$/],
];

export interface ParsedWatchlist {
  /** The list the header or a title row points to; null when the person must choose. */
  guess: WatchlistName | null;
  entries: Omit<NewWatchlistEntry, 'list'>[];
  /** Rows after the header with no name, set aside. */
  skipped: number;
  problem: string | null;
}

/** Reads one pasted or uploaded sheet. */
export function parseWatchlist(text: string): ParsedWatchlist {
  const rows = splitRows(text);
  const headerAt = rows.findIndex((r) => columns(r).name !== undefined);
  if (headerAt < 0) {
    return { guess: guessList(rows, null), entries: [], skipped: 0, problem: 'No header row found: the sheet needs a name column, such as "Name of the establishment", "University/Institution name" or "Company name".' };
  }
  const cols = columns(rows[headerAt]!);
  const entries: Omit<NewWatchlistEntry, 'list'>[] = [];
  let skipped = 0;
  for (const row of rows.slice(headerAt + 1)) {
    if (row.every((c) => !c.trim())) continue;
    // A title row ("India University Watchlist") or a repeated header sits on its own.
    if (row.filter((c) => c.trim()).length === 1 && /watch ?list/i.test(row.join(' '))) continue;
    if (columns(row).name !== undefined) continue;
    const cell = (f: Field) => {
      const i = cols[f];
      const v = i === undefined ? '' : (row[i] ?? '').trim();
      return v === '' || v === '-' ? null : v;
    };
    const name = cell('name');
    if (!name) {
      skipped++;
      continue;
    }
    entries.push({
      name,
      aliases: cell('aliases'),
      entryType: cell('entryType'),
      address: cell('address'),
      city: cell('city'),
      state: cell('state'),
      colour: cell('colour'),
      dnh: cell('dnh'),
      listedAt: cell('listedAt'),
      serial: cell('serial'),
    });
  }
  return { guess: guessList(rows, cols), entries, skipped, problem: entries.length === 0 ? 'The sheet has a header row but no entries under it.' : null };
}

function guessList(rows: string[][], cols: Partial<Record<Field, number>> | null): WatchlistName | null {
  const all = rows.map((r) => r.join(' ')).join('\n').toLowerCase();
  if (/india university watch ?list/.test(all)) return 'India university';
  if (/india employer watch ?list/.test(all)) return 'India employer';
  if (/usa? (company )?watch ?list/.test(all)) return 'USA company';
  if (!cols) return null;
  const header = rows.find((r) => columns(r).name !== undefined)?.map(norm).join('|') ?? '';
  if (/university|institution name/.test(header) && !/establishment/.test(header)) return 'India university';
  if (/establishment/.test(header)) return 'India employer';
  if (/company name/.test(header) && cols.city !== undefined) return 'USA company';
  return null;
}

function columns(row: string[]): Partial<Record<Field, number>> {
  const found: Partial<Record<Field, number>> = {};
  row.forEach((cell, i) => {
    const c = norm(cell);
    if (!c) return;
    const hit = HEADERS.find(([field, re]) => found[field] === undefined && re.test(c));
    if (hit) found[hit[0]] = i;
  });
  return found;
}

function norm(cell: string): string {
  return cell.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Tab separated when any line has a tab (Excel's copy); otherwise CSV with quoted fields. */
export function splitRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (clean.includes('\t')) return clean.split('\n').map((l) => l.split('\t'));
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

/** The kernel's Watchlist hits column: {"entries": n, "hits": [...]}; anything unreadable is no hits. */
export function parseHits(json: string | null | undefined): { entries: number | null; hits: WatchlistHit[] } {
  if (!json) return { entries: null, hits: [] };
  try {
    const doc = JSON.parse(json) as { entries?: number; hits?: Partial<WatchlistHit>[] };
    const hits = (doc.hits ?? []).map((h) => ({
      entryId: h.entryId ?? '',
      list: (WATCHLISTS as readonly string[]).includes(h.list ?? '') ? (h.list as WatchlistName) : null,
      entry: h.entry ?? '',
      matched: h.matched ?? '',
      strength: h.strength === 'Match' ? ('Match' as const) : ('Possible match' as const),
      line: h.line ?? '',
      colour: h.colour ?? null,
      dnh: h.dnh ?? null,
    }));
    return { entries: typeof doc.entries === 'number' ? doc.entries : null, hits };
  } catch {
    return { entries: null, hits: [] };
  }
}

/** Mirrors Watchlist.CheckMoveToInterview: why Interview waits, or null. */
export function interviewBlocker(flag: WatchlistFlag | null): string | null {
  if (!flag || (flag.status !== 'Match' && flag.status !== 'Possible match')) return null;
  if (flag.decision === 'Confirmed') return 'The watchlist hit is confirmed: clear it, with the reason, before moving the candidate to Interview.';
  if (flag.decision !== 'Cleared') return `The candidate has a watchlist ${flag.status.toLowerCase()}: review it and record a decision first.`;
  return null;
}

/** Mirrors Watchlist.CheckDecision, so the dialog says what is missing before the kernel refuses. */
export function decisionProblem(decision: string | null, reason: string): string | null {
  if (decision !== 'Cleared' && decision !== 'Confirmed') return 'Choose Cleared or Confirmed.';
  if (decision === 'Cleared' && !reason.trim()) return 'Say why the hit is cleared, for example that it is a different organisation.';
  return null;
}

/** A red or "Yes" DNH entry reads as the strongest hit; shown first. */
export function severe(hit: WatchlistHit): boolean {
  return /^red$/i.test(hit.colour ?? '') || /^(yes|y|dnh)$/i.test(hit.dnh ?? '');
}
