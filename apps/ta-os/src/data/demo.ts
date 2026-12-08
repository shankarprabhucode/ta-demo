import { createFakeData } from './fake';
import type { BoardData, BriefContent, CriterionDetail, HomeData, InboxMessage, JdVersionRow, LogRow, TaOsData, WatchlistEntryRow } from './types';

/**
 * Demonstration data for `VITE_FAKE_DATA=demo npm run dev` and for the presentation screenshots (docs/demo/screenshots).
 * It is the fake data source with its answers dressed for showing: invented people by first name and initial, no
 * "(synthetic)" beside every title, and dates moved to the days before today. Everything is still invented (CLAUDE.md
 * rule 1) and nothing here runs inside Power Apps.
 */

// The fake's people, as they are shown. First name and an initial: nobody's full name.
const PEOPLE: [string, string][] = [
  ['HR Manager 1', 'Anika R.'],
  ['HR Manager 2', 'Vikram N.'],
  ['Recruiter 1', 'Rohan S.'],
  ['Recruiter 2', 'Leela M.'],
  ['Panel 1', 'Dev P.'],
  ['Panel 2', 'Sara K.'],
  ['TA Lead 1', 'Kiran T.'],
];

const WORDS: [RegExp, string][] = [
  [/ \(synthetic job description\)/g, ''],
  [/ \(synthetic\)/g, ''],
  ...PEOPLE.map(([from, to]): [RegExp, string] => [new RegExp(`\\b${from}\\b`, 'g'), to]),
  [/Synthetic Applicant (\d+)/g, 'Applicant $1'],
  [/recruiter1@demo\.test/g, 'careers@gtaos.example'],
  [/hr\.manager1@demo\.test/g, 'anika@gtaos.example'],
];

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
// The fake's fixed dates end on this day; they are shown as if it were yesterday.
const FAKE_TODAY = Date.parse('2026-11-21T12:00:00Z');

function dress(value: unknown, shiftMs: number): unknown {
  if (typeof value === 'string') {
    if (shiftMs && TIMESTAMP.test(value)) {
      const at = Date.parse(value);
      return Number.isNaN(at) ? value : new Date(at + shiftMs).toISOString();
    }
    return WORDS.reduce((text, [from, to]) => text.replace(from, to), value);
  }
  if (Array.isArray(value)) return value.map((v) => dress(v, shiftMs));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, dress(v, shiftMs)]));
  }
  return value;
}

// These already give times around today; the rest use the fake's fixed dates.
const AROUND_TODAY = new Set(['loadAllRequisitions', 'listCalendarEvents', 'listInterviews', 'listMyInterviews', 'listTasks', 'listAllMyScorecards', 'loadHome', 'loadBrief', 'loadBoard', 'loadResume', 'listInboxMessages', 'listInboxSources']);

const ago = (days: number, hours = 0) => new Date(Date.now() - (days * 24 + hours) * 60 * 60 * 1000).toISOString();

// REQ-0001 Platform Engineer, told in full: the job description as it came, what the AI drew from it, the evidence it
// found for each candidate, and the market it researched. The ids are the fake's, so every page agrees.
const JD = [
  'Platform Engineer',
  'Location: Toronto (hybrid, 3 days in office). Employment type: Full time.',
  '',
  'About the role',
  'You will run the platform our customer-facing services depend on: the Kubernetes clusters, the pipelines that ship to them and the monitoring that tells us when something is wrong.',
  '',
  'Responsibilities',
  '- Run production Kubernetes clusters for our customer-facing services.',
  '- Manage infrastructure as code with Terraform across all environments.',
  '- Build and maintain CI/CD pipelines for platform and product teams.',
  '- Own monitoring and alerting with Prometheus and Grafana.',
  '- Take part in the on-call rotation and lead incident reviews.',
  '',
  'Requirements',
  '- 4 to 7 years running production infrastructure.',
  '- Production Kubernetes, including upgrades and capacity planning.',
  '- Terraform for real environments, with modules you wrote yourself.',
  '- CI/CD with GitHub Actions or Azure DevOps.',
  '- Monitoring and alerting in production.',
  '- Experience writing services in Go is a plus.',
  '- Experience reducing cloud cost is a plus.',
  '- You must be a young, energetic digital native.',
  '',
  'We are an equal opportunity employer.',
];
const AGE_LINE = '- You must be a young, energetic digital native.';
const jdText = JD.join('\n');
const jdRewrite = JD.filter((line) => line !== AGE_LINE).join('\n');

