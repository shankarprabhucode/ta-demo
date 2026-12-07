import { strFromU8, unzipSync } from 'fflate';

/**
 * Reads an Excel workbook (.xlsx) in the browser, for the watchlist import (ADR 0012): each sheet as rows of cell text,
 * as a person sees them. A workbook is a zip of XML; nothing leaves the browser. Dates come out as yyyy-mm-dd (with the
 * time when the cell has one); formulas give their last calculated value. The older .xls format is not read.
 */
export interface Sheet {
  name: string;
  rows: string[][];
}

// Excel's own date and time formats; a custom format is a date when its code has day, month, year or hour letters.
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);

export function readWorkbook(bytes: Uint8Array): Sheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error('This file could not be read as an Excel workbook. Save it as .xlsx (not .xls) and try again.');
  }
  const xml = (path: string): Document | null => {
    const file = files[path];
    return file ? new DOMParser().parseFromString(strFromU8(file), 'application/xml') : null;
  };
  const workbook = xml('xl/workbook.xml');
  if (!workbook) throw new Error('This file is not an Excel workbook (.xlsx).');

  const targets = new Map<string, string>();
  for (const rel of all(xml('xl/_rels/workbook.xml.rels'), 'Relationship')) {
    const target = rel.getAttribute('Target') ?? '';
    targets.set(rel.getAttribute('Id') ?? '', target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const shared = all(xml('xl/sharedStrings.xml'), 'si').map(text);
  const dates = dateStyles(xml('xl/styles.xml'));

  const sheets: Sheet[] = [];
  for (const s of all(workbook, 'sheet')) {
    const id = s.getAttribute('r:id') ?? s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? '';
    const doc = xml(targets.get(id) ?? '');
    if (!doc) continue;
    const rows: string[][] = [];
    for (const r of all(doc, 'row')) {
      const row: string[] = [];
      let next = 0;
      for (const c of all(r, 'c')) {
        const ref = c.getAttribute('r');
        const at = ref ? columnOf(ref) : next;
        next = at + 1;
        const value = cellText(c, shared, dates);
        if (value !== '') row[at] = value;
      }
      // A row number can skip ahead of the rows written so far; the gaps are empty rows.
      const index = Number(r.getAttribute('r') ?? rows.length + 1) - 1;
      while (rows.length < index) rows.push([]);
      rows.push(Array.from(row, (v) => v ?? ''));
    }
    sheets.push({ name: s.getAttribute('name') ?? `Sheet ${sheets.length + 1}`, rows });
  }
  if (sheets.length === 0) throw new Error('This workbook has no sheets to read.');
  return sheets;
}

function all(node: Document | Element | null, tag: string): Element[] {
  return node ? Array.from(node.getElementsByTagName(tag)) : [];
}

/** The text of a shared string or inline string: its runs joined, phonetic hints left out. */
function text(node: Element): string {
  return all(node, 't')
    .filter((t) => t.parentElement?.tagName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('');
}

function cellText(c: Element, shared: string[], dates: Set<number>): string {
  const type = c.getAttribute('t');
  if (type === 'inlineStr') return text(c).trim();
  const v = all(c, 'v')[0]?.textContent ?? '';
  if (v === '') return '';
  if (type === 's') return (shared[Number(v)] ?? '').trim();
  if (type === 'b') return v === '1' ? 'TRUE' : 'FALSE';
  if (type === 'str' || type === 'e' || type === 'd') return v.trim();
  const n = Number(v);
  if (Number.isFinite(n) && dates.has(Number(c.getAttribute('s') ?? -1))) return dateText(n);
  // 3.0000000000000004 is how a sheet stores 3 after arithmetic; show the number a person sees.
  return Number.isFinite(n) ? String(Number(n.toPrecision(15))) : v;
}

/** The cell styles (by index) whose number format shows a date or a time. */
function dateStyles(styles: Document | null): Set<number> {
  const custom = new Map<number, string>();
  for (const f of all(styles, 'numFmt')) custom.set(Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') ?? '');
  const out = new Set<number>();
  const cellXfs = all(styles, 'cellXfs')[0];
  all(cellXfs ?? null, 'xf').forEach((xf, i) => {
    const id = Number(xf.getAttribute('numFmtId') ?? 0);
    const code = custom.get(id);
    // Quoted text and colour or locale tags in a format code are not date letters.
    if (code !== undefined ? /[dmyh]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]/g, '')) : DATE_FORMATS.has(id)) out.add(i);
  });
  return out;
}

/** Excel's day count (1 = 1 January 1900, with its phantom 29 February 1900) as yyyy-mm-dd, plus hh:mm when there is a time. */
function dateText(serial: number): string {
  const ms = Math.round((serial - 25569) * 86_400_000);
  const iso = new Date(ms).toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** "C7" -> 2. */
function columnOf(ref: string): number {
  let n = 0;
  for (const ch of ref) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    n = n * 26 + (code - 64);
  }
  return n - 1;
}
