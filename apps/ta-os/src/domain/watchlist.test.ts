import { describe, expect, it } from 'vitest';
import type { WatchlistFlag } from '../data/types';
import { decisionProblem, interviewBlocker, parseHits, parseWatchlist, readWatchlist, splitRows } from './watchlist';

// The three sheets' headers as the TA team keeps them; every organisation below is invented.
const EMPLOYERS = [
  'Sr. No\tName of the establishment\tAlternate/Second name of company\tType( Company/Institution)\tAddress\tColour Code\tDNH Status\tTimestamp',
  'India Employer Watchlist',
  '1\tBrightpath Infosystems Pvt Ltd\tBrightpath Infosys; BP Infosystems\tCompany\tPlot 4, Pune\tRed\tYes\t2026-10-01',
  '2\t\t\tCompany\t\tAmber\tNo\t',
  '3\tQuorrafin Consulting\t-\tCompany\tNoida\tAmber\tNo\t2026-09-30',
].join('\n');

const UNIVERSITIES = [
  'India University Watchlist',
  'Sr. No,UNIVERSITY/INSTITUTION NAME,ALSO KNOWN AS,DETAILED ADDRESS/LOCATION,COLOUR CODE,DNH STATUS,TIMESTAMP',
  '1,"Northvale University of Science, and Technology",NUST,"Northvale, Some State",Red,Yes,2026-09-12',
].join('\r\n');

const USA = 'Company Name,Address,City,State\nQuorrafin Inc,1 Main St,Springfield,IL\n';

describe('reading a watchlist sheet', () => {
  it('reads the employer sheet pasted from Excel, setting aside the title and nameless rows', () => {
    const p = parseWatchlist(EMPLOYERS);
    expect(p.guess).toBe('India employer');
    expect(p.problem).toBeNull();
    expect(p.skipped).toBe(1);
    expect(p.entries.map((e) => e.name)).toEqual(['Brightpath Infosystems Pvt Ltd', 'Quorrafin Consulting']);
    expect(p.entries[0]).toMatchObject({ aliases: 'Brightpath Infosys; BP Infosystems', entryType: 'Company', colour: 'Red', dnh: 'Yes', listedAt: '2026-10-01', serial: '1' });
    expect(p.entries[1]!.aliases).toBeNull();
  });

  it('reads the university sheet as CSV with quoted commas and a title above the header', () => {
    const p = parseWatchlist(UNIVERSITIES);
    expect(p.guess).toBe('India university');
    expect(p.entries).toHaveLength(1);
    expect(p.entries[0]).toMatchObject({ name: 'Northvale University of Science, and Technology', aliases: 'NUST', address: 'Northvale, Some State', dnh: 'Yes' });
  });

  it('reads the USA sheet and guesses it from its city column', () => {
    const p = parseWatchlist(USA);
    expect(p.guess).toBe('USA company');
    expect(p.entries[0]).toMatchObject({ name: 'Quorrafin Inc', city: 'Springfield', state: 'IL', colour: null });
  });

  it('says what is wrong when there is no header or no rows', () => {
    expect(parseWatchlist('just some text\nmore').problem).toMatch(/Nothing to read/);
    expect(parseWatchlist('Company Name,City\n').problem).toMatch(/no entries/);
  });

  it('lets a person say which column is which when the header names are not known', () => {
    const rows = [
      ['Organisation', 'Town', 'Known as'],
      ['Quorrafin Inc', 'Springfield', 'QF'],
      ['', 'Pune', ''],
    ];
    const first = readWatchlist(rows);
    expect(first.problem).toMatch(/Choose below which column holds the name/);
    expect(first.header).toEqual(['Organisation', 'Town', 'Known as']);
    const mapped = readWatchlist(rows, { name: 0, city: 1, aliases: 2 });
    expect(mapped.problem).toBeNull();
    expect(mapped.entries).toEqual([expect.objectContaining({ name: 'Quorrafin Inc', city: 'Springfield', aliases: 'QF', state: null })]);
    expect(mapped.skipped).toBe(1);
  });

  it('shows the columns it found, and a changed mapping wins over the header names', () => {
    const found = parseWatchlist(USA);
    expect(found.mapping).toEqual({ name: 0, address: 1, city: 2, state: 3 });
    expect(parseWatchlist(USA, { name: 0, city: 3 }).entries[0]).toMatchObject({ name: 'Quorrafin Inc', city: 'IL', address: null });
  });

  it('splits CSV with doubled quotes and a byte order mark', () => {
    expect(splitRows('﻿a,"b ""x"", c",d')).toEqual([['a', 'b "x", c', 'd']]);
  });
});

describe('the check result', () => {
  it('reads the kernel hits column and tolerates rubbish', () => {
    const r = parseHits('{"entries":12,"hits":[{"entryId":"e1","list":"India employer","entry":"Brightpath","matched":"Brightpath Infosys","strength":"Match","line":"Dev, Brightpath Infosys","colour":"Red","dnh":"Yes"}]}');
    expect(r.entries).toBe(12);
    expect(r.hits[0]).toMatchObject({ list: 'India employer', strength: 'Match', line: 'Dev, Brightpath Infosys' });
    expect(parseHits('not json')).toEqual({ entries: null, hits: [] });
    expect(parseHits(null).hits).toEqual([]);
  });

  const flag = (over: Partial<WatchlistFlag>): WatchlistFlag => ({
    status: 'Match', hits: [], entries: 1, checkedAt: null, decision: null, reason: null, decidedBy: null, decidedAt: null, ...over,
  });

  it('keeps a hit out of Interview until a person clears it, as the kernel does', () => {
    expect(interviewBlocker(null)).toBeNull();
    expect(interviewBlocker(flag({ status: 'Clear' }))).toBeNull();
    expect(interviewBlocker(flag({ decision: 'Cleared' }))).toBeNull();
    expect(interviewBlocker(flag({ status: 'Possible match' }))).toMatch(/possible match/);
    expect(interviewBlocker(flag({ decision: 'Confirmed' }))).toMatch(/confirmed/);
  });

  it('needs a decision, and a reason to clear', () => {
    expect(decisionProblem(null, '')).toMatch(/Choose/);
    expect(decisionProblem('Cleared', '  ')).toMatch(/why/);
    expect(decisionProblem('Cleared', 'Different company in another city')).toBeNull();
    expect(decisionProblem('Confirmed', '')).toBeNull();
  });
});