const criterion = (id: string, ordinal: number, text: string, mustHave: boolean, definition: string, evidenceRule: string, sourceQuote: string): CriterionDetail => ({
  id, ordinal, text, mustHave, definition, evidenceRule, sourceQuote, flag: 'None', flagReason: null, includedInLock: true, rowVersion: '1',
});
const CRITERIA: CriterionDetail[] = [
  criterion('k1', 1, 'Runs production Kubernetes clusters', true, 'Has operated Kubernetes in production, including upgrades.', 'Names production clusters they ran and what they did on them.', '- Production Kubernetes, including upgrades and capacity planning.'),
  criterion('k2', 2, 'Infrastructure as code with Terraform', true, 'Writes and maintains Terraform for real environments.', 'Terraform used for live environments, with modules of their own.', '- Terraform for real environments, with modules you wrote yourself.'),
  criterion('k5', 3, 'CI/CD pipelines with GitHub Actions or Azure DevOps', true, 'Builds and maintains delivery pipelines other teams use.', 'Names the pipelines built and the tool used.', '- CI/CD with GitHub Actions or Azure DevOps.'),
  criterion('k6', 4, 'Monitoring and alerting in production', true, 'Sets up and runs monitoring that people act on.', 'Names the tools and what was monitored or alerted on.', '- Monitoring and alerting in production.'),
  criterion('k7', 5, '4 to 7 years running production infrastructure', true, 'Years of hands-on production infrastructure work.', 'Roles and dates that add up to the range.', '- 4 to 7 years running production infrastructure.'),
  criterion('k3', 6, 'Writes services in Go', false, 'Has written services in Go.', 'Names a service written in Go.', '- Experience writing services in Go is a plus.'),
  criterion('k8', 7, 'Has reduced cloud cost', false, 'Has done work that lowered a cloud bill.', 'Names what was changed and the saving.', '- Experience reducing cloud cost is a plus.'),
  {
    ...criterion('k4', 8, 'Age-related preference stated in the JD', true, 'Must not be assessed.', 'Must not be assessed.', '- You must be a'),
    flag: 'Discriminatory',
    flagReason: 'Age: asks for a young candidate. Not job-related and not testable.',
    includedInLock: false,
  },
];

type Verdict = BoardData['items'][number]['verdict'];
const found = (evidenceVersionId: string, rows: [string, Verdict, string, boolean?, string?][]): BoardData['items'] =>
  rows.map(([criterionId, verdict, quote, quoteVerified = true, rationale = null as unknown as string], i) => ({
    id: `${evidenceVersionId}-${i + 1}`, evidenceVersionId, criterionId, verdict, quote, quoteVerified, rationale: rationale ?? null,
  }));
