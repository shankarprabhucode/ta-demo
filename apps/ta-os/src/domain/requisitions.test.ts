import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { deleteBlocker, filterRows, gradeLabel, jdProblems, listRows, requisitionProblems, teamPicks } from './requisitions';

const home = (code: string, status: HomeData['requisition']['status'], over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: code,
    code,
    name: code === 'REQ-1000' ? 'Senior data engineer' : 'Platform engineer',
    status,
    level: 'C1',
    location: 'Toronto',
    hiringManagerId: 'hm',
    recruiterId: null,
    ownerId: 'hm',
    openedAt: null,
    requestedAction: null,
    lastRun: null,
    rowVersion: null,
  },
  jd: null,
  criteria: null,
  brief: null,
  kit: null,
  applications: [],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: { hm: 'HR Manager 1' },
  ...over,
});

describe('listRows', () => {
  it('counts candidates and lists what waits on people with the shared rules', () => {
    const [row] = listRows([
      home('REQ-1000', 'Interviewing', {
        criteria: { id: 'cv', table: 'ta_criteriaversion', version: 2, status: 'Proposed', decidedAt: null, decidedById: null },
        applications: [
          { id: 'c1', candidateId: null, code: 'C-0001', queue: 'Interview' },
          { id: 'c2', candidateId: null, code: 'C-0002', queue: 'Mixed' },
        ],
      }),
    ]);
    expect(row).toMatchObject({ applications: 2, inInterview: 1, levelLocation: 'Grade C1 · Toronto', hiringManager: 'HR Manager 1', recruiter: null });
    expect(row.waiting.map((w) => w.text)).toEqual([
      'Review and lock criteria v2',
      'Move to interview or hold: C-0002',
      'Record the outcome once scorecards are in: C-0001',
    ]);
  });
});

describe('filterRows', () => {
  const rows = listRows([home('REQ-999', 'Closed'), home('REQ-1000', 'Interviewing'), home('REQ-1001', 'Draft')]);

  it('shows open requisitions newest first by default', () => {
    expect(filterRows(rows, 'Open', '').map((r) => r.code)).toEqual(['REQ-1001', 'REQ-1000']);
  });

  it('filters closed and all, and searches code or title', () => {
    expect(filterRows(rows, 'Closed', '').map((r) => r.code)).toEqual(['REQ-999']);
    expect(filterRows(rows, 'All', '').map((r) => r.code)).toEqual(['REQ-1001', 'REQ-1000', 'REQ-999']);
    expect(filterRows(rows, 'All', 'data eng').map((r) => r.code)).toEqual(['REQ-1000']);
    expect(filterRows(rows, 'Open', '1001').map((r) => r.code)).toEqual(['REQ-1001']);
  });
});

describe('requisition details', () => {
  const ok = { name: 'Data engineer', level: 'C1', location: 'Toronto', hiringManagerId: 'hm', recruiterId: 'rec' };

  it('needs a role title, location and both people, and a JD when opening; grade and the ATS requisition ID are optional', () => {
    expect(requisitionProblems(ok)).toEqual([]);
    expect(requisitionProblems(ok, { kind: 'text', text: 'Synthetic JD' })).toEqual([]);
    expect(requisitionProblems({ ...ok, name: ' ', level: '', location: '' })).toEqual(['Role title is required.', 'Location is required.']);
    expect(requisitionProblems({ ...ok, level: '', location: 'Toronto, Pune', atsId: '20415' })).toEqual([]);
    // A grade is a band from A to F, alone or with its sub-level.
    for (const level of ['A', 'F', 'B2']) expect(requisitionProblems({ ...ok, level })).toEqual([]);
    for (const level of ['G', 'Senior', 'B12', '2B']) expect(requisitionProblems({ ...ok, level })).toEqual(['Grade is a letter from A to F, with a sub-level number if it has one, e.g. B2.']);
    expect(gradeLabel('B2')).toBe('Grade B2');
    expect(gradeLabel('Senior')).toBe('Senior');
    expect(gradeLabel(' ')).toBeNull();
    expect(requisitionProblems({ ...ok, atsId: '9'.repeat(51) })).toEqual(['ATS requisition ID is at most 50 characters.']);
    // The first person chosen is the primary; the others join the hiring team once, with no gaps.
    expect(teamPicks('Hiring manager', ['hm'])).toEqual([]);
    expect(teamPicks('Recruiter', ['rec', null, 'r2', 'r2', 'rec'])).toEqual([{ userId: 'r2', role: 'Recruiter' }]);
    expect(requisitionProblems(ok, { kind: 'text', text: '  ' })).toEqual(['Paste the job description.']);
    expect(requisitionProblems({ ...ok, hiringManagerId: null, recruiterId: null })).toEqual(['Choose the hiring manager.', 'Choose the recruiter.']);
  });

  it('takes the JD pasted, or as a PDF or image file text recognition can read', () => {
    const file = (name: string, size = 10) => new File(['x'.repeat(size)], name);
    expect(jdProblems({ kind: 'text', text: 'x'.repeat(100001) })).toEqual(['The job description is at most 100,000 characters.']);
    expect(jdProblems({ kind: 'file', file: null })).toEqual(['Choose the job description file.']);
    expect(jdProblems({ kind: 'file', file: file('jd.pdf') })).toEqual([]);
    expect(jdProblems({ kind: 'file', file: file('JD.JPEG') })).toEqual([]);
    expect(jdProblems({ kind: 'file', file: file('jd.docx') })[0]).toMatch(/Save a Word file as PDF/);
    expect(jdProblems({ kind: 'file', file: file('jd.pdf', 0) })).toEqual(['The file is empty.']);
    expect(jdProblems({ kind: 'file', file: { name: 'big.pdf', size: 21 * 1024 * 1024 } as File })[0]).toMatch(/over 20 MB/);
  });

  it('deletes only a Draft requisition', () => {
    expect(deleteBlocker('Draft')).toBeNull();
    expect(deleteBlocker('Screening')).toMatch(/Only a Draft requisition can be deleted/);
  });
});
