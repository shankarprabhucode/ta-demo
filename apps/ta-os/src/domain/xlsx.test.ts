import { strToU8, zipSync } from 'fflate';
import { JSDOM } from 'jsdom';
import { beforeAll, describe, expect, it } from 'vitest';
import { readWatchlist } from './watchlist';
import { readWorkbook } from './xlsx';

// The reader uses the browser's XML parser; this file runs outside a browser so the zip library sees plain byte arrays.
beforeAll(() => {
  globalThis.DOMParser = new JSDOM('').window.DOMParser;
});

// A workbook as Excel writes it, cut down to what is read; every organisation is invented.
function workbook(sheets: Record<string, string>, shared: string[] = []): Uint8Array {
  const names = Object.keys(sheets);
  const files: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(
      `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
        .map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join('')}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ),
    'xl/sharedStrings.xml': strToU8(`<sst>${shared.map((s) => `<si><t>${s}</t></si>`).join('')}</sst>`),
    // Style 0 is General; style 1 is the built-in short date; style 2 is a custom date and time.
    'xl/styles.xml': strToU8(
      '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    ),
  };
  names.forEach((n, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`<worksheet><sheetData>${sheets[n]}</sheetData></worksheet>`)));
  return zipSync(files);
}

describe('reading an Excel workbook', () => {
  const shared = ['Company Name', 'City', 'Listed on', 'Quorrafin Inc', 'Springfield', 'Brightpath Infosystems', 'Pune'];
  const sheet =
    '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2" s="1"><v>46295</v></c></row>' +
    // Row 3 is missing, and B is empty in row 4.
    '<row r="4"><c r="A4" t="s"><v>5</v></c><c r="C4" s="2"><v>46295.75</v></c></row>';

  it('reads each sheet as rows of text, with gaps kept and dates as a person reads them', () => {
    const sheets = readWorkbook(workbook({ USA: sheet, Notes: '<row r="1"><c r="A1" t="inlineStr"><is><t>hello</t></is></c><c r="B1"><v>3.0000000000000004</v></c></row>' }, shared));
    expect(sheets.map((s) => s.name)).toEqual(['USA', 'Notes']);
    expect(sheets[0]!.rows).toEqual([
      ['Company Name', 'City', 'Listed on'],
      ['Quorrafin Inc', 'Springfield', '2026-09-30'],
      [],
      ['Brightpath Infosystems', '', '2026-09-30 18:00'],
    ]);
    expect(sheets[1]!.rows).toEqual([['hello', '3']]);
  });

  it('gives rows the watchlist reader takes as they are', () => {
    const p = readWatchlist(readWorkbook(workbook({ USA: sheet }, shared))[0]!.rows);
    expect(p.problem).toBeNull();
    expect(p.entries.map((e) => [e.name, e.city, e.listedAt])).toEqual([
      ['Quorrafin Inc', 'Springfield', '2026-09-30'],
      ['Brightpath Infosystems', null, '2026-09-30 18:00'],
    ]);
  });

  it('says so when the file is not a workbook', () => {
    expect(() => readWorkbook(strToU8('Company Name,City\n'))).toThrow(/could not be read as an Excel workbook/);
    expect(() => readWorkbook(zipSync({ 'hello.txt': strToU8('x') }))).toThrow(/not an Excel workbook/);
  });
});