const EVIDENCE: Record<string, { reason: string; queue: BoardData['applications'][number]['queue']; items: BoardData['items'] }> = {
  c1: {
    reason: 'Every must-have is Met',
    queue: 'Strong evidence',
    items: found('e1', [
      ['k1', 'Met', 'Operated 12 production Kubernetes clusters across three regions and led two version upgrades'],
      ['k2', 'Met', 'Wrote the Terraform modules used by all environments, from networking to node pools'],
      ['k5', 'Met', 'Built the GitHub Actions pipelines that 14 product teams deploy with'],
      ['k6', 'Met', 'Set up Prometheus and Grafana alerting; cut pages outside working hours by half'],
      ['k7', 'Met', 'Platform engineer, [ORG_1], 2020 to now; site reliability engineer, [ORG_2], 2018 to 2020'],
      ['k3', 'Met', 'Wrote the cluster autoscaling controller in Go'],
    ]),
  },
  c2: {
    reason: 'No must-have is Unclear, at least one is Partly met',
    queue: 'Mixed',
    items: found('e2', [
      ['k1', 'Met', 'Ran Kubernetes in production for [ORG_1], eight clusters on AKS'],
      ['k2', 'Partly met', 'Maintained Terraform for the staging environment', true, 'Terraform for one environment; no modules of their own named'],
      ['k5', 'Met', 'Moved the release pipelines from Jenkins to Azure DevOps'],
      ['k6', 'Partly met', 'Used Grafana dashboards during incidents', true, 'Used the dashboards; does not say they set up monitoring or alerts'],
      ['k7', 'Met', 'DevOps engineer, [ORG_1], 2021 to now; systems engineer, [ORG_2], 2019 to 2021'],
    ]),
  },
  c3: {
    reason: 'At least one must-have is Unclear',
    queue: 'Unclear',
    items: found('e3', [
      ['k1', 'Unclear', 'Kubernetes expert since 2010', false, 'The quote is not in the resume as written'],
      ['k2', 'Met', 'Terraform for the production landing zone, 40 subscriptions'],
      ['k5', 'Partly met', 'Contributed to the team CI pipeline', true, 'Contributed; does not say what they built'],
      ['k6', 'Unclear', '', false, 'Nothing in the resume about monitoring or alerting'],
      ['k7', 'Met', 'Platform engineer, Brightpath Infosystems Private Limited, 2019 to 2022; cloud engineer, [ORG_2], 2022 to now'],
      ['k3', 'Met', 'Go microservices for the billing platform'],
    ]),
  },
  c5: {
    reason: 'No must-have is Unclear, at least one is Partly met',
    queue: 'Interview',
    items: found('e5', [
      ['k1', 'Met', 'Led the upgrade of six production clusters with no customer downtime'],
      ['k2', 'Partly met', 'Extended the existing Terraform modules for new regions', true, 'Extended modules; does not say they wrote their own'],
      ['k5', 'Met', 'Owns the GitHub Actions workflows for the platform repositories'],
      ['k6', 'Met', 'Wrote the alert rules and runbooks for the ingress tier'],
      ['k7', 'Met', 'Site reliability engineer, [ORG_1], 2019 to now'],
    ]),
  },
  c6: {
    reason: 'Every must-have is Met',
    queue: 'Interview',
    items: found('e6', [
      ['k1', 'Met', 'Runs 20 production clusters on EKS and GKE'],
      ['k2', 'Met', 'Author of the shared Terraform module library, used by nine teams'],
      ['k5', 'Met', 'Designed the Azure DevOps release pipelines with staged approvals'],
      ['k6', 'Met', 'Built service-level dashboards and alerts in Grafana for 60 services'],
      ['k7', 'Met', 'Infrastructure engineer, [ORG_1], 2019 to now; operations engineer, [ORG_2], 2017 to 2019'],
      ['k8', 'Met', 'Cut the monthly compute bill by 22 percent by right-sizing node pools'],
    ]),
  },
};
// When each candidate reached their stage; C-0004 arrived two minutes ago and is being matched by itself.
const SINCE: Record<string, string> = { c1: ago(1), c2: ago(1, 4), c3: ago(2), c4: new Date(Date.now() - 2 * 60 * 1000).toISOString(), c5: ago(5), c6: ago(4) };

