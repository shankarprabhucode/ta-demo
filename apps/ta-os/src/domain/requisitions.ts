import type { HomeData, JdSource, RequisitionInput } from '../data/types';
import { pendingDecisions, type PendingDecision } from './home';

export type ListFilter = 'Open' | 'All' | 'Closed';

export interface RequisitionListRow {
  id: string;
  code: string;
  name: string;
  status: string | null;
  levelLocation: string;
  hiringManager: string | null;
  recruiter: string | null;
  applications: number;
  inInterview: number;
  /** The same rules as Home and the agent's pending-decisions tool. */
  waiting: PendingDecision[];
  openedAt: string | null;
}

export function listRows(homes: HomeData[]): RequisitionListRow[] {
  return homes.map((h) => {
    const r = h.requisition;
    const name = (id: string | null) => (id && h.users[id]) || null;
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      status: r.status,
      levelLocation: [gradeLabel(r.level), r.location].filter(Boolean).join(' · '),
      hiringManager: name(r.hiringManagerId),
      recruiter: name(r.recruiterId),
      applications: h.applications.length,
      inInterview: h.applications.filter((c) => c.queue === 'Interview').length,
      waiting: pendingDecisions(h),
      openedAt: r.openedAt,
    };
  });
}

/** Open means not Closed. Search matches code or title. Newest requisition (highest code) first, never ranked otherwise. */
export function filterRows(rows: RequisitionListRow[], filter: ListFilter, search: string): RequisitionListRow[] {
  const q = search.trim().toLowerCase();
  return rows
    .filter((r) => (filter === 'All' ? true : filter === 'Closed' ? r.status === 'Closed' : r.status !== 'Closed'))
    .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
    .sort((a, b) => b.code.localeCompare(a.code, undefined, { numeric: true }));
}

/** A grade band: a letter from A to F, with a sub-level number where the band has them (B1, C2). */
const GRADE = /^[A-F][0-9]?$/;

/** The grade as shown beside the location. A value from before grades (Senior) shows as it is. */
export function gradeLabel(level: string | null | undefined): string | null {
  const g = (level ?? '').trim();
  if (!g) return null;
  return GRADE.test(g) ? `Grade ${g}` : g;
}

/** Role title and location are required: the market brief looks data up by them. Grade is optional. Returns what is missing. */
export type { RequisitionInput };

export function requisitionProblems(input: RequisitionInput, jd?: JdDraft): string[] {
  const problems: string[] = [];
  if (!input.name.trim()) problems.push('Role title is required.');
  if (!input.location.trim()) problems.push('Location is required.');
  if (!input.hiringManagerId) problems.push('Choose the hiring manager.');
  if (!input.recruiterId) problems.push('Choose the recruiter.');
  if ((input.atsId ?? '').trim().length > 50) problems.push('ATS requisition ID is at most 50 characters.');
  if (input.name.length > 200) problems.push('Role title is at most 200 characters.');
  if (input.level.trim() && !GRADE.test(input.level.trim())) problems.push('Grade is a letter from A to F, with a sub-level number if it has one, e.g. B2.');
  if (input.location.length > 100) problems.push('Location is at most 100 characters.');
  if ((input.postingTitle ?? '').length > 200) problems.push('Posting title is at most 200 characters.');
  if (jd) problems.push(...jdProblems(jd));
  return problems;
}

/**
 * Files TA - Auto read JD file can read: the formats AI Builder text recognition takes. A .txt file is read in the
 * browser into the pasted text instead. Word is not one of them: save it as PDF.
 */
/** A further hiring manager or recruiter chosen when the requisition is opened; they join the hiring team (ADR 0006). */
export interface TeamPick {
  userId: string;
  role: 'Hiring manager' | 'Recruiter';
}

/** The first person chosen is the primary; the rest, without repeats or gaps, join the hiring team in that role. */
export function teamPicks(role: TeamPick['role'], chosen: (string | null)[]): TeamPick[] {
  const [primary, ...rest] = chosen;
  return [...new Set(rest.filter((id): id is string => !!id && id !== primary))].map((userId) => ({ userId, role }));
}

export const JD_FILE_TYPES = '.pdf,.png,.jpg,.jpeg,.bmp,.txt';
/** Text recognition's limit (the Source file column holds 32 MB). */
export const JD_FILE_MAX_BYTES = 20 * 1024 * 1024;

/** The job description as the person gives it: pasted text, or a file to upload. */
export type JdDraft = { kind: 'text'; text: string } | { kind: 'file'; file: File | null };

export function jdProblems(jd: JdDraft): string[] {
  if (jd.kind === 'text') {
    if (!jd.text.trim()) return ['Paste the job description.'];
    return jd.text.length > 100000 ? ['The job description is at most 100,000 characters.'] : [];
  }
  if (!jd.file) return ['Choose the job description file.'];
  if (!/\.(pdf|png|jpe?g|bmp)$/i.test(jd.file.name)) return ['The file must be a PDF or an image (PNG, JPG or BMP). Save a Word file as PDF first.'];
  if (jd.file.size > JD_FILE_MAX_BYTES) return ['The file is over 20 MB. Save a smaller PDF, or paste the text.'];
  if (jd.file.size === 0) return ['The file is empty.'];
  return [];
}

/** Only a Draft requisition can be deleted: it removes the whole case file. After Draft, close it instead. */
export function deleteBlocker(status: string | null): string | null {
  return status === 'Draft' || status === null ? null : `This requisition is in ${status}. Only a Draft requisition can be deleted; close it instead, which keeps its history.`;
}

/** A draft that passed jdProblems, as the data layer takes it. */
export const toSource = (d: JdDraft): JdSource => (d.kind === 'text' ? d : { kind: 'file', file: d.file! });
