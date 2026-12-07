import type {
  AiAction,
  CalendarEvent,
  TaskRow,
  BriefVersionRow,
  JdVersionRow,
  TeamMember,
  BoardData,
  CriteriaVersionRow,
  CriterionDetail,
  InterviewLevel,
  InterviewRow,
  KitQuestionRow,
  KitVersionRow,
  OutcomeRow,
  RatingsData,
  RequisitionStatus,
  ScorecardItemRow,
  ScorecardRow,
  HomeData,
  InboxMessage,
  InboxSource,
  VideoInterview,
  LogRow,
  Queue,
  QueueState,
  Requisition,
  RunState,
  TaOsData,
  TransitionRequest,
  TransitionResult,
  WatchlistEntryRow,
  WatchlistFlag,
  RequisitionMatch,
  ScreeningAnswerRow,
  ScreeningQuestionRow,
} from './types';
import { SUGGESTED_SCREENING_QUESTIONS, answersOf, formProblems, isScreen } from '../domain/screeningForm';

/**
 * In-memory data for `npm run dev` outside Power Apps and for component tests. Synthetic only (CLAUDE.md rule 1).
 * Moves are accepted without the kernel's rules; the real app always goes through ta_Transition.
 */
export function createFakeData(): TaOsData {
  const requisitions: Requisition[] = [
    { id: 'r1', code: 'REQ-0001', name: 'Platform Engineer (synthetic)', status: 'Interviewing' },
    { id: 'r2', code: 'REQ-0002', name: 'Data analyst (synthetic)', status: 'Draft' },
  ];
  let status: RequisitionStatus = 'Interviewing';
  // REQ-0001's details, editable from the requisition header.
  const detail = { name: 'Platform Engineer (synthetic)', level: 'C1', location: 'Toronto', postingTitle: '', atsId: '', hiringManagerId: 'u1', recruiterId: 'u2' };
  // Who owns each candidate on REQ-0001: one assigned, the rest waiting for a recruiter.
  const owners = new Map<string, string>([['c5', 'u2']]);
  const board: BoardData = {
    applications: [
      { id: 'c1', candidateId: 'p1', code: 'C-0001', queue: 'Strong evidence', currentEvidenceVersionId: 'e1', rowVersion: '1' },
      { id: 'c2', candidateId: 'p2', code: 'C-0002', queue: 'Mixed', currentEvidenceVersionId: 'e2', rowVersion: '1' },
      { id: 'c3', candidateId: 'p3', code: 'C-0003', queue: 'Unclear', currentEvidenceVersionId: 'e3', rowVersion: '1' },
      { id: 'c4', candidateId: 'p4', code: 'C-0004', queue: 'Unscreened', currentEvidenceVersionId: null, rowVersion: '1' },
      { id: 'c5', candidateId: 'p5', code: 'C-0005', queue: 'Interview', currentEvidenceVersionId: null, rowVersion: '1' },
      { id: 'c6', candidateId: 'p6', code: 'C-0006', queue: 'Interview', currentEvidenceVersionId: null, rowVersion: '1' },
    ],
    evidenceVersions: [
      { id: 'e1', name: 'C-0001 evidence v1 (criteria v1)', triageReason: 'Every must-have is Met' },
      { id: 'e2', name: 'C-0002 evidence v1 (criteria v1)', triageReason: 'No must-have is Unclear, at least one is Partly met' },
      { id: 'e3', name: 'C-0003 evidence v1 (criteria v1)', triageReason: 'At least one must-have is Unclear' },
    ],
    criteria: [
      { id: 'k1', text: 'Runs production Kubernetes clusters', mustHave: true, ordinal: 1, evidenceRule: 'Names production clusters they ran.' },
      { id: 'k2', text: 'Infrastructure as code with Terraform', mustHave: true, ordinal: 2, evidenceRule: 'Terraform used for real environments.' },
      { id: 'k3', text: 'Writes services in Go', mustHave: false, ordinal: 3, evidenceRule: null },
    ],
    items: [
      { id: 'i1', evidenceVersionId: 'e1', criterionId: 'k1', verdict: 'Met', quote: 'Operated 12 production Kubernetes clusters', quoteVerified: true, rationale: null },
      { id: 'i2', evidenceVersionId: 'e1', criterionId: 'k2', verdict: 'Met', quote: 'Wrote Terraform modules for all environments', quoteVerified: true, rationale: null },
      { id: 'i3', evidenceVersionId: 'e2', criterionId: 'k1', verdict: 'Met', quote: 'Ran Kubernetes in production for [ORG_1]', quoteVerified: true, rationale: null },
      { id: 'i4', evidenceVersionId: 'e2', criterionId: 'k2', verdict: 'Partly met', quote: 'Some Terraform', quoteVerified: true, rationale: 'Mentions Terraform without scope' },
      { id: 'i5', evidenceVersionId: 'e3', criterionId: 'k1', verdict: 'Unclear', quote: 'Kubernetes expert since 2010', quoteVerified: false, rationale: null },
      { id: 'i6', evidenceVersionId: 'e3', criterionId: 'k3', verdict: 'Met', quote: 'Go microservices', quoteVerified: true, rationale: null },
    ],
  };

  const users = { u1: 'HR Manager 1 (synthetic)', u2: 'Recruiter 1 (synthetic)', u3: 'HR Manager 2 (synthetic)', u4: 'Recruiter 2 (synthetic)' };
  // REQ-0001's hiring team besides its primary people (ADR 0006): a second recruiter and a co-hiring manager.
  const team: TeamMember[] = [
    { id: 't1', userId: 'u4', role: 'Recruiter' },
    { id: 't2', userId: 'u3', role: 'Hiring manager' },
  ];
  const run: RunState = { requestedAction: null, lastRun: 'Extract criteria: criteria v1 with 3 criteria', rowVersion: '1' };
  let watchEntries: WatchlistEntryRow[] = [
    { id: 'w1', list: 'India employer', name: 'Brightpath Infosystems Pvt Ltd', aliases: 'Brightpath Infosys', entryType: 'Company', address: null, city: 'Pune', state: null, colour: 'Red', dnh: 'Yes', listedAt: '2026-10-01', serial: '1' },
    { id: 'w2', list: 'India university', name: 'Northvale University of Science and Technology', aliases: null, entryType: 'Institution', address: null, city: null, state: null, colour: 'Amber', dnh: 'No', listedAt: '2026-09-12', serial: '1' },
  ];
  // Keyed by candidate (ADR 0013): p3 is C-0003.
  const watchFlags = new Map<string, WatchlistFlag>([
    [
      'p3',
      {
        status: 'Match',
        hits: [
          {
            entryId: 'w1',
            list: 'India employer',
            entry: 'Brightpath Infosystems Pvt Ltd',
            matched: 'Brightpath Infosystems Pvt Ltd',
            strength: 'Match',
            line: 'Platform engineer, Brightpath Infosystems Private Limited (2019-2022)',
            colour: 'Red',
            dnh: 'Yes',
          },
        ],
        entries: 2,
        checkedAt: '2026-11-20T09:00:00Z',
        decision: null,
        reason: null,
        decidedBy: null,
        decidedAt: null,
      },
    ],
  ]);
  // C-0001 may fit REQ-0002 (ADR 0013): a suggestion with verified evidence.
  const fits: (RequisitionMatch & { candidateId: string })[] = [
    {
      id: 'm1',
      candidateId: 'p1',
      requisitionId: 'r2',
      queue: 'Strong evidence',
      reason: 'Every must-have is Met',
      status: 'Suggested',
      createdAt: '2026-11-20T09:05:00Z',
      evidence: [
        { criterionId: 'k1', criterion: 'SQL for analysis', mustHave: true, verdict: 'Met', quote: 'Wrote SQL models for the finance team every week', verified: true },
        { criterionId: 'k2', criterion: 'Dashboards in Power BI', mustHave: true, verdict: 'Met', quote: 'Built Power BI dashboards for three regions', verified: true },
      ],
    },
  ];
  const fitAsked = new Map<string, string>();
  const log: LogRow[] = [
    entry('l1', 'Transition', 'Open', '', 'Draft', 'u1', 'App', '2026-11-01T09:00:00Z'),
    entry('l2', 'Transition', 'SubmitCriteria', 'Draft', 'Criteria review', null, 'Flow', '2026-11-01T09:05:00Z'),
    { ...entry('l3', 'Decision', 'LockCriteria', null, null, 'u1', 'Card', '2026-11-02T10:00:00Z'), artifact: 'Criteria version', artifactVersion: 1 },
    entry('l4', 'Transition', 'StartScreening', 'Criteria locked', 'Screening', 'u2', 'Flow', '2026-11-03T11:00:00Z'),
  ];
  // Video interviews (ADR 0003): C-0005 has answered, C-0006 is invited. No recordings in the fake.
  const videoInterviews: VideoInterview[] = [
    {
      id: 'v1',
      applicationId: 'c5',
      status: 'Submitted',
      kitVersion: 2,
      invitedAt: '2026-11-04T09:00:00Z',
      expiresAt: '2026-11-11T09:00:00Z',
      submittedAt: '2026-11-05T14:20:00Z',
      reviewedAt: null,
      reviewedById: null,
      reviewComment: null,
      answers: [
        { id: 'va1', ordinal: 1, question: 'Walk us through a pipeline you built end to end.', startedAt: '2026-11-05T14:02:00Z', endedAt: '2026-11-05T14:04:00Z', flags: [], hasRecording: false },
        {
          id: 'va2',
          ordinal: 2,
          question: 'How do you test a data transformation?',
          startedAt: '2026-11-05T14:08:00Z',
          endedAt: '2026-11-05T14:10:00Z',
          flags: [
            { kind: 'tab-hidden', startMs: 62_000, endMs: 62_400 },
            { kind: 'no-face', startMs: 30_000, endMs: 36_000 },
          ],
          hasRecording: false,
        },
      ],
    },
    {
      id: 'v2',
      applicationId: 'c6',
      status: 'Invited',
      kitVersion: 2,
      invitedAt: '2026-11-07T09:00:00Z',
      expiresAt: '2026-11-14T09:00:00Z',
      submittedAt: null,
      reviewedAt: null,
      reviewedById: null,
      reviewComment: null,
      answers: [],
    },
  ];
  // Inbox intake (ADR 0007): one watched folder and the synthetic emails it brought in.
  const inboxSources: InboxSource[] = [
    {
      id: 's1',
      recruiterId: 'u2',
      mailbox: 'recruiter1@demo.test',
      folderId: 'f-linkedin',
      folder: 'Inbox / LinkedIn applicants',
      rules: {
        version: 1,
        rules: [
          { field: 'subject', contains: 'New application', then: 'title' },
          { field: 'sender', contains: 'microsoft.com', then: 'ignore' },
        ],
        otherwise: { then: 'person' },
      },
      active: true,
      checkedUpTo: '2026-11-08T10:00:00Z',
      lastRun: 'Read 3 emails at 2026-11-08T10:00:00Z',
    },
  ];
  const inboxMessage = (over: Partial<InboxMessage> & { id: string; subject: string }): InboxMessage => ({
    sender: 'jobs-noreply@linkedin.example',
    receivedAt: '2026-11-08T09:00:00Z',
    status: 'Imported',
    detail: null,
    sourceId: 's1',
    requisitionId: null,
    applicationId: null,
    attachmentName: 'resume.pdf',
    ...over,
  });
  const inboxMessages: InboxMessage[] = [
    inboxMessage({ id: 'm1', subject: 'New application: Platform Engineer from Synthetic Applicant 7', requisitionId: 'r1', applicationId: 'c1', detail: 'Added C-0001 to REQ-0001' }),
    inboxMessage({ id: 'm2', subject: 'New application: Cloud Specialist from Synthetic Applicant 8', status: 'Unmatched', receivedAt: '2026-11-08T09:30:00Z', detail: 'No single open requisition matches the subject: assign one' }),
    inboxMessage({ id: 'm3', subject: 'New application: Platform Engineer from Synthetic Applicant 9', status: 'No resume', attachmentName: null, receivedAt: '2026-11-08T09:45:00Z', requisitionId: 'r1', detail: 'No PDF or image attached' }),
  ];
  const home = (): HomeData => ({
    requisition: {
      id: 'r1',
      code: 'REQ-0001',
      name: detail.name,
      status,
      level: detail.level,
      location: detail.location,
      postingTitle: detail.postingTitle || null,
      atsId: detail.atsId || null,
      hiringManagerId: detail.hiringManagerId,
      recruiterId: detail.recruiterId,
      ownerId: 'u1',
      openedAt: '2026-11-01T09:00:00Z',
      ...run,
    },
    jd: { id: 'jd1', table: 'ta_jdversion', version: 1, status: 'Approved', decidedAt: '2026-11-01T09:30:00Z', decidedById: 'u1' },
    criteria: { id: 'cv1', table: 'ta_criteriaversion', version: 1, status: 'Locked', decidedAt: '2026-11-02T10:00:00Z', decidedById: 'u1' },
    brief: { id: 'mb1', table: 'ta_marketbrief', version: 1, status: 'Proposed', decidedAt: null, decidedById: null },
    kit: null,
    applications: board.applications.map((c) => ({ id: c.id, candidateId: c.candidateId, code: c.code, queue: c.queue, since: '2026-11-03T11:00:00Z', recruiterId: owners.get(c.id) ?? null })),
    log: structuredClone(log),
    scorecards: {
      submitted: scorecards.filter((c) => c.submitted).length,
      pending: scorecards.filter((c) => !c.submitted).length,
    },
    cards: scorecards.map((c) => ({ id: c.id, applicationId: c.applicationId, interviewerId: c.interviewerId, submitted: c.submitted, dueAt: c.dueAt, kitVersion: 1 })),
    interviews: structuredClone(interviews),
    users: people,
    team: structuredClone(team),
  });

  const jdText = [
    'Platform Engineer (synthetic job description)',
    '',
    'You will run production Kubernetes clusters for our customer-facing services.',
    'You manage infrastructure as code with Terraform across all environments.',
    'Experience writing services in Go is a plus.',
    'You must be a young, energetic digital native.',
  ].join('\n');
  const versions: CriteriaVersionRow[] = [
    { id: 'cv2', version: 2, status: 'Proposed', jdVersionId: 'jd1', lockedById: null, lockedAt: null, promptVersion: 'TA Extract criteria v1', model: 'gpt-4.1', rowVersion: '1' },
    { id: 'cv1', version: 1, status: 'Superseded', jdVersionId: 'jd1', lockedById: null, lockedAt: null, promptVersion: 'TA Extract criteria v1', model: 'gpt-4.1', rowVersion: '1' },
  ];
  const criteriaRows: CriterionDetail[] = [
    { id: 'k1', ordinal: 1, text: 'Runs production Kubernetes clusters', mustHave: true, definition: 'Has operated Kubernetes in production.', evidenceRule: 'Names production clusters they ran.', sourceQuote: 'You will run production Kubernetes clusters for our customer-facing services.', flag: 'None', flagReason: null, includedInLock: true, rowVersion: '1' },
    { id: 'k2', ordinal: 2, text: 'Infrastructure as code with Terraform', mustHave: true, definition: null, evidenceRule: 'Terraform used for real environments.', sourceQuote: 'You manage infrastructure as code with Terraform across all environments.', flag: 'None', flagReason: null, includedInLock: true, rowVersion: '1' },
    { id: 'k3', ordinal: 3, text: 'Writes services in Go', mustHave: false, definition: null, evidenceRule: null, sourceQuote: 'Experience writing services in Go is a plus.', flag: 'None', flagReason: null, includedInLock: true, rowVersion: '1' },
    { id: 'k4', ordinal: 4, text: 'Young, energetic digital native', mustHave: true, definition: null, evidenceRule: null, sourceQuote: 'You must be a young, energetic digital native.', flag: 'Discriminatory', flagReason: 'Age-related wording; not job-related and not testable.', includedInLock: true, rowVersion: '1' },
  ];

  const outcomes: OutcomeRow[] = [];
  const scorecards: ScorecardRow[] = [
      { id: 's1', applicationId: 'c5', kitId: 'kit1', interviewerId: 'p1', submitted: true, dueAt: null, submittedAt: '2026-11-05T15:00:00Z', overallNotes: 'Strong on operations.' },
      { id: 's2', applicationId: 'c5', kitId: 'kit1', interviewerId: 'p2', submitted: true, dueAt: null, submittedAt: '2026-11-05T16:00:00Z', overallNotes: 'Less depth on Terraform.' },
      { id: 's3', applicationId: 'c5', kitId: 'kit1', interviewerId: 'u1', submitted: false, dueAt: '2026-11-08T17:00:00Z', submittedAt: null, overallNotes: null },
      { id: 's4', applicationId: 'c6', kitId: 'kit1', interviewerId: 'p1', submitted: false, dueAt: '2026-11-09T17:00:00Z', submittedAt: null, overallNotes: null },
      // An interviewer assigned while the candidate is still in Unclear: shown as a governance alert.
      { id: 's5', applicationId: 'c3', kitId: 'kit1', interviewerId: 'p2', submitted: false, dueAt: '2026-11-10T17:00:00Z', submittedAt: null, overallNotes: null },
  ];
  const items: (ScorecardItemRow & { id: string })[] = [
      { id: 'i1', scorecardId: 's1', criterionId: 'k1', rating: '4 Exceeds', evidenceHeard: 'Described running 12 production clusters.' },
      { id: 'i2', scorecardId: 's2', criterionId: 'k1', rating: '3 Meets', evidenceHeard: 'Ran clusters with a platform team.' },
      { id: 'i3', scorecardId: 's1', criterionId: 'k2', rating: '3 Meets', evidenceHeard: 'Wrote Terraform modules.' },
      { id: 'i4', scorecardId: 's2', criterionId: 'k2', rating: '1 Below bar', evidenceHeard: 'Only edited existing modules.' },
  ];
  const people = { ...users, p1: 'Panel 1 (synthetic)', p2: 'Panel 2 (synthetic)', p3: 'TA Lead 1 (synthetic)' };
  const ratings = (): RatingsData => ({
    applications: board.applications.map((c) => ({ id: c.id, candidateId: c.candidateId, code: c.code, queue: c.queue })),
    kits: [{ id: 'kit1', version: 1, status: 'Published', criteriaVersionId: 'cv1' }],
    scorecards: structuredClone(scorecards),
    items: structuredClone(items.filter((i) => scorecards.find((c) => c.id === i.scorecardId)?.submitted)),
    criteria: criteriaRows.slice(0, 2).map((k) => ({ id: k.id, criteriaVersionId: 'cv1', text: k.text, mustHave: k.mustHave, ordinal: k.ordinal, includedInLock: true })),
    outcomes: structuredClone(outcomes),
    users: people,
  });
  const versions_ = new Map<string, number>();
  const rowVersion = (id: string) => String(versions_.get(id) ?? 1);
  const bump = (id: string) => versions_.set(id, (versions_.get(id) ?? 1) + 1);
  const code = (id: string) => board.applications.find((c) => c.id === id)?.code ?? 'Candidate';

  const kits: KitVersionRow[] = [
    { id: 'kit2', version: 2, status: 'Proposed', criteriaVersionId: 'cv1', publishedBy: null, publishedAt: null, promptVersion: 'TA Interview kit v1', model: 'gpt-4.1', rowVersion: '1' },
    { id: 'kit1', version: 1, status: 'Published', criteriaVersionId: 'cv1', publishedBy: 'HR Manager 1 (synthetic)', publishedAt: '2026-11-04T10:00:00Z', promptVersion: 'TA Interview kit v1', model: 'gpt-4.1', rowVersion: '1' },
  ];
  // REQ-0001's interview plan (ADR 0011): two levels; C-0005 had L1 with feedback, L2 is scheduled with Panel 2.
  const levels: InterviewLevel[] = [
    { id: 'lv1', name: 'L1 Technical', ordinal: 1, lengthMinutes: 60, focus: 'Kubernetes and Terraform in depth', roundType: 'Interview' },
    { id: 'lv2', name: 'L2 Hiring manager', ordinal: 2, lengthMinutes: 45, focus: 'Team fit and the role', roundType: 'Interview' },
  ];
  // The recruiter screening form (ADR 0014): the TA team's standard list, round questions and recorded answers.
  const standardQuestions: ScreeningQuestionRow[] = SUGGESTED_SCREENING_QUESTIONS.map((q, i) => ({ ...q, id: `sq${i + 1}`, ordinal: i + 1 }));
  const roundQuestions: ScreeningQuestionRow[] = [];
  const screeningAnswers: ScreeningAnswerRow[] = [];
  const inDays = (days: number, hour: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const interviews: InterviewRow[] = [
    {
      id: 'iv1', requisitionId: 'r1', applicationId: 'c5', levelId: 'lv1', interviewerId: 'p1', scheduledAt: inDays(-2, 10), status: 'Feedback submitted', kitId: 'kit2',
      rating: null, recommendation: 'Move ahead', feedback: 'Walked through a cluster upgrade they led; clear on rollback.', submittedAt: inDays(-2, 12), rowVersion: '2',
    },
    { id: 'iv2', requisitionId: 'r1', applicationId: 'c5', levelId: 'lv2', interviewerId: 'p2', scheduledAt: inDays(0, 15), status: 'Scheduled', kitId: 'kit2', rating: null, recommendation: null, feedback: null, submittedAt: null, rowVersion: '1' },
  ];
  const rubric = (topic: string) => ({
    belowBar: `Cannot describe hands-on ${topic} work.`,
    partlyMeets: `Describes ${topic} work led by others.`,
    meets: `Describes their own ${topic} work with concrete steps.`,
    exceeds: `Explains trade-offs and what they would change in ${topic}.`,
  });
  const kitQuestions: KitQuestionRow[] = [
    { id: 'kq1', kind: 'Question', text: 'Tell me about a production Kubernetes incident you handled.', criterionId: 'k1', applicationId: null, gapReason: null, ordinal: 1, rubric: rubric('Kubernetes'), levelId: 'lv1', rowVersion: '1' },
    { id: 'kq2', kind: 'Question', text: 'How do you structure Terraform for several environments?', criterionId: 'k2', applicationId: null, gapReason: null, ordinal: 2, rubric: rubric('Terraform'), levelId: null, rowVersion: '1' },
    { id: 'kp1', kind: 'Probe', text: 'Which Terraform modules did you write yourself?', criterionId: 'k2', applicationId: 'c5', gapReason: 'Partly met: mentions Terraform without scope', ordinal: 3, rubric: rubric('Terraform'), levelId: null, rowVersion: '1' },
  ];

  const briefs: BriefVersionRow[] = [
    { id: 'mb1', version: 1, status: 'Proposed', criteriaVersionId: 'cv1', querySummary: 'Platform Engineer · Senior · Toronto · Runs production Kubernetes clusters; Infrastructure as code with Terraform', acknowledgedBy: null, acknowledgedAt: null, promptVersion: 'TA Market brief v2', model: 'gpt-4.1', rowVersion: '1', fetchId: 'mf1' },
  ];

  const jds: JdVersionRow[] = [
    {
      id: 'jd2', version: 2, kind: 'Optimized', status: 'Proposed', basedOnId: 'jd1',
      text: [jdText.split('\n')[0], '', 'You will run production Kubernetes clusters for our customer-facing services.', 'You manage infrastructure as code with Terraform across all environments.', 'Experience writing services in Go is a plus.', 'We welcome applicants of every background and age.'].join('\n'),
      changeSummary: JSON.stringify({
        changes: [
          { kind: 'rewritten', before: 'You must be a young, energetic digital native.', after: 'We welcome applicants of every background and age.', reason: 'age wording, flagged discriminatory; left out of the lock' },
        ],
      }),
      approvedBy: null, approvedAt: null, promptVersion: 'TA Optimize JD v2', model: 'AI Builder GPT', rowVersion: '1', fileName: null,
    },
    { id: 'jd1', version: 1, kind: 'Original', status: 'Approved', basedOnId: null, text: jdText, changeSummary: null, approvedBy: users.u1, approvedAt: '2026-11-01T09:30:00Z', promptVersion: null, model: null, rowVersion: '1', fileName: null },
  ];

  const allRequisitions = async (): Promise<HomeData[]> => {
    // Dates relative to today so the dashboard's ages and periods look the same whenever it is opened.
    const ago = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const draft = home();
    const first: HomeData = {
      ...draft,
      requisition: { ...draft.requisition, stageSince: ago(3) },
      brief: draft.brief && { ...draft.brief, createdAt: ago(2) },
      applications: draft.applications.map((c, i) => ({ ...c, since: ago(1 + i) })),
      scorecards: { ...draft.scorecards, oldestPendingAt: draft.scorecards.pending ? ago(4) : null },
    };
    const second = { recruiterId: 'u4', hiringManagerId: 'u3' };
    return [
      first,
      fakeRequisition(draft, 'r2', 'REQ-0002', 'Data analyst (synthetic)', 'Draft', ago(1), {
        requisition: { ...second, stageSince: ago(1), location: 'Montreal', level: 'B1' },
      }),
      fakeRequisition(draft, 'r3', 'REQ-0003', 'QA lead (synthetic)', 'Criteria review', ago(16), {
        requisition: { stageSince: ago(6) },
        criteria: { id: 'cv3', table: 'ta_criteriaversion', version: 2, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: ago(6) },
      }),
      fakeRequisition(draft, 'r4', 'REQ-0004', 'Cloud architect (synthetic)', 'Screening', ago(23), {
        requisition: { ...second, stageSince: ago(18), location: 'Montreal' },
        // C-0001 has applied here too: one candidate, two applications (ADR 0005).
        applications: fakeApplications('r4', ['Unscreened', 'Unscreened', 'Strong evidence', 'Mixed', 'Mixed', 'Unclear', 'Needs review', 'Hold']).map((c, i) => ({
          ...c,
          ...(i === 2 ? { candidateId: 'p1', code: 'C-0001' } : {}),
          since: ago(5 + i),
        })),
      }),
      fakeRequisition(draft, 'r5', 'REQ-0005', 'Scrum master (synthetic)', 'Decision pending', ago(44), {
        requisition: { stageSince: ago(2), level: 'D1' },
        kit: { id: 'k5', table: 'ta_interviewkit', version: 2, status: 'Published', decidedAt: null, decidedById: null, createdAt: ago(20) },
        applications: fakeApplications('r5', ['Interview', 'Interview', 'Hold']).map((c, i) => ({ ...c, since: ago(12 + i) })),
        scorecards: { submitted: 3, pending: 1, oldestPendingAt: ago(7) },
        cards: [
          { id: 'r5-s1', applicationId: 'r5-c1', interviewerId: 'p1', submitted: true, dueAt: null, kitVersion: 2 },
          { id: 'r5-s2', applicationId: 'r5-c1', interviewerId: 'p2', submitted: true, dueAt: null, kitVersion: 2 },
          { id: 'r5-s3', applicationId: 'r5-c2', interviewerId: 'p1', submitted: true, dueAt: null, kitVersion: 2 },
          { id: 'r5-s4', applicationId: 'r5-c1', interviewerId: 'u1', submitted: false, dueAt: ago(-2), kitVersion: 1 },
        ],
        log: [outcomeRow('r5-o1', 'r5-c2', 'Proceed', ago(2))],
      }),
      fakeRequisition(draft, 'r6', 'REQ-0006', 'Business analyst (synthetic)', 'Closed', ago(51), {
        requisition: { ...second, stageSince: ago(9) },
        applications: fakeApplications('r6', ['Interview', 'Hold', 'Hold']),
        log: [outcomeRow('r6-o1', 'r6-c1', 'Close', ago(10)), outcomeRow('r6-o2', 'r6-c2', 'Hold', ago(10))],
      }),
    ];
  
  };

  // Workspace (ADR 0010): the signed-in person's own tasks and Outlook calendar. Times are around today, so My day has
  // something to show whenever the fake app runs.
  const hours = (days: number, hour: number, minute = 0) => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, hour, minute).toISOString();
  };
  const tasks: TaskRow[] = [
    { id: 't1', title: 'Call the agency about the Platform Engineer shortlist', dueAt: hours(-1, 17), priority: 'High', status: 'Open', ownerId: 'u1', requisitionId: 'r1', applicationId: null, notes: null, completedAt: null, createdAt: hours(-3, 9) },
    { id: 't2', title: 'Check references for C-0005', dueAt: hours(0, 16), priority: 'Normal', status: 'Open', ownerId: 'u1', requisitionId: 'r1', applicationId: 'c5', notes: 'Two referees named on the call', completedAt: null, createdAt: hours(-1, 9) },
    { id: 't3', title: 'Draft the Data analyst posting', dueAt: hours(2, 12), priority: 'Normal', status: 'Open', ownerId: 'u1', requisitionId: 'r2', applicationId: null, notes: null, completedAt: null, createdAt: hours(-1, 10) },
    { id: 't4', title: 'Book the panel room for next week', dueAt: null, priority: 'Low', status: 'Open', ownerId: 'u1', requisitionId: null, applicationId: null, notes: null, completedAt: null, createdAt: hours(-2, 10) },
    { id: 't5', title: 'Send interview guide to panel', dueAt: hours(-2, 12), priority: 'Normal', status: 'Done', ownerId: 'u1', requisitionId: 'r1', applicationId: null, notes: null, completedAt: hours(-2, 15), createdAt: hours(-4, 9) },
  ];
  const meeting = (id: string, subject: string, days: number, hour: number, length = 60, over: Partial<CalendarEvent> = {}): CalendarEvent => ({
    id, subject, start: hours(days, hour), end: hours(days, hour, length), isAllDay: false, location: 'Microsoft Teams Meeting',
    joinUrl: 'https://teams.microsoft.com/l/meetup-join/demo', preview: null, organizer: 'HR Manager 1 (synthetic)', ...over,
  });
  const calendar: CalendarEvent[] = [
    meeting('ev1', 'REQ-0001 · C-0005 interview', 0, 10),
    meeting('ev2', 'Team stand-up', 0, 9, 15, { joinUrl: null, location: 'Room 4' }),
    meeting('ev3', 'Panel interview', 0, 14, 45, { preview: 'Second round for C-0006 (REQ-0001).' }),
    meeting('ev4', 'REQ-0001 · C-0006 debrief', 1, 11, 30),
    meeting('ev5', 'Hiring sync with HR Manager 1', 2, 15),
    meeting('ev6', 'Recruiting fair', 3, 0, 0, { isAllDay: true, start: hours(3, 0), end: hours(4, 0), location: 'Convention centre', joinUrl: null }),
    meeting('ev7', 'REQ-0002 kickoff', -1, 13),
  ];

  const jdFiles = new Map<string, Uint8Array>();

  return {
    listJds: async () => structuredClone(jds),
    readJdVersion: async (id) => jds.find((j) => j.id === id)?.rowVersion ?? null,
    // A JD uploaded as a file here keeps its bytes, so the page shows it as it came.
    downloadJdFile: async (id) => jdFiles.get(id) ?? null,
    updateJdText: async (id, text) => {
      const j = jds.find((x) => x.id === id)!;
      Object.assign(j, { text, rowVersion: String(Number(j.rowVersion ?? '0') + 1) });
    },
    decideJd: async (req) => {
      const j = jds.find((x) => x.id === req.jdVersionId);
      if (!j || j.status !== 'Proposed') return { result: 'refused', message: 'This JD version is no longer Proposed.' };
      if (req.decision === 'Approve') {
        for (const other of jds) if (other.status === 'Approved') other.status = 'Superseded';
        Object.assign(j, { status: 'Approved', approvedBy: users.u1, approvedAt: new Date().toISOString() });
      } else j.status = 'Draft';
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', req.decision, null, null, req.actorId, 'App', new Date().toISOString()), artifact: 'JD version', artifactVersion: j.version, comment: req.comment });
      return { result: 'ok', message: 'Done.' };
    },
    listBriefs: async () => structuredClone(briefs),
    // Web research (ADR 0008), synthetic: example.com sources stand in for real pages.
    loadBrief: async () => ({
      findings: [
        { id: 'f1', text: 'According to Example Labour Report, there are about 420 open senior platform roles in Toronto (public web sources).', category: 'Availability', confidence: 'Medium', citation: 'Example Labour Report https://labour.example.com/platform-toronto', dataPointId: 'd1' },
        { id: 'f2', text: 'According to Example Salary Guide, median pay for the level is around 130,000 CAD per year (public web sources).', category: 'Pay', confidence: 'High', citation: 'Example Salary Guide https://salaries.example.com/platform', dataPointId: 'd2' },
        { id: 'f3', text: 'Kubernetes with Terraform together is scarce.', category: 'Scarce skills', confidence: 'Low', citation: null, dataPointId: 'gone' },
      ],
      dataPoints: [
        {
          id: 'd1', name: 'REQ-0001 market fetch 1 Open roles', metric: 'Open roles', value: 420, currency: null, unit: 'roles', skill: null, location: 'Toronto',
          sourceName: 'Example Labour Report', sourceUrl: 'https://labour.example.com/platform-toronto', quote: 'About 420 senior platform engineering roles are open in Toronto.', asOf: '2026-09-30',
        },
        {
          id: 'd2', name: 'REQ-0001 market fetch 2 Median pay', metric: 'Median pay', value: 135000, currency: 'CAD', unit: 'per year', skill: null, location: 'Toronto',
          sourceName: 'Example Salary Guide', sourceUrl: 'https://salaries.example.com/platform', quote: 'The median salary is $135,000 per year.', asOf: '2026-09-01',
        },
        {
          id: 'd3', name: 'REQ-0001 market fetch 3 Scarcity / Terraform', metric: 'Scarcity', value: 38, currency: null, unit: 'percent', skill: 'Terraform', location: 'Canada',
          sourceName: 'Example Skills Index', sourceUrl: 'https://skills.example.com/terraform', quote: 'Terraform appears in 38% of postings.', asOf: '2026-08',
        },
      ],
      fetch: {
        id: 'mf1', fetchedAt: '2026-11-09T16:10:00Z', source: 'GTAOS assistant (web search)', kept: 3, dropped: 1,
        droppedReasons: "Average pay 150000: quote not in the agent's reply",
      },
    }),
    // No prompt runs in the local preview, so the chat answers by its fixed rules.
    askAssistant: async () => ({ result: 'failed', answer: '', promptVersion: null, message: 'the prompt does not run in the local preview' }),
    acknowledgeBrief: async (req) => {
      const b = briefs.find((x) => x.id === req.marketBriefId);
      if (!b || b.status !== 'Proposed') return { result: 'refused', message: 'This brief is no longer Proposed.' };
      Object.assign(b, { status: 'Acknowledged', acknowledgedBy: users.u2, acknowledgedAt: new Date().toISOString() });
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', 'Acknowledge', null, null, req.actorId, 'App', new Date().toISOString()), artifact: 'Market brief', artifactVersion: b.version });
      return { result: 'ok', message: 'Done.' };
    },
    listAllMyScorecards: async (userId) =>
      scorecards
        .filter((c) => c.interviewerId === userId && c.applicationId && c.kitId)
        .map((c) => ({
          id: c.id,
          requisitionId: 'r1',
          requisitionCode: 'REQ-0001',
          requisitionName: 'Platform Engineer (synthetic)',
          applicationId: c.applicationId!,
          candidateCode: code(c.applicationId!),
          kitId: c.kitId!,
          kitVersion: 1,
          criteriaVersionId: 'cv1',
          interviewerId: c.interviewerId,
          submitted: c.submitted,
          dueAt: c.dueAt,
          submittedAt: c.submittedAt,
          overallNotes: c.overallNotes,
          rowVersion: rowVersion(c.id),
        })),
    listMyScorecards: async (_req, userId) =>
      scorecards
        .filter((c) => c.interviewerId === userId && c.applicationId && c.kitId)
        .map((c) => ({
          id: c.id,
          applicationId: c.applicationId!,
          candidateCode: code(c.applicationId!),
          kitId: c.kitId!,
          kitVersion: 1,
          criteriaVersionId: 'cv1',
          interviewerId: c.interviewerId,
          submitted: c.submitted,
          dueAt: c.dueAt,
          submittedAt: c.submittedAt,
          overallNotes: c.overallNotes,
          rowVersion: rowVersion(c.id),
        }))
        .sort((a, b) => Number(a.submitted) - Number(b.submitted) || a.candidateCode.localeCompare(b.candidateCode)),
    loadScorecard: async (_req, card) => ({
      entries: items
        .filter((i) => i.scorecardId === card.id && i.criterionId)
        .map((i) => ({ criterionId: i.criterionId!, itemId: i.id, rating: i.rating, evidenceHeard: i.evidenceHeard ?? '' })),
      criteria: criteriaRows.slice(0, 3).map((k) => ({ id: k.id, text: k.text, mustHave: k.mustHave, ordinal: k.ordinal })),
      questions: structuredClone(kitQuestions),
    }),
    readScorecardState: async (id) => ({ rowVersion: rowVersion(id), submitted: !!scorecards.find((c) => c.id === id)?.submitted }),
    saveScorecard: async (_req, card, entries, _criteria, notes, submit) => {
      for (const e of entries) {
        const existing = items.find((i) => i.id === e.itemId);
        if (existing) Object.assign(existing, { rating: e.rating, evidenceHeard: e.evidenceHeard });
        else items.push({ id: `i${items.length + 1}`, scorecardId: card.id, criterionId: e.criterionId, rating: e.rating, evidenceHeard: e.evidenceHeard });
      }
      const c = scorecards.find((x) => x.id === card.id)!;
      Object.assign(c, { overallNotes: notes }, submit ? { submitted: true, submittedAt: new Date().toISOString() } : {});
      bump(card.id);
    },
    listPeople: async () => Object.entries(people).map(([id, name]) => ({ id, name })),
    createScorecard: async (card) => {
      scorecards.push({ id: `s${scorecards.length + 1}`, applicationId: card.applicationId, kitId: card.kitId, interviewerId: card.interviewerId, submitted: false, dueAt: card.dueAt, submittedAt: null, overallNotes: null });
    },
    removeScorecard: async (id) => {
      if (items.some((i) => i.scorecardId === id)) throw new Error('This interviewer has already saved ratings; the scorecard cannot be removed.');
      scorecards.splice(scorecards.findIndex((c) => c.id === id), 1);
    },
    listKits: async () => structuredClone(kits),
    loadKit: async (_req, kit) => ({
      questions: structuredClone(kit.id === 'kit2' ? kitQuestions : kitQuestions.slice(0, 1)),
      criteria: criteriaRows.slice(0, 2).map((k) => ({ id: k.id, text: k.text, mustHave: k.mustHave, ordinal: k.ordinal })),
      applications: board.applications.map((c) => ({ id: c.id, code: c.code })),
    }),
    readKitQuestionVersion: async (id) => kitQuestions.find((q) => q.id === id)?.rowVersion ?? null,
    updateKitQuestion: async (id, edit) => {
      const q = kitQuestions.find((x) => x.id === id);
      if (!q) throw new Error('Question not found');
      Object.assign(q, edit, { rowVersion: String(Number(q.rowVersion ?? '0') + 1) });
    },
    createKitQuestion: async (_req, _kit, criterionId, ordinal, edit) => {
      kitQuestions.push({ id: `kq${kitQuestions.length + 100}`, kind: 'Question', criterionId, applicationId: null, gapReason: null, ordinal, ...edit, levelId: edit.levelId ?? null, rowVersion: '1' });
    },
    deleteKitQuestion: async (id) => {
      kitQuestions.splice(kitQuestions.findIndex((q) => q.id === id), 1);
    },
    listLevels: async () => structuredClone([...levels].sort((a, b) => a.ordinal - b.ordinal)),
    addLevel: async (_id, input) => {
      if (levels.some((l) => l.name.toLowerCase() === input.name.trim().toLowerCase())) throw new Error(`There is already a level called ${input.name.trim()}.`);
      levels.push({ id: `lv${levels.length + 10}`, ordinal: Math.max(0, ...levels.map((l) => l.ordinal)) + 1, ...input, name: input.name.trim(), roundType: input.roundType ?? 'Interview' });
    },
    updateLevel: async (id, input) => {
      const level = levels.find((l) => l.id === id)!;
      Object.assign(level, { ...input, name: input.name.trim(), roundType: input.roundType ?? level.roundType });
    },
    reorderLevels: async (ids) => {
      ids.forEach((id, i) => Object.assign(levels.find((l) => l.id === id)!, { ordinal: i + 1 }));
    },
    deleteLevel: async (id) => {
      if (interviews.some((v) => v.levelId === id)) throw new Error('This level has interviews. Cancel them first; a level with interviews stays.');
      levels.splice(levels.findIndex((l) => l.id === id), 1);
    },
    listInterviews: async () => structuredClone(interviews),
    listMyInterviews: async (userId) =>
      interviews
        .filter((v) => v.interviewerId === userId)
        .map((v) => ({
          ...structuredClone(v),
          requisitionCode: 'REQ-0001',
          roleTitle: detail.name,
          candidateCode: board.applications.find((c) => c.id === v.applicationId)?.code ?? '',
          level: levels.find((l) => l.id === v.levelId)?.name ?? '',
        })),
    scheduleInterview: async (input) => {
      const app = board.applications.find((c) => c.id === input.applicationId);
      if (app?.queue !== 'Interview') throw new Error(`Only a candidate in the Interview queue can be scheduled; this one is in ${app?.queue ?? 'Unscreened'}.`);
      interviews.push({
        id: `iv${interviews.length + 10}`, requisitionId: input.requisitionId, applicationId: input.applicationId, levelId: input.levelId, interviewerId: input.interviewerId,
        scheduledAt: input.scheduledAt, status: 'Scheduled', kitId: input.kitId, rating: null, recommendation: null, feedback: null, submittedAt: null, rowVersion: '1',
      });
      log.push({ ...entry(`l${log.length + 1}`, 'Transition', 'Schedule', null, 'Scheduled', input.actorId, 'App', new Date().toISOString()), applicationId: input.applicationId, artifact: 'Interview' });
    },
    rescheduleInterview: async (id, change) => {
      const v = interviews.find((x) => x.id === id)!;
      if (v.status !== 'Scheduled') throw new Error('Only a scheduled interview can be moved.');
      Object.assign(v, change);
    },
    cancelInterview: async (id, actorId, reason) => {
      const v = interviews.find((x) => x.id === id)!;
      if (v.status !== 'Scheduled') throw new Error(`Cancel is not allowed from '${v.status}' on Interview.`);
      v.status = 'Cancelled';
      log.push({ ...entry(`l${log.length + 1}`, 'Transition', 'Cancel', 'Scheduled', 'Cancelled', actorId, 'App', new Date().toISOString()), applicationId: v.applicationId, artifact: 'Interview', comment: reason });
    },
    submitFeedback: async (id, fb, actorId) => {
      const v = interviews.find((x) => x.id === id)!;
      if (v.status !== 'Scheduled') throw new Error(`SubmitFeedback is not allowed from '${v.status}' on Interview.`);
      if (!fb.feedback.trim()) throw new Error('Write the feedback before submitting: what you heard that supports your recommendation.');
      if (isScreen(levels.find((l) => l.id === v.levelId))) {
        const problems = formProblems(roundQuestions.filter((q) => q.levelId === v.levelId), answersOf(screeningAnswers, v.id));
        if (Object.keys(problems).length) throw new Error('The screening form is not complete.');
      }
      Object.assign(v, { recommendation: fb.recommendation, feedback: fb.feedback.trim(), status: 'Feedback submitted', submittedAt: new Date().toISOString() });
      log.push({ ...entry(`l${log.length + 1}`, 'Transition', 'SubmitFeedback', 'Scheduled', 'Feedback submitted', actorId, 'App', new Date().toISOString()), applicationId: v.applicationId, artifact: 'Interview' });
    },
    listStandardQuestions: async () => structuredClone([...standardQuestions].sort((a, b) => a.ordinal - b.ordinal)),
    saveStandardQuestion: async (id, input) => {
      if (id) Object.assign(standardQuestions.find((q) => q.id === id)!, input);
      else standardQuestions.push({ ...input, id: `sq${standardQuestions.length + 100}`, ordinal: Math.max(0, ...standardQuestions.map((q) => q.ordinal)) + 1 });
    },
    deleteStandardQuestion: async (id) => {
      standardQuestions.splice(standardQuestions.findIndex((q) => q.id === id), 1);
    },
    reorderStandardQuestions: async (ids) => {
      ids.forEach((id, i) => Object.assign(standardQuestions.find((q) => q.id === id) ?? {}, { ordinal: i + 1 }));
    },
    listRoundQuestions: async () => structuredClone([...roundQuestions].sort((a, b) => a.ordinal - b.ordinal)),
    addRoundQuestions: async (_req, levelId, questions) => {
      let ordinal = Math.max(0, ...roundQuestions.filter((q) => q.levelId === levelId).map((q) => q.ordinal));
      for (const q of questions) roundQuestions.push({ ...q, id: `rq${roundQuestions.length + 1}`, ordinal: ++ordinal, levelId });
    },
    updateRoundQuestion: async (id, input) => {
      Object.assign(roundQuestions.find((q) => q.id === id)!, input);
    },
    deleteRoundQuestion: async (id) => {
      if (screeningAnswers.some((a) => a.questionId === id)) throw new Error('This question has answers on a screen, so it stays.');
      roundQuestions.splice(roundQuestions.findIndex((q) => q.id === id), 1);
    },
    listScreeningAnswers: async () => structuredClone(screeningAnswers),
    saveScreeningAnswers: async (interview, answers, actorId) => {
      if (interview.status !== 'Scheduled') throw new Error('A submitted screen cannot be changed.');
      for (const { question, answer } of answers) {
        const at = screeningAnswers.findIndex((a) => a.interviewId === interview.id && a.questionId === question.id);
        if (at >= 0) screeningAnswers.splice(at, 1);
        if (answer.trim()) {
          screeningAnswers.push({
            id: `sa${screeningAnswers.length + 1}`, interviewId: interview.id, applicationId: interview.applicationId, questionId: question.id, question: question.text,
            answerType: question.answerType, answer: answer.trim(), answeredBy: actorId, answeredAt: new Date().toISOString(),
          });
        }
      }
    },
    saveApplicationAnswers: async (_req, applicationId, answers, actorId) => {
      for (const { question, answer } of answers) {
        const at = screeningAnswers.findIndex((a) => a.interviewId === null && a.applicationId === applicationId && a.questionId === question.id);
        if (at >= 0) screeningAnswers.splice(at, 1);
        if (answer.trim()) {
          screeningAnswers.push({
            id: `sa${screeningAnswers.length + 1}`, interviewId: null, applicationId, questionId: question.id, question: question.text,
            answerType: question.answerType, answer: answer.trim(), answeredBy: actorId, answeredAt: new Date().toISOString(),
          });
        }
      }
    },
    decideKit: async (req) => {
      const k = kits.find((x) => x.id === req.interviewKitId);
      if (!k || k.status !== 'Proposed') return { result: 'refused', message: 'This kit is no longer Proposed.' };
      if (req.decision === 'Publish') Object.assign(k, { status: 'Published', publishedBy: users.u1, publishedAt: new Date().toISOString() });
      else k.status = 'Draft';
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', req.decision, null, null, req.actorId, 'App', new Date().toISOString()), artifact: 'Interview kit', artifactVersion: k.version, comment: req.comment });
      return { result: 'ok', message: 'Done.' };
    },
    loadRatings: async () => ratings(),
    recordOutcome: async (req) => {
      if (outcomes.some((o) => o.applicationId === req.applicationId && o.kitId === req.interviewKitId)) {
        return { result: 'refused', message: 'An outcome is already recorded for this candidate.' };
      }
      outcomes.push({ applicationId: req.applicationId, kitId: req.interviewKitId, decision: req.decision, reason: req.reason, actorId: req.actorId, at: new Date().toISOString() });
      log.push({ ...entry(`l${log.length + 1}`, 'Outcome', req.decision, null, null, req.actorId, 'App', new Date().toISOString()), applicationId: req.applicationId, comment: req.reason });
      return { result: 'ok', message: 'Done.' };
    },
    listCriteriaVersions: async () => structuredClone(versions),
    loadCriteria: async (id) => structuredClone(id === 'cv2' ? criteriaRows : criteriaRows.slice(0, 2)),
    loadJdText: async () => jdText,
    readCriterionVersion: async (id) => criteriaRows.find((k) => k.id === id)?.rowVersion ?? null,
    addCriterion: async (_req, _version, ordinal, edit) => {
      criteriaRows.push({ id: `k${criteriaRows.length + 1}`, ordinal, ...edit, sourceQuote: null, flag: 'None', flagReason: null, includedInLock: true, rowVersion: '1' });
    },
    updateCriterion: async (id, edit) => {
      const k = criteriaRows.find((x) => x.id === id);
      if (!k) throw new Error('Criterion not found');
      Object.assign(k, edit, { rowVersion: String(Number(k.rowVersion ?? '0') + 1) });
    },
    reopenCriteria: async (req) => {
      const v = versions.find((x) => x.id === req.criteriaVersionId);
      const newest = [...versions].sort((a, b) => b.version - a.version)[0];
      if (!v || v.status !== 'Locked' || newest?.id !== v.id) return { result: 'refused', message: 'This is not the newest locked version any more.' };
      // The fake keeps one list of criteria for cv2; the copy takes that id, and the locked one keeps its number.
      Object.assign(v, { id: `cv${v.version}locked` });
      versions.unshift({ ...v, id: 'cv2', version: v.version + 1, status: 'Proposed', lockedById: null, lockedAt: null });
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', 'ReopenCriteria', null, null, req.actorId, 'App', new Date().toISOString()), artifact: 'Criteria version', artifactVersion: v.version + 1 });
      return { result: 'ok', message: `Criteria v${v.version + 1} is ready to edit and lock.` };
    },
    decideCriteria: async (req) => {
      const v = versions.find((x) => x.id === req.criteriaVersionId);
      if (!v || v.status !== 'Proposed') return { result: 'refused', message: 'This version is no longer Proposed.' };
      if (req.decision === 'LockCriteria') {
        for (const k of criteriaRows) k.includedInLock = !req.leaveOutIds.includes(k.id);
        Object.assign(v, { status: 'Locked', lockedById: req.actorId, lockedAt: new Date().toISOString() });
      } else {
        v.status = 'Draft';
      }
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', req.decision, null, null, req.actorId, 'App', new Date().toISOString()), artifact: 'Criteria version', artifactVersion: v.version, comment: req.comment });
      return { result: 'ok', message: 'Done.' };
    },
    // REQ-0001 is the full case file; the others are the dashboard's lighter ones.
    loadHome: async (id) => {
      if (id === 'r1') return home();
      const known = (await allRequisitions()).find((h) => h.requisition.id === id);
      if (known) return known;
      // One opened in this session: a new Draft with nothing in its case file yet.
      const r = requisitions.find((x) => x.id === id);
      const h = home();
      if (!r) return h;
      return { ...h, requisition: { ...h.requisition, id: r.id, code: r.code, name: r.name, status: 'Draft' }, jd: null, criteria: null, brief: null, kit: null, applications: [], log: [], cards: [], scorecards: { submitted: 0, pending: 0 } };
    },
    loadAllRequisitions: allRequisitions,
    requisitionTransition: async (_id, action, actorId, comment) => {
      const from = status;
      if (action === 'AllScorecardsIn' && status !== 'Interviewing') throw new Error('ta_Transition: not allowed');
      if (action === 'CloseRequisition' && status !== 'Decision pending') throw new Error('ta_Transition: not allowed');
      status = action === 'AllScorecardsIn' ? 'Decision pending' : 'Closed';
      run.rowVersion = String(Number(run.rowVersion) + 1);
      log.push({ ...entry(`l${log.length + 1}`, 'Transition', action, from, status, actorId, 'App', new Date().toISOString()), comment });
      return { from, to: status };
    },
    readRun: async () => ({ ...run }),
    clearAction: async () => {
      run.requestedAction = null;
      run.rowVersion = String(Number(run.rowVersion) + 1);
    },
    requestAction: async (_id: string, action: AiAction) => {
      run.requestedAction = action;
      run.rowVersion = String(Number(run.rowVersion) + 1);
      setTimeout(() => {
        run.requestedAction = null;
        run.lastRun = `${action}: done (fake data)`;
        run.rowVersion = String(Number(run.rowVersion) + 1);
        log.push(entry(`l${log.length + 1}`, 'Transition', action, null, null, 'u2', 'Flow', new Date().toISOString()));
      }, 1500);
    },
    currentUserId: async () => 'u1',
    userName: async (id) => (people as Record<string, string>)[id] ?? null,
    listRequisitions: async () => structuredClone(requisitions),
    createRequisition: async (input, jd) => {
      const n = requisitions.length + 1;
      const id = `r${n}x`;
      requisitions.push({ id, code: `REQ-${String(n).padStart(4, '0')}`, name: input.name, status: 'Draft' });
      if (jd.kind === 'text' && !jd.text.trim()) throw new Error('Paste the job description.');
      return id;
    },
    updateRequisition: async (id, input) => {
      if (id === 'r1') Object.assign(detail, input);
      const r = requisitions.find((x) => x.id === id);
      if (r) r.name = input.name;
    },
    deleteRequisition: async (id) => {
      const r = requisitions.find((x) => x.id === id);
      const s = id === 'r1' ? status : (r?.status ?? null);
      if (s !== 'Draft') throw new Error(`This requisition is in ${s}. Only a Draft requisition can be deleted; close it instead, which keeps its history.`);
      requisitions.splice(requisitions.indexOf(r!), 1);
    },
    addJdVersion: async (_id, jd) => {
      const version = Math.max(...jds.map((j) => j.version)) + 1;
      // A file stays unread here: the real app's TA - Auto read JD file fills the text.
      const [text, fileName] = jd.kind === 'text' ? [jd.text, null] : ['', jd.file.name];
      if (jd.kind === 'file') jdFiles.set(`jd${version}x`, new Uint8Array(await jd.file.arrayBuffer()));
      jds.unshift({ id: `jd${version}x`, version, kind: 'Original', status: 'Draft', basedOnId: null, text, changeSummary: null, approvedBy: null, approvedAt: null, promptVersion: null, model: null, rowVersion: '1', fileName });
    },
    uploadResume: async () => undefined,
    loadResume: async (applicationId) => ({
      id: `res-${applicationId}`,
      fileName: null,
      redactedText: `[NAME]\n[EMAIL] · [PHONE] · [CITY]\n\nSummary\nCloud engineer with 6 years on Azure: landing zones, AKS and Terraform.\n\nExperience\nSenior cloud engineer, [EMPLOYER], 2021 to now\n- Built the Azure landing zone for 40 subscriptions with Terraform and policy as code.\n- Ran AKS clusters for 30 services; cut deployment time from a day to an hour with GitHub Actions.`,
      parseStatus: 'Parsed',
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    }),
    downloadResumeFile: async () => null,
    logResumeView: async (_id, applicationId, actorId) => {
      log.push({ ...entry(`l${log.length + 1}`, 'Access', 'ViewOriginalResume', null, null, actorId, 'App', new Date().toISOString()), applicationId });
    },
    addTeamMember: async (id, userId, role) => {
      const name = (people as Record<string, string>)[userId] ?? 'Someone';
      if (id === 'r1' && ((role === 'Hiring manager' && detail.hiringManagerId === userId) || (role === 'Recruiter' && detail.recruiterId === userId)))
        throw new Error(`${name} is already the primary ${role.toLowerCase()}.`);
      if (team.some((m) => m.userId === userId && m.role === role)) throw new Error(`${name} is already on the team as ${role.toLowerCase()}.`);
      if (id === 'r1') team.push({ id: `t${team.length + 10}`, userId, role });
    },
    removeTeamMember: async (memberId) => {
      const i = team.findIndex((m) => m.id === memberId);
      if (i >= 0) team.splice(i, 1);
    },
    makePrimary: async (_id, memberId) => {
      const m = team.find((x) => x.id === memberId);
      if (!m || m.role === 'Coordinator') throw new Error('Only a hiring manager or recruiter can be made primary.');
      const key = m.role === 'Hiring manager' ? 'hiringManagerId' : 'recruiterId';
      [detail[key], m.userId] = [m.userId, detail[key]];
    },
    setApplicationRecruiter: async (id, recruiterId) => {
      if (recruiterId) owners.set(id, recruiterId);
      else owners.delete(id);
    },
    removeApplication: async (id) => {
      const a = board.applications.find((x) => x.id === id);
      if (!a) throw new Error('That application was not found.');
      if (scorecards.some((c) => c.applicationId === id)) throw new Error('Interviewers are assigned. Remove their pending scorecards first, or put the application on hold.');
      if (a.queue && a.queue !== 'Unscreened') throw new Error(`It has been screened (${a.queue}). Put it on hold or record a Close outcome instead, with a reason.`);
      board.applications.splice(board.applications.indexOf(a), 1);
    },
    listTasks: async (ownerId) => structuredClone(tasks.filter((t) => t.ownerId === ownerId)),
    createTask: async (ownerId, input) => {
      const id = `t${tasks.length + 10}`;
      tasks.unshift({ id, ownerId, status: 'Open', completedAt: null, createdAt: new Date().toISOString(), ...input });
      return id;
    },
    updateTask: async (id, input) => {
      Object.assign(tasks.find((t) => t.id === id) ?? {}, input);
    },
    setTaskStatus: async (id, status) => {
      Object.assign(tasks.find((t) => t.id === id) ?? {}, { status, completedAt: status === 'Done' ? new Date().toISOString() : null });
    },
    deleteTask: async (id) => {
      const i = tasks.findIndex((t) => t.id === id);
      if (i >= 0) tasks.splice(i, 1);
    },
    listCalendarEvents: async (start, end) => structuredClone(calendar.filter((e) => e.end > start && e.start < end)),
    myMailbox: async () => 'hr.manager1@demo.test',
    listMailFolders: async (mailbox) => {
      if (!mailbox.endsWith('@demo.test')) throw new Error('You do not have access to that mailbox.');
      return [
        { id: 'f-inbox', path: 'Inbox' },
        { id: 'f-linkedin', path: 'Inbox / LinkedIn applicants' },
        { id: 'f-referrals', path: 'Inbox / Referrals' },
        { id: 'f-archive', path: 'Archive' },
      ];
    },
    listInboxSources: async () => structuredClone(inboxSources),
    addInboxSource: async (input, recruiterId) => {
      inboxSources.push({ id: `s${inboxSources.length + 10}`, recruiterId, ...input, active: true, checkedUpTo: null, lastRun: null });
    },
    setInboxSourceRules: async (id, rules) => {
      const s = inboxSources.find((x) => x.id === id);
      if (s) s.rules = structuredClone(rules);
    },
    setInboxSourceActive: async (id, active) => {
      const s = inboxSources.find((x) => x.id === id);
      if (s) s.active = active;
    },
    removeInboxSource: async (id) => {
      const i = inboxSources.findIndex((x) => x.id === id);
      if (i >= 0) inboxSources.splice(i, 1);
    },
    listInboxMessages: async () => structuredClone(inboxMessages),
    checkInbox: async () => ({ added: 0 }),
    assignInboxMessage: async (id, requisitionId) => {
      const m = inboxMessages.find((x) => x.id === id);
      if (!m?.attachmentName) throw new Error('This email has no resume to add.');
      // The real app's TA - Inbox import does this a few seconds later.
      Object.assign(m, { requisitionId, status: 'Imported', detail: 'Added C-0099 (synthetic)', applicationId: 'c1' });
    },
    dismissInboxMessage: async (id) => {
      const m = inboxMessages.find((x) => x.id === id);
      if (m) m.status = 'Dismissed';
    },
    loadBoard: async () => structuredClone(board),
    readQueue: async (id): Promise<QueueState> => {
      const c = board.applications.find((x) => x.id === id);
      return { queue: c?.queue ?? null, rowVersion: c?.rowVersion ?? null };
    },
    addCandidate: async (_requisitionId, file) => {
      if (!file.name) throw new Error('Choose a resume file.');
      const n = board.applications.length + 1;
      const code = `C-${String(n).padStart(4, '0')}`;
      board.applications.push({ id: `c${n}`, candidateId: `p${n}`, code, queue: 'Unscreened', currentEvidenceVersionId: null, rowVersion: '1' });
      return code;
    },
    addExistingCandidate: async (_requisitionId, candidateId) => {
      const person = (await allRequisitions()).flatMap((h) => h.applications).find((a) => a.candidateId === candidateId);
      if (!person) throw new Error('That candidate was not found.');
      if (board.applications.some((a) => a.candidateId === candidateId)) throw new Error(`${person.code} has already applied to this requisition.`);
      const n = board.applications.length + 1;
      board.applications.push({ id: `c${n}`, candidateId, code: person.code, queue: 'Unscreened', currentEvidenceVersionId: null, rowVersion: '1' });
      return person.code;
    },
    listVideoInterviews: async (requisitionId) => (requisitionId === 'r1' ? structuredClone(videoInterviews) : []),
    withdrawVideoInterview: async (id, _actorId, reason) => {
      const v = videoInterviews.find((x) => x.id === id);
      if (!v || (v.status !== 'Invited' && v.status !== 'In progress')) throw new Error(`Withdraw is not allowed from '${v?.status ?? ''}' on VideoInterview.`);
      const from = v.status;
      v.status = 'Withdrawn';
      log.push({
        ...entry(`l${log.length + 1}`, 'Transition', 'Withdraw', from, 'Withdrawn', 'u2', 'App', new Date().toISOString()),
        applicationId: v.applicationId,
        comment: reason,
        artifact: 'Video interview',
      });
    },
    // Watchlists (ADR 0012): two invented entries, and C-0003 hit by one of them.
    async readWatchlistFlag(candidateId) {
      return structuredClone(watchFlags.get(candidateId) ?? { ...NO_FLAG, status: 'Clear', entries: watchEntries.length, checkedAt: '2026-11-20T09:00:00Z' });
    },
    async decideWatchlist(candidateId, decision, reason, actorId) {
      const flag = watchFlags.get(candidateId);
      const applicationId = board.applications.find((a) => a.candidateId === candidateId)?.id ?? null;
      if (!actorId) throw new Error('A watchlist decision is a person\'s: it needs the actor.');
      if (!flag || (flag.status !== 'Match' && flag.status !== 'Possible match')) throw new Error('There is no watchlist hit to decide on.');
      if (decision === 'Cleared' && !reason.trim()) throw new Error('Say why the hit is cleared.');
      const before = flag.decision ?? flag.status;
      Object.assign(flag, { decision, reason: reason.trim() || null, decidedBy: actorId, decidedAt: new Date().toISOString() });
      log.push({ ...entry(`l${log.length + 1}`, 'Decision', 'WatchlistDecision', before, decision, actorId, 'App', new Date().toISOString()), applicationId, comment: reason || null });
    },
    async listWatchlistEntries() {
      return watchEntries.map((e) => ({ ...e }));
    },
    async replaceWatchlist(list, entries, onProgress) {
      watchEntries = [...watchEntries.filter((e) => e.list !== list), ...entries.map((e, i) => ({ ...e, list, id: `w-${list}-${i}` }))];
      onProgress?.(entries.length, entries.length);
    },
    async recheckWatchlist() {
      return board.applications.length;
    },
    async loadFit(candidateId) {
      return structuredClone({ requestedAt: fitAsked.get(candidateId) ?? null, lastRun: fitAsked.has(candidateId) ? null : '2026-11-20T09:05:00Z', matches: fits.filter((m) => m.candidateId === candidateId) });
    },
    async requestFit(candidateId) {
      fitAsked.set(candidateId, new Date().toISOString());
    },
    async setMatchStatus(matchId, status) {
      const m = fits.find((x) => x.id === matchId);
      if (m) m.status = status;
    },
    transition: async (req: TransitionRequest): Promise<TransitionResult> => {
      const c = board.applications.find((x) => x.id === req.applicationId);
      if (!c) throw new Error('Candidate not found');
      const watch = c.candidateId ? watchFlags.get(c.candidateId) : undefined;
      if (req.action === 'MoveToInterview' && watch && watch.status !== 'Clear' && watch.decision !== 'Cleared') {
        throw new Error('This candidate has a watchlist hit: review it and record a decision before moving them to Interview.');
      }
      const from = c.queue ?? 'Unscreened';
      c.queue = req.action === 'MoveToInterview' ? 'Interview' : req.action === 'PutOnHold' ? 'Hold' : 'Needs review';
      c.rowVersion = String(Number(c.rowVersion ?? '0') + 1);
      log.push({ ...entry(`l${log.length + 1}`, 'Transition', req.action, from, c.queue, 'u2', 'App', new Date().toISOString()), applicationId: c.id, comment: req.comment });
      return { from, to: c.queue };
    },
  };
}