const point = (id: string, metric: string, value: number, unit: string, quote: string, sourceName: string, slug: string, asOf: string, more: { currency?: string; skill?: string; location?: string } = {}): BriefContent['dataPoints'][number] => ({
  id, name: `REQ-0001 market fetch ${metric}`, metric, value, unit, currency: more.currency ?? null, skill: more.skill ?? null, location: more.location ?? 'Toronto',
  sourceName, sourceUrl: `https://${slug}`, quote, asOf,
});
const MARKET: BriefContent = {
  dataPoints: [
    point('d1', 'Median pay', 135000, 'per year', 'The median salary for a platform engineer in Toronto is $135,000 per year.', 'Example Salary Guide', 'salaries.example.com/platform-engineer-toronto', '2026-10-01', { currency: 'CAD' }),
    point('d2', 'Pay p25', 118000, 'per year', 'A quarter of platform engineers in Toronto earn $118,000 or less.', 'Example Salary Guide', 'salaries.example.com/platform-engineer-toronto', '2026-10-01', { currency: 'CAD' }),
    point('d3', 'Pay p75', 152000, 'per year', 'The top quarter earn $152,000 or more.', 'Example Salary Guide', 'salaries.example.com/platform-engineer-toronto', '2026-10-01', { currency: 'CAD' }),
    point('d4', 'Open roles', 420, 'roles', 'About 420 platform engineering roles are open in Toronto.', 'Example Labour Report', 'labour.example.com/platform-toronto', '2026-11-15'),
    point('d5', 'Time to fill', 52, 'days', 'Platform roles in Toronto take a median of 52 days to fill.', 'Example Labour Report', 'labour.example.com/platform-toronto', '2026-11-15'),
    point('d6', 'Scarcity', 71, 'percent', 'Kubernetes appears in 71% of platform engineering postings.', 'Example Skills Index', 'skills.example.com/kubernetes', '2026-10', { skill: 'Kubernetes', location: 'Canada' }),
    point('d7', 'Scarcity', 58, 'percent', 'Terraform appears in 58% of platform engineering postings.', 'Example Skills Index', 'skills.example.com/terraform', '2026-10', { skill: 'Terraform', location: 'Canada' }),
    point('d8', 'Scarcity', 34, 'percent', 'Prometheus appears in 34% of platform engineering postings.', 'Example Skills Index', 'skills.example.com/prometheus', '2026-10', { skill: 'Prometheus', location: 'Canada' }),
  ],
  findings: [
    { id: 'f1', text: 'Median pay for a platform engineer in Toronto is 135,000 CAD per year, with the middle half between 118,000 and 152,000 CAD.', category: 'Pay', confidence: 'High', citation: 'Example Salary Guide https://salaries.example.com/platform-engineer-toronto', dataPointId: 'd1' },
    { id: 'f2', text: 'About 420 platform engineering roles are open in Toronto, so candidates have choices and move quickly.', category: 'Availability', confidence: 'Medium', citation: 'Example Labour Report https://labour.example.com/platform-toronto', dataPointId: 'd4' },
    { id: 'f3', text: 'Roles like this take a median of 52 days to fill in Toronto.', category: 'Availability', confidence: 'Medium', citation: 'Example Labour Report https://labour.example.com/platform-toronto', dataPointId: 'd5' },
    { id: 'f4', text: 'Kubernetes is asked for in 71% of postings and Terraform in 58%: most competing roles want both.', category: 'Scarce skills', confidence: 'Medium', citation: 'Example Skills Index https://skills.example.com/kubernetes', dataPointId: 'd6' },
    { id: 'f5', text: 'Prometheus is named in 34% of postings; asking for monitoring experience narrows the pool less than the two core skills do.', category: 'Scarce skills', confidence: 'Low', citation: 'Example Skills Index https://skills.example.com/prometheus', dataPointId: 'd8' },
  ],
  fetch: { id: 'mf1', fetchedAt: ago(1, 3), source: 'GTAOS assistant (web search)', kept: 8, dropped: 1, droppedReasons: "Average pay 150000: quote not in the agent's reply" },
};

// The redacted resume a candidate's quotes come from: the same lines, as the AI read them.
const resumeOf = (applicationId: string): string => {
  const lines = (EVIDENCE[applicationId]?.items ?? []).filter((i) => i.quoteVerified && i.quote).map((i) => i.quote ?? '');
  const [roles, ...work] = [lines.find((l) => /20\d\d/.test(l)) ?? 'Platform engineer, [ORG_1], 2020 to now', ...lines.filter((l) => !/20\d\d/.test(l))];
  return ['[NAME]', '[EMAIL] · [PHONE] · [CITY]', '', 'Summary', 'Platform engineer who runs production infrastructure for customer-facing services.', '', 'Experience', ...roles.split('; ').map((r) => r.charAt(0).toUpperCase() + r.slice(1)), ...work.map((l) => `- ${l}.`), '', 'Education', 'B.Sc. Computer Science, [UNIVERSITY]'].join('\n');
};

