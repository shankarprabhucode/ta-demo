import type { NewWatchlistEntry, WatchlistFlag, WatchlistHit, WatchlistName } from '../data/types';
import { WATCHLISTS } from '../data/types';

/**
 * The employer and university watchlists (ADR 0012). The TA team keeps them in Excel; here a sheet is pasted (tab
 * separated, as Excel copies) or uploaded as an Excel workbook or CSV, its header row is found by its column names (a
 * person can change which column is which), and each row becomes an entry. The kernel checks every redacted resume
 * against the entries; this file only reads the lists and the result.
 */

export type WatchlistField = keyof Omit<NewWatchlistEntry, 'list'>;
type Field = WatchlistField;

/** The fields of an entry, in the order the mapping shows them, with the words a person sees. Name is the only one needed. */
export const WATCHLIST_FIELDS: readonly [Field, string][] = [
  ['name', 'Name'],
  ['aliases', 'Also known as'],
  ['entryType', 'Type'],
  ['address', 'Address'],
  ['city', 'City'],
  ['state', 'State'],
  ['colour', 'Colour code'],
  ['dnh', 'DNH status'],
  ['listedAt', 'Listed on'],
  ['serial', 'Serial number'],
];

/** Which column of the sheet each field is read from; a field left out is not in the sheet. */
export type ColumnMapping = Partial<Record<Field, number>>;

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
  /** The header row's cells, for the person to map; empty when the sheet has no row to use as one. */
  header: string[];
  /** The columns in use: found from the header's names, or as the person set them. */
  mapping: ColumnMapping;
}

/** Reads one pasted or uploaded sheet of text. */
export function parseWatchlist(text: string, mapping?: ColumnMapping): ParsedWatchlist {
  return readWatchlist(splitRows(text), mapping);
}

/**
 * Reads the rows of one sheet. The header row is found by its column names; when none of them is a name column, the
 * first row with two or more cells stands in as the header, so a person can say which column is which (`mapping`).
 */
export function readWatchlist(rows: string[][], mapping?: ColumnMapping): ParsedWatchlist {
  const found = rows.findIndex((r) => columns(r).name !== undefined);
  const headerAt = found >= 0 ? found : rows.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
  if (headerAt < 0) {
    return { guess: guessList(rows, null), entries: [], skipped: 0, header: [], mapping: {}, problem: 'Nothing to read: the sheet needs a header row and the entries under it.' };
  }
  const header = rows[headerAt]!.map((c) => c.trim());
  const cols = mapping ?? columns(rows[headerAt]!);
  if (cols.name === undefined) {
    return {
      guess: guessList(rows, null),
      entries: [],
      skipped: 0,
      header,
      mapping: cols,
      problem: 'No name column found. Choose below which column holds the name.',
    };
  }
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
  return {
    guess: guessList(rows, columns(rows[headerAt]!)),
    entries,
    skipped,
    header,
    mapping: cols,
    problem: entries.length === 0 ? 'The sheet has a header row but no entries under it.' : null,
  };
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