const NO_FLAG: WatchlistFlag = { status: null, hits: [], entries: null, checkedAt: null, decision: null, reason: null, decidedBy: null, decidedAt: null };

function entry(
  id: string,
  kind: LogRow['kind'],
  action: string,
  from: string | null,
  to: string | null,
  actorId: string | null,
  source: string,
  occurredAt: string,
): LogRow {
  return { id, kind, action, from, to, actorId, source, comment: null, artifact: null, artifactVersion: null, applicationId: null, occurredAt };
}

/** Another requisition for the list and dashboard, from a template home. Synthetic only. */
function fakeRequisition(
  template: HomeData,
  id: string,
  code: string,
  name: string,
  status: HomeData['requisition']['status'],
  openedAt: string,
  over: Omit<Partial<HomeData>, 'requisition'> & { requisition?: Partial<HomeData['requisition']> },
): HomeData {
  const { requisition, ...rest } = over;
  return {
    ...template,
    requisition: { ...template.requisition, id, code, name, status, openedAt, ...requisition },
    jd: null,
    criteria: null,
    brief: null,
    kit: null,
    applications: [],
    log: [],
    scorecards: { submitted: 0, pending: 0 },
    cards: [],
    interviews: [],
    team: [],
    ...rest,
  };
}

function fakeApplications(reqId: string, queues: Queue[]): HomeData['applications'] {
  return queues.map((queue, i): HomeData['applications'][number] => ({ id: `${reqId}-c${i + 1}`, candidateId: `${reqId}-p${i + 1}`, code: `C-${reqId.slice(1).padStart(2, '0')}${String(i + 1).padStart(2, '0')}`, queue }));
}

function outcomeRow(id: string, applicationId: string, action: string, occurredAt: string): LogRow {
  return {
    id,
    kind: 'Outcome',
    action,
    from: null,
    to: null,
    actorId: null,
    source: null,
    comment: null,
    artifact: null,
    artifactVersion: null,
    applicationId,
    occurredAt,
  };
}