// REQ-0001's history, oldest first: what the AI did by itself and what people decided.
const log = (id: string, daysAgo: number, hoursAgo: number, row: Partial<LogRow>): LogRow => ({
  id, kind: 'Transition', action: null, from: null, to: null, actorId: null, source: 'Flow', comment: null, artifact: null, artifactVersion: null, applicationId: null, occurredAt: ago(daysAgo, hoursAgo), ...row,
});
const HISTORY: LogRow[] = [
  log('h1', 9, 2, { action: 'Open', from: '', to: 'Draft', actorId: 'u1', source: 'App' }),
  log('h2', 9, 1.9, { action: 'SubmitCriteria', from: 'Draft', to: 'Criteria review' }),
  log('h3', 9, 1.8, { kind: 'Decision', action: 'LockCriteria', artifact: 'Criteria version', artifactVersion: 1, comment: 'Locked automatically; 1 flagged criterion left out' }),
  log('h4', 9, 1.8, { action: 'LockCriteria', from: 'Criteria review', to: 'Criteria locked' }),
  log('h5', 8, 6, { action: 'StartScreening', from: 'Criteria locked', to: 'Screening' }),
  log('h6', 8, 6, { action: 'Triage', from: 'Unscreened', to: 'Strong evidence', applicationId: 'c6' }),
  log('h7', 8, 5, { action: 'Triage', from: 'Unscreened', to: 'Mixed', applicationId: 'c5' }),
  log('h8', 5, 3, { action: 'MoveToInterview', from: 'Mixed', to: 'Interview', applicationId: 'c5', actorId: 'u2', source: 'App', comment: 'Strong on Kubernetes; Terraform depth to probe in the interview' }),
  log('h9', 4, 4, { action: 'MoveToInterview', from: 'Strong evidence', to: 'Interview', applicationId: 'c6', actorId: 'u2', source: 'App', comment: 'Every must-have met; notice period is 30 days' }),
  log('h10', 4, 3, { action: 'StartInterviewing', from: 'Screening', to: 'Interviewing', actorId: 'u2', source: 'App' }),
  log('h11', 2, 2, { action: 'Triage', from: 'Unscreened', to: 'Unclear', applicationId: 'c3' }),
  log('h12', 2, 2, { kind: 'Watchlist', to: 'Match', applicationId: 'c3' }),
  log('h13', 1, 5, { action: 'Triage', from: 'Unscreened', to: 'Mixed', applicationId: 'c2' }),
  log('h14', 1, 1, { action: 'Triage', from: 'Unscreened', to: 'Strong evidence', applicationId: 'c1' }),
];

// The inbox as a recruiter finds it in the morning: most applications brought in by themselves, two for a person.
const mail = (id: string, hoursAgo: number, subject: string, more: Partial<InboxMessage>): InboxMessage => ({
  id, subject, sender: 'jobs-noreply@linkedin.example', receivedAt: ago(0, hoursAgo), status: 'Imported', detail: null, sourceId: 's1', requisitionId: 'r1', applicationId: null, attachmentName: 'resume.pdf', ...more,
});
const INBOX: InboxMessage[] = [
  mail('m9', 0.1, 'New application: Platform Engineer from Applicant 14', { applicationId: 'c4', detail: 'Added C-0004 to REQ-0001', attachmentName: 'Applicant-14-resume.pdf' }),
  mail('m8', 2, 'New application: Cloud Specialist from Applicant 13', { status: 'Unmatched', requisitionId: null, detail: 'No single open requisition matches the subject: assign one', attachmentName: 'Applicant-13-CV.pdf' }),
  mail('m7', 3, 'Your weekly job post summary', { status: 'No resume', requisitionId: null, attachmentName: null, detail: 'No PDF or image attached' }),
  mail('m6', 26, 'New application: Platform Engineer from Applicant 12', { applicationId: 'c1', detail: 'Added C-0001 to REQ-0001', attachmentName: 'Applicant-12-resume.pdf' }),
  mail('m5', 30, 'New application: Platform Engineer from Applicant 11', { applicationId: 'c2', detail: 'Added C-0002 to REQ-0001', attachmentName: 'Applicant-11-resume.pdf' }),
  mail('m4', 49, 'Referral: Platform Engineer', { sender: 'leela@gtaos.example', applicationId: 'c3', detail: 'Added C-0003 to REQ-0001', attachmentName: 'referral-resume.pdf' }),
  mail('m3', 98, 'New application: Cloud Architect from Applicant 9', { requisitionId: 'r4', detail: 'Added C-0407 to REQ-0004', attachmentName: 'Applicant-9-resume.pdf' }),
  mail('m2', 120, 'New application: Platform Engineer from Applicant 8', { applicationId: 'c5', detail: 'Added C-0005 to REQ-0001', attachmentName: 'Applicant-8-resume.pdf' }),
];

// The TA team's lists: every organisation here is invented.
const listed = (id: string, list: WatchlistEntryRow['list'], name: string, aliases: string | null, city: string | null, colour: string, dnh: string, listedAt: string, state: string | null = null): WatchlistEntryRow => ({
  id, list, name, aliases, entryType: list === 'India university' ? 'Institution' : 'Company', address: null, city, state, colour, dnh, listedAt, serial: id.slice(1),
});
const WATCHLIST: WatchlistEntryRow[] = [
  listed('w1', 'India employer', 'Brightpath Infosystems Pvt Ltd', 'Brightpath Infosys', 'Pune', 'Red', 'Yes', '2026-10-01'),
  listed('w3', 'India employer', 'Zentrix Softlabs Pvt Ltd', 'Zentrix Soft', 'Hyderabad', 'Red', 'Yes', '2026-09-18'),
  listed('w4', 'India employer', 'Meridale Tech Services', null, 'Noida', 'Amber', 'No', '2026-08-30'),
  listed('w5', 'India employer', 'Kestrelbyte Solutions LLP', 'Kestrel Byte', 'Bengaluru', 'Amber', 'No', '2026-08-12'),
  listed('w6', 'India employer', 'Varnika Dataworks', null, 'Chennai', 'Red', 'Yes', '2026-07-22'),
  listed('w2', 'India university', 'Northvale University of Science and Technology', 'NUST', null, 'Amber', 'No', '2026-09-12'),
  listed('w7', 'India university', 'Halvern Institute of Management', null, 'Jaipur', 'Red', 'Yes', '2026-06-05'),
  listed('w8', 'India university', 'Osprey Ridge Open University', 'ORO University', null, 'Amber', 'No', '2026-05-19'),
  listed('w9', 'USA company', 'Tolmere Systems Inc', null, 'Austin', 'Red', 'Yes', '2026-09-02', 'TX'),
  listed('w10', 'USA company', 'Brackenfield Staffing LLC', 'Brackenfield', 'Denver', 'Amber', 'No', '2026-08-21', 'CO'),
];

const done = (id: string, table: string, status: string, days: number) => ({ id, table, version: 1, status, decidedAt: ago(days), decidedById: 'u1', createdAt: ago(days + 1) });

export function createDemoData(): TaOsData {
  const fake = createFakeData();
  const shiftMs = Date.now() - 24 * 60 * 60 * 1000 - FAKE_TODAY;

  // What REQ-0001's pages read, in place of the fake's shorter answers.
  const told: Partial<TaOsData> = {
    loadJdText: async () => jdText,
    listJds: async (...args) => {
      const rows: JdVersionRow[] = await fake.listJds(...args);
      return rows.map((j) =>
        j.kind === 'Optimized'
          ? { ...j, text: jdRewrite, changeSummary: JSON.stringify({ changes: [{ kind: 'removed', before: AGE_LINE.slice(2), after: '', reason: 'Age wording, flagged discriminatory and left out of the locked criteria' }] }) }
          : { ...j, text: jdText },
      );
    },
    // Locked automatically (ADR 0020): nobody named, the flagged criterion left out.
    listCriteriaVersions: async (...args) =>
      (await fake.listCriteriaVersions(...args)).filter((v) => v.id === 'cv1').map((v) => ({ ...v, status: 'Locked' as const, lockedById: null, lockedAt: '2026-11-08T09:06:00Z', promptVersion: 'TA Extract criteria v5' })),
    loadCriteria: async () => structuredClone(CRITERIA),
    loadBoard: async (...args) => {
      const board = await fake.loadBoard(...args);
      return {
        applications: board.applications.map((a) => ({ ...a, queue: EVIDENCE[a.id]?.queue ?? a.queue, currentEvidenceVersionId: EVIDENCE[a.id] ? `e${a.id.slice(1)}` : null })),
        evidenceVersions: Object.entries(EVIDENCE).map(([app, e]) => ({ id: `e${app.slice(1)}`, name: `${app.replace('c', 'C-000')} evidence v1 (criteria v1)`, triageReason: e.reason })),
        items: Object.values(EVIDENCE).flatMap((e) => e.items),
        criteria: CRITERIA.filter((k) => k.includedInLock).map((k) => ({ id: k.id, text: k.text, mustHave: k.mustHave, ordinal: k.ordinal, evidenceRule: k.evidenceRule })),
      };
    },
    loadBrief: async () => structuredClone(MARKET),
    loadResume: async (applicationId) => {
      const resume = await fake.loadResume(applicationId);
      return resume && { ...resume, fileName: `${applicationId.replace('c', 'Applicant-1')}-resume.pdf`, redactedText: resumeOf(applicationId), createdAt: SINCE[applicationId] ?? resume.createdAt };
    },
    // No prompt runs outside Power Apps: the chat's answers here are written out, in the shape the prompt returns.
    askAssistant: async ({ question }) => {
      const q = question.toLowerCase();
      const none = { role: '', grade: '', location: '' };
      const answer = /open a requisition|new requisition|create a/.test(q)
        ? { kind: 'answer', title: 'Draft requisition ready to check', lines: ['I filled in what you gave me. Check the details, add the job description and press Create.', 'The criteria and the market research then run by themselves.'], requisitions: [], new_requisition: true, requisition: { role: 'Senior Data Engineer', grade: 'C1', location: 'Pune' } }
        : /req-0001|platform/.test(q)
          ? { kind: 'answer', title: 'REQ-0001 Platform Engineer is in Interviewing', lines: ['Brief: criteria v1 are locked (5 must-haves); the optimized job description waits for approval; market research v1 waits to be acknowledged.', 'Candidates: 1 new and being matched, 3 at Recruiter screen (C-0001, C-0002, C-0003), 2 in Interview (C-0005, C-0006).', 'C-0003 has a watchlist match waiting for review.', 'Next: Rohan S. to screen 3 candidates; Sara K. interviews C-0005 today at 3:00 PM.'], requisitions: ['REQ-0001'], new_requisition: false, requisition: none }
          : { kind: 'answer', title: '2 things are waiting on you', lines: ['REQ-0003 QA lead: lock criteria v2, drafted by AI yesterday. Screening waits for the lock.', 'REQ-0001 Platform Engineer: approve the optimized job description (v2).', 'Waiting on others: Rohan S. has 3 candidates to screen on REQ-0001, and Sara K. interviews C-0005 today.'], requisitions: ['REQ-0003', 'REQ-0001'], new_requisition: false, requisition: none };
      return { result: 'ok', answer: JSON.stringify(answer), promptVersion: 'TA Assistant answer v4', message: '' };
    },
    listInboxMessages: async () => structuredClone(INBOX),
    listInboxSources: async (...args) => (await fake.listInboxSources(...args)).map((s) => ({ ...s, checkedUpTo: ago(0, 0.05), lastRun: `Read 2 emails, 0 ignored by the folder rules, at ${ago(0, 0.05)}` })),
    listWatchlistEntries: async () => structuredClone(WATCHLIST),
    loadHome: async (id) => {
      const home: HomeData = await fake.loadHome(id);
      if (id !== 'r1') return home;
      return {
        ...home,
        requisition: { ...home.requisition, openedAt: ago(9), lastRun: `Build market brief: market brief v1 with 5 findings from 8 verified web figures (1 dropped) at ${ago(1, 3)}` },
        jd: home.jd && { ...home.jd, decidedAt: ago(9) },
        criteria: home.criteria && { ...home.criteria, decidedAt: ago(8), decidedById: null },
        applications: home.applications.map((a) => ({ ...a, since: SINCE[a.id] ?? a.since })),
        log: structuredClone(HISTORY),
      };
    },
    // The other requisitions: one with candidates has its brief finished.
    loadAllRequisitions: async (...args) =>
      (await fake.loadAllRequisitions(...args)).map((h) =>
        ['r4', 'r5', 'r6'].includes(h.requisition.id)
          ? {
              ...h,
              jd: h.jd ?? done(`${h.requisition.id}-jd`, 'ta_jdversion', 'Approved', 20),
              criteria: h.criteria ?? done(`${h.requisition.id}-cv`, 'ta_criteriaversion', 'Locked', 19),
              brief: h.brief ?? done(`${h.requisition.id}-mb`, 'ta_marketbrief', 'Acknowledged', 18),
            }
          : h.requisition.id === 'r3' && h.criteria
            ? { ...h, requisition: { ...h.requisition, stageSince: ago(1) }, criteria: { ...h.criteria, createdAt: ago(1) } }
            : h,
      ) as HomeData[],
  };

  return new Proxy(fake, {
    get(target, name: string) {
      const member = (told as Record<string, unknown>)[name] ?? (target as unknown as Record<string, unknown>)[name];
      if (typeof member !== 'function') return member;
      return async (...args: unknown[]) => dress(await (member as (...a: unknown[]) => unknown).apply(target, args), AROUND_TODAY.has(name) ? 0 : shiftMs);
    },
  });
}
