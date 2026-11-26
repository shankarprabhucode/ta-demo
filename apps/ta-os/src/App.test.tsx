// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';
import { createFakeData } from './data/fake';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderApp() {
  render(
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null }} />
    </FluentProvider>,
  );
}

async function openQueues() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Screening' }));
  return screen.findByRole('region', { name: 'Screening matrix' });
}

describe('App shell', () => {
  it('shows the requisition with its stage, people and the six tabs, and who is viewing', async () => {
    renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'REQ-0001 Platform Engineer (synthetic)' })).toBeTruthy();
    expect(await screen.findByText(/Hiring manager: HR Manager 1 \(synthetic\) \(you\)/)).toBeTruthy();
    const tabs = within(screen.getByRole('tablist', { name: 'Requisition pages' }));
    for (const name of ['Overview', 'Role', 'Screening', 'Candidates', 'Interviews', 'Activity']) expect(tabs.getByRole('tab', { name })).toBeTruthy();
    expect(tabs.getAllByRole('tab')).toHaveLength(6);
    // Ratings is a tab of each candidate, not of the requisition.
    expect(tabs.queryByRole('tab', { name: 'Ratings' })).toBeNull();
    expect(tabs.queryByRole('tab', { name: 'My scorecards' })).toBeNull();
    expect(await screen.findByText('HR Manager 1 (synthetic)', { selector: 'span' })).toBeTruthy();
    expect(screen.queryByText(/\bSoon\b/)).toBeNull();
  });
});

describe('Requisition overview', () => {
  it('shows the stage, what blocks the outcome, who acts next and the governance table', async () => {
    renderApp();
    const stage = await screen.findByRole('list', { name: 'Requisition stage' });
    expect(within(stage).getAllByRole('listitem').map((l) => l.textContent?.split(' · ')[0])).toEqual(['Draft', 'Criteria', 'Screening', 'Interviewing', 'Decision', 'Closed']);
    // One list of next actions: each decision once, with who has it; blocked ones last, saying what they wait on.
    const next = screen.getByRole('list', { name: 'Next actions' });
    const rows = within(next).getAllByRole('listitem');
    expect(within(rows.find((r) => r.textContent?.includes('Acknowledge market brief v1'))!).getByText(/^Recruiter 1 \(synthetic\) · recruiter/)).toBeTruthy();
    expect(within(next).getByText('Move 3 screened candidates to Interview or Hold')).toBeTruthy();
    const last = rows.at(-1)!;
    expect(within(last).getByText('Blocked')).toBeTruthy();
    expect(last.textContent).toMatch(/still pending from/);
    expect(screen.queryByRole('status', { name: 'Status' })).toBeNull();
    const flow = screen.getByRole('list', { name: 'Hiring workflow' });
    expect(within(within(flow).getByRole('listitem', { name: 'Criteria' })).getByText(/^v1 locked by HR Manager 1/)).toBeTruthy();
    expect(within(within(flow).getByRole('listitem', { name: 'Market brief' })).getByText('Needs your review')).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}T/)).toBeNull();
  });

  it('walks the workflow in order, JD first, each step with one next thing to do, and runs an AI step', async () => {
    renderApp();
    const flow = await screen.findByRole('list', { name: 'Hiring workflow' });
    expect(within(flow).getAllByRole('listitem').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Define the role',
      'Job description',
      'Criteria',
      'Interview questions',
      'Know the market',
      'Market brief',
      'Screen candidates',
      'Screening',
    ]);
    // Locked criteria offer no re-extract; the brief waiting on a person offers its review (domain/workflow.test.ts covers which is primary).
    expect(within(flow).queryByRole('button', { name: 'Extract criteria' })).toBeNull();
    expect(within(within(flow).getByRole('listitem', { name: 'Market brief' })).getByRole('button', { name: 'Review brief' })).toBeTruthy();
    fireEvent.click(within(flow).getByRole('button', { name: 'Run matching' }));
    expect(await screen.findByText(/Run matching is running/)).toBeTruthy();
  });

  it('writes activity as sentences and filters it', async () => {
    renderApp();
    const activity = await screen.findByRole('list', { name: 'Activity' });
    expect(within(activity).getByText('HR Manager 1 (synthetic) locked criteria v1')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Stage changes' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Activity' })).queryByText(/locked criteria/)).toBeNull());
    expect(screen.queryByText(/LockCriteria|StartScreening/)).toBeNull();
  });
});

describe('Screening matrix', () => {
  it('shows one column per must-have with evidence chips, grouped by queue, and no scores', async () => {
    const matrix = await openQueues();
    expect(within(matrix).getByRole('columnheader', { name: /Runs production/ })).toBeTruthy();
    const row = within(matrix).getByRole('row', { name: 'C-0003' });
    expect(within(row).getByText('Has an interviewer assigned')).toBeTruthy();
    expect(within(row).getAllByText('Unclear').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\b(score|rank(ed|ing)?|strongest)\b/i)).toBeNull();
  });

  it('explains why a criterion is unclear with its evidence rule', async () => {
    const matrix = await openQueues();
    fireEvent.click(within(within(matrix).getByRole('row', { name: 'C-0003' })).getByRole('button', { name: 'Why' }));
    expect(await screen.findByText('Why "Runs production Kubernetes clusters" is unclear')).toBeTruthy();
    expect(screen.getByText('Names production clusters they ran.')).toBeTruthy();
  });

  it('moves selected candidates only with a reason, and logs each move', async () => {
    const matrix = await openQueues();
    fireEvent.click(within(matrix).getByRole('checkbox', { name: 'Select C-0001' }));
    fireEvent.click(within(matrix).getByRole('checkbox', { name: 'Select C-0002' }));
    const bar = screen.getByRole('region', { name: 'Move candidates' });
    const move = within(bar).getByRole('button', { name: 'Move to Interview' }) as HTMLButtonElement;
    expect(move.disabled).toBe(true);
    fireEvent.change(within(bar).getByRole('textbox', { name: 'Reason' }), { target: { value: 'Evidence covers both must-haves' } });
    expect(move.disabled).toBe(false);
    fireEvent.click(move);
    expect(await screen.findByText(/Moved to Interview: C-0001, C-0002/)).toBeTruthy();
    await waitFor(() => expect(within(within(screen.getByRole('region', { name: 'Screening matrix' })).getByRole('row', { name: 'C-0002' })).getByText('Interview')).toBeTruthy());
  });

  it('keeps the board as a second view', async () => {
    await openQueues();
    fireEvent.click(screen.getByRole('radio', { name: 'Board' }));
    expect(await screen.findByRole('region', { name: 'Mixed' })).toBeTruthy();
  });
});

async function openCandidates() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Candidates' }));
  return screen.findByRole('region', { name: 'Candidates' });
}

/** Opens a candidate's page from the requisition's Candidates tab, on one of its tabs. */
async function openCandidate(code: string, tab?: string) {
  const list = await openCandidates();
  fireEvent.click(within(list).getByRole('button', { name: code }));
  const record = await screen.findByRole('region', { name: `Candidate ${code}` });
  if (tab) fireEvent.click(within(screen.getByRole('tablist', { name: `${code} sections` })).getByRole('tab', { name: tab }));
  return record;
}

describe('Requisition candidates', () => {
  it('lists every candidate by ID with each step and its next action, and no scores', async () => {
    const list = await openCandidates();
    const rows = within(list).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['C-0001', 'C-0002', 'C-0003', 'C-0004', 'C-0005', 'C-0006']);
    const header = within(list).getAllByRole('columnheader').map((h) => h.textContent);
    expect(header).toEqual(['Candidate', 'Screening', 'Stage', 'Recruiter', 'Interviewers & kit', 'Video', 'Outcome']);
    const c5 = within(within(list).getByRole('row', { name: 'C-0005' }));
    expect(c5.getByText('2 of 3 submitted')).toBeTruthy();
    expect(c5.getByText('Recruiter 1 (synthetic)')).toBeTruthy();
    const c4 = within(within(list).getByRole('row', { name: 'C-0004' }));
    expect(c4.getByText('Not matched yet')).toBeTruthy();
    expect(c4.getByRole('button', { name: 'Run matching' })).toBeTruthy();
    expect(c4.getByText('Move to Interview first.')).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('assigns a recruiter, moves a candidate with a reason, and sends the kit by adding an interviewer', async () => {
    let list = await openCandidates();
    fireEvent.click(within(within(list).getByRole('row', { name: 'C-0001' })).getByRole('button', { name: 'Assign recruiter for C-0001' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Recruiter 1 (synthetic)' }));
    expect(await screen.findByText('Recruiter 1 (synthetic) now owns C-0001.')).toBeTruthy();

    list = screen.getByRole('table', { name: 'Candidates' });
    fireEvent.click(within(within(list).getByRole('row', { name: 'C-0001' })).getByRole('button', { name: 'Move' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to interview' }));
    const move = await screen.findByRole('dialog');
    expect((within(move).getByRole('button', { name: 'Move to interview' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(move).getByRole('textbox', { name: /Reason/ }), { target: { value: 'Strong on Kubernetes operations' } });
    fireEvent.click(within(move).getByRole('button', { name: 'Move to interview' }));
    expect(await screen.findByText(/^C-0001: moved to Interview/)).toBeTruthy();

    const c6 = await within(screen.getByRole('table', { name: 'Candidates' })).findByRole('row', { name: 'C-0006' });
    fireEvent.click(within(c6).getByRole('button', { name: 'Add interviewer' }));
    const assign = await screen.findByRole('dialog');
    expect(within(assign).getByText(/kit v1/)).toBeTruthy();
  }, 20000);

  it('opens a candidate as a page with tabs: overview, then the evidence on Screening, then activity', async () => {
    const record = await openCandidate('C-0003');
    const sections = within(screen.getByRole('tablist', { name: 'C-0003 sections' }));
    expect(sections.getAllByRole('tab')).toHaveLength(6);
    for (const name of ['Overview', 'Resume', 'Screening', 'Video interview', 'Interviews', 'Activity']) expect(sections.getByRole('tab', { name })).toBeTruthy();
    expect(sections.getByRole('tab', { name: 'Overview', selected: true })).toBeTruthy();
    expect(await within(record).findByLabelText('Evidence by criterion')).toBeTruthy();
    expect(within(record).getByText('Panel 2 (synthetic)')).toBeTruthy();
    expect(within(record).getByText(/No outcome yet/)).toBeTruthy();
    fireEvent.click(sections.getByRole('tab', { name: 'Screening' }));
    expect(await within(record).findByText('C-0003 evidence v1 (criteria v1)')).toBeTruthy();
    expect(within(record).getByText(/Quote not found in the resume/)).toBeTruthy();
    fireEvent.click(sections.getByRole('tab', { name: 'Activity' }));
    expect(await within(record).findByRole('radiogroup', { name: 'Show' })).toBeTruthy();
  });

  it('moves a candidate from its Screening tab, with a reason', async () => {
    const record = await openCandidate('C-0002', 'Screening');
    const queue = await within(record).findByRole('region', { name: 'Queue' });
    const move = within(queue).getByRole('button', { name: 'Move to interview' }) as HTMLButtonElement;
    expect(move.disabled).toBe(true);
    fireEvent.change(within(queue).getByRole('textbox'), { target: { value: 'Strong platform work (synthetic)' } });
    fireEvent.click(move);
    expect(await within(record).findByText(/C-0002 moved from Mixed to Interview/)).toBeTruthy();
  });

  it('shows each video interview with its answers and flagged moments, never a count', async () => {
    const list = await openCandidates();
    const video = (code: string) => within(within(within(list).getByRole('row', { name: code })).getAllByRole('cell')[5]!);
    expect(video('C-0005').getByText('Submitted')).toBeTruthy();
    expect(video('C-0006').getByText('Invited')).toBeTruthy();
    fireEvent.click(within(list).getByRole('button', { name: 'C-0005' }));
    const record = await screen.findByRole('region', { name: 'Candidate C-0005' });
    fireEvent.click(within(screen.getByRole('tablist', { name: 'C-0005 sections' })).getByRole('tab', { name: 'Video interview' }));
    const answers = await within(record).findByRole('list', { name: 'Answers' });
    expect(within(answers).getByText('How do you test a data transformation?')).toBeTruthy();
    const second = within(answers).getByRole('listitem', { name: 'Answer 2' });
    expect(within(second).getByText('No face 0:30–0:36')).toBeTruthy();
    expect(within(second).getByText('Tab switched 1:02')).toBeTruthy();
    expect(within(within(answers).getByRole('listitem', { name: 'Answer 1' })).getByText('Nothing flagged')).toBeTruthy();
    // Submitted: nothing left to withdraw, and no number of flags anywhere.
    expect(within(record).queryByRole('button', { name: 'Withdraw invite' })).toBeNull();
    expect(within(record).queryByText(/\b\d+ flags?\b/i)).toBeNull();
  });

  it('withdraws an unfinished video interview with a reason', async () => {
    const list = await openCandidates();
    fireEvent.click(within(list).getByRole('button', { name: 'C-0006' }));
    const record = await screen.findByRole('region', { name: 'Candidate C-0006' });
    fireEvent.click(within(screen.getByRole('tablist', { name: 'C-0006 sections' })).getByRole('tab', { name: 'Video interview' }));
    fireEvent.click(await within(record).findByRole('button', { name: 'Withdraw invite' }));
    const dialog = await screen.findByRole('dialog');
    const withdraw = within(dialog).getByRole('button', { name: 'Withdraw invite' }) as HTMLButtonElement;
    expect(withdraw.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Role paused (synthetic)' } });
    fireEvent.click(withdraw);
    expect(await screen.findByText("C-0006's video interview was withdrawn. Their link no longer works.")).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'C-0006 summary' })).getByText('Withdrawn')).toBeTruthy());
    fireEvent.click(within(screen.getByRole('tablist', { name: 'C-0006 sections' })).getByRole('tab', { name: 'Activity' }));
    expect(await within(record).findByText(/withdrew C-0006's video interview/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to candidates' }));
    const back = await screen.findByRole('region', { name: 'Candidates' });
    expect(within(within(back).getByRole('row', { name: 'C-0006' })).getByText('Withdrawn')).toBeTruthy();
  });

  it("shows the candidate's applications on other requisitions", async () => {
    const list = await openCandidates();
    fireEvent.click(within(list).getByRole('button', { name: 'C-0001' }));
    const others = await screen.findByRole('list', { name: 'Other applications' });
    expect(within(others).getByText('REQ-0004 Cloud architect (synthetic)')).toBeTruthy();
  });

  it('adds a new candidate with a resume file', async () => {
    const list = await openCandidates();
    fireEvent.click(screen.getByRole('button', { name: 'Add candidate' }));
    const dialog = await screen.findByRole('dialog');
    const add = within(dialog).getByRole('button', { name: 'Add candidate' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    const file = new File(['synthetic resume'], 'synthetic-resume.pdf', { type: 'application/pdf' });
    fireEvent.change(within(dialog).getByLabelText('Resume file'), { target: { files: [file] } });
    fireEvent.click(add);
    expect(await screen.findByText(/C-0007 added to REQ-0001/)).toBeTruthy();
    await waitFor(() => expect(within(list).getByRole('row', { name: 'C-0007' })).toBeTruthy());
  });

  it('removes an application nobody has acted on, and says why the others stay', async () => {
    const list = await openCandidates();
    fireEvent.click(within(list).getByRole('button', { name: 'C-0003' }));
    const blocked = (await screen.findByRole('button', { name: 'Remove' })) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    expect(blocked.title).toMatch(/Interviewers are assigned/);
    // Next candidate walks the list in its order: C-0003 to C-0004.
    fireEvent.click(screen.getByRole('button', { name: 'Next candidate' }));
    expect(await screen.findByRole('region', { name: 'Candidate C-0004' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove application' }));
    expect(await screen.findByText('C-0004 was removed from REQ-0001.')).toBeTruthy();
    // Removing closes the candidate and goes back to the list, without it.
    const after = await screen.findByRole('region', { name: 'Candidates' });
    await waitFor(() => expect(within(after).queryByRole('row', { name: 'C-0004' })).toBeNull());
  });

  it('starts each candidate clean: a reason typed for one does not carry to the next', async () => {
    const record = await openCandidate('C-0001', 'Screening');
    fireEvent.change(within(record).getByLabelText(/Reason/), { target: { value: 'Strong Spark evidence' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next candidate' }));
    const next = await screen.findByRole('region', { name: 'Candidate C-0002' });
    expect((within(next).getByLabelText(/Reason/) as HTMLInputElement).value).toBe('');
  });

  it('uploads a newer resume for an application', async () => {
    const list = await openCandidates();
    fireEvent.click(within(list).getByRole('button', { name: 'C-0002' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Upload new resume' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Resume file'), { target: { files: [new File(['synthetic'], 'synthetic.pdf')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload resume' }));
    expect(await screen.findByText(/New resume uploaded for C-0002/)).toBeTruthy();
  });

  it('adds a candidate who applied to another requisition', async () => {
    const list = await openCandidates();
    fireEvent.click(screen.getByRole('button', { name: 'Add existing candidate' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Candidate' }));
    // C-0001 is already on this requisition, so it is not offered.
    expect(screen.queryByRole('option', { name: /^C-0001/ })).toBeNull();
    fireEvent.click(await screen.findByRole('option', { name: /^C-0401/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to REQ-0001' }));
    expect(await screen.findByText(/C-0401 now applies to REQ-0001 as well/)).toBeTruthy();
    await waitFor(() => expect(within(list).getByRole('row', { name: 'C-0401' })).toBeTruthy());
  });
});

/** The Role tab (job description, criteria, market brief), then one of its sections. */
async function openRoleSection(title: 'Job description' | 'Criteria' | 'Market brief') {
  fireEvent.click(await screen.findByRole('tab', { name: 'Role' }));
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${title}(,|$)`) }));
}

async function openCriteria() {
  renderApp();
  await openRoleSection('Criteria');
  return screen.findByLabelText('Criterion 4');
}

describe('Criteria review', () => {
  it('starts with the flagged criterion left out, and names each source sentence with no JD panel beside it', async () => {
    const flagged = await openCriteria();
    expect(within(flagged).getByText('Flagged: Discriminatory')).toBeTruthy();
    expect((within(flagged).getByRole('switch') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/^3 of 4 criteria go into the lock; 1 left out\./)).toBeTruthy();
    expect(screen.queryByRole('complementary', { name: 'Job description' })).toBeNull();
    expect(screen.getAllByText(/^From the JD: “/).length).toBeGreaterThan(0);
  });

  it('lists protected-ground wording in the JD by fixed rules, and which lines a flagged criterion covers', async () => {
    await openCriteria();
    const panel = await screen.findByRole('list', { name: 'Protected-ground wording' });
    const row = within(panel).getAllByRole('listitem').find((li) => /young, energetic digital native/.test(li.textContent ?? ''))!;
    expect(within(row).getByText('Age')).toBeTruthy();
    expect(within(row).getByText('Flagged as a criterion')).toBeTruthy();
    expect(within(row).getAllByText(/^(young|digital native)$/).map((m) => m.tagName)).toEqual(['MARK', 'MARK']);
    expect(screen.getByText(/JD lines use protected-ground wording; see above/)).toBeTruthy();
  });

  it('adds a criterion to the draft, checked like an edit, and puts it in the lock', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Add criterion' }));
    const dialog = () => within(screen.getByRole('dialog', { name: 'Add criterion' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Add criterion' }));
    expect(dialog().getByText('Enter the criterion text first.')).toBeTruthy();
    fireEvent.change(dialog().getByRole('textbox', { name: /Criterion/ }), { target: { value: 'Has run on-call for production services' } });
    fireEvent.click(dialog().getByRole('radio', { name: 'Nice to have' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Add criterion' }));
    expect(await screen.findByText('Criterion 5 added. It goes into the lock unless you switch it off.')).toBeTruthy();
    expect(await screen.findByText('Has run on-call for production services')).toBeTruthy();
    expect(screen.getByText(/^4 of 5 criteria go into the lock; 1 left out\./)).toBeTruthy();
    expect(screen.getByText('Added by a person')).toBeTruthy();
  });

  it('locks through the decision dialog and becomes read-only', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Lock criteria' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Left out: 4\. Young, energetic digital native/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lock criteria' }));
    expect(await screen.findByText('Criteria v2 locked.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Lock criteria' })).toBeNull());
    expect(screen.queryByRole('button', { name: /Edit criterion/ })).toBeNull();
  });

  it('needs a comment to request changes', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));
    expect(await within(dialog).findByText('Enter a comment first.')).toBeTruthy();
  });

  it('edits a criterion before the lock', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Edit criterion 3' }));
    const dialog = await screen.findByRole('dialog');
    const text = within(dialog).getByDisplayValue('Writes services in Go');
    fireEvent.change(text, { target: { value: 'Writes production services in Go' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Criterion 3 saved.')).toBeTruthy();
    expect(await within(screen.getByRole('group', { name: 'Criterion 3' })).findByText('Writes production services in Go')).toBeTruthy();
  });
});

async function openRatings(code = 'C-0005') {
  await openCandidate(code, 'Interviews');
  // The signed-in hiring manager also interviews C-0005 and has not submitted: look anyway.
  const anyway = screen.queryByRole('button', { name: 'Show ratings anyway' });
  if (anyway) fireEvent.click(anyway);
  return screen.findByRole('table', { name: 'Ratings side by side' });
}

describe('Your scorecard on the candidate page', () => {
  it('offers your own scorecard on Overview and opens it', async () => {
    const record = await openCandidate('C-0005');
    const mine = await within(record).findByRole('group', { name: 'Your scorecard' });
    expect(within(mine).getByText('Due Sun, Nov 8')).toBeTruthy();
    fireEvent.click(within(mine).getByRole('button', { name: 'Open' }));
    expect(await screen.findByText('Scorecard · C-0005')).toBeTruthy();
  });

  it('asks you to submit your own scorecard before showing the others, and lets you look anyway', async () => {
    await openCandidate('C-0005', 'Interviews');
    expect(await screen.findByText('Submit your scorecard first')).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Ratings side by side' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show ratings anyway' }));
    expect(await screen.findByRole('table', { name: 'Ratings side by side' })).toBeTruthy();
  });

  it('shows no scorecard prompt to someone who is not interviewing the candidate', async () => {
    const record = await openCandidate('C-0006');
    expect(within(record).queryByRole('group', { name: 'Your scorecard' })).toBeNull();
  });
});

describe('Ratings', () => {
  it('shows submitted ratings side by side with agreement, lists pending ones apart, and no figures', async () => {
    const table = await openRatings();
    expect(within(table).getByText('Panel 1 (synthetic)')).toBeTruthy();
    expect(within(table).getByText('Only edited existing modules.')).toBeTruthy();
    expect(within(table).getByText('Differ on a must-have')).toBeTruthy();
    expect(within(table).queryByText('HR Manager 1 (synthetic)')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Pending scorecards' })).getByText('HR Manager 1 (synthetic)')).toBeTruthy();
    expect(screen.getByText('Interviewers differ on 1 must-have')).toBeTruthy();
    expect(screen.queryByText(/\b(average|total(led)? of|score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('opens a ratings link on the first candidate waiting for an outcome, on their Ratings tab', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null, page: 'ratings' }} />
      </FluentProvider>,
    );
    expect(await screen.findByRole('region', { name: 'Candidate C-0005' })).toBeTruthy();
    expect(within(screen.getByRole('tablist', { name: 'C-0005 sections' })).getByRole('tab', { name: 'Interviews', selected: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Candidates', selected: true })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Show ratings anyway' }));
    expect(await screen.findByRole('table', { name: 'Ratings side by side' })).toBeTruthy();
  });

  it('flags a candidate with an interviewer who is outside Interview', async () => {
    await openCandidate('C-0003', 'Interviews');
    expect(await screen.findByText('C-0003 is in the Unclear queue, not Interview.')).toBeTruthy();
  });

  it('needs an outcome and a reason, then records it', async () => {
    await openRatings();
    const outcome = screen.getByRole('region', { name: 'Outcome' });
    const record = within(outcome).getByRole('button', { name: 'Record outcome' }) as HTMLButtonElement;
    fireEvent.click(within(outcome).getByRole('radio', { name: 'Hold' }));
    expect(record.disabled).toBe(true);
    fireEvent.change(within(outcome).getByRole('textbox'), { target: { value: 'Waiting for budget' } });
    expect(record.disabled).toBe(false);
    fireEvent.click(record);
    expect(await screen.findByText('Hold recorded for C-0005.')).toBeTruthy();
    expect(await within(screen.getByRole('region', { name: 'Outcome' })).findByText('Reason: Waiting for budget')).toBeTruthy();
  });
});

describe('Ratings without scorecards', () => {
  it('explains instead of offering the outcome form', async () => {
    await openCandidate('C-0006', 'Interviews');
    const outcome = await screen.findByRole('region', { name: 'Outcome' });
    expect(within(outcome).getByText(/No scorecard is submitted yet/)).toBeTruthy();
    expect(within(outcome).queryByRole('button', { name: 'Record outcome' })).toBeNull();
  });
});

async function openKit() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Interviews' }));
  return screen.findByRole('region', { name: 'Questions' });
}

describe('Interview kit', () => {
  it('shows questions by criterion with the four rubric levels behind a toggle, and no candidate rating', async () => {
    const questions = await openKit();
    expect(within(questions).queryByRole('list', { name: 'Rubric' })).toBeNull();
    fireEvent.click(within(questions).getAllByRole('button', { name: 'Show rubric · 4 levels' })[0]!);
    expect(within(questions).getByText('Tell me about a production Kubernetes incident you handled.')).toBeTruthy();
    const rubric = within(questions).getAllByRole('list', { name: 'Rubric' })[0];
    expect(within(rubric).getAllByRole('listitem')).toHaveLength(4);
    expect(within(rubric).getByText('1 Below bar')).toBeTruthy();
    expect(screen.queryByText(/\b(average|total|score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('adds a question on a criterion and deletes one, before the kit is published', async () => {
    const questions = await openKit();
    const before = within(questions).getAllByRole('button', { name: /^Delete Question/ }).length;
    fireEvent.click(within(questions).getAllByRole('button', { name: /^Add question on / })[0]!);
    const add = () => within(screen.getByRole('dialog', { name: 'Add question' }));
    fireEvent.click(add().getByRole('button', { name: 'Add question' }));
    expect(add().getByText('Enter the question first.')).toBeTruthy();
    fireEvent.change(add().getByRole('textbox', { name: /Question/ }), { target: { value: 'How do you roll back a failed cluster upgrade?' } });
    fireEvent.click(add().getByRole('button', { name: 'Add question' }));
    expect(await screen.findByText(/^Question added on /)).toBeTruthy();
    const region = await screen.findByRole('region', { name: 'Questions' });
    expect(await within(region).findByText('How do you roll back a failed cluster upgrade?')).toBeTruthy();

    fireEvent.click(within(region).getAllByRole('button', { name: /^Delete Question/ })[0]!);
    const confirm = await screen.findByRole('dialog', { name: 'Delete question?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Question deleted.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Questions' })).getAllByRole('button', { name: /^Delete Question/ })).toHaveLength(before));
  });

  it('keeps probes per candidate collapsed until opened', async () => {
    await openKit();
    const probes = screen.getByRole('region', { name: 'Probes' });
    expect(within(probes).queryByText('Which Terraform modules did you write yourself?')).toBeNull();
    fireEvent.click(within(probes).getByRole('button', { name: /C-0005/ }));
    expect(await within(probes).findByText('Which Terraform modules did you write yourself?')).toBeTruthy();
  });

  it('needs a comment to request changes, then publishes and goes read-only', async () => {
    await openKit();
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));
    expect(await within(dialog).findByText('Enter a comment first.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish kit' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish kit' }));
    expect(await screen.findByText('Interview kit v2 published.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Publish kit' })).toBeNull());
    expect(screen.queryByRole('button', { name: /^Edit (?!details|L\d)/ })).toBeNull();
  });

  it('edits a rubric level before publishing', async () => {
    await openKit();
    fireEvent.click(screen.getByRole('button', { name: /Edit Question 1 on Runs production Kubernetes clusters/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('3 Meets'), { target: { value: 'Walks through their own incident end to end.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Question saved.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Show rubric · 4 levels' })[0]!);
    expect(await screen.findByText('Walks through their own incident end to end.')).toBeTruthy();
  });
});

async function openMyScorecards() {
  renderLanding();
  fireEvent.click(await screen.findByRole('button', { name: 'My tasks' }));
  fireEvent.change(await screen.findByRole('combobox', { name: 'Filter by type' }), { target: { value: 'scorecard' } });
  // Overdue first: C-0005's scorecard on REQ-0001.
  fireEvent.click((await screen.findAllByRole('button', { name: 'Open scorecard' }))[0]!);
  return screen.findByLabelText('Criterion Runs production Kubernetes clusters');
}

describe('My scorecards', () => {
  it('starts with nothing rated and never shows other interviewers’ ratings', async () => {
    const section = await openMyScorecards();
    expect(within(section).getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(screen.queryByText('Only edited existing modules.')).toBeNull();
    expect(screen.queryByText(/Panel 2/)).toBeNull();
  });

  it('submits only with every must-have rated with evidence, then locks', async () => {
    await openMyScorecards();
    const submit = screen.getByRole('button', { name: 'Submit scorecard' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    for (const name of ['Runs production Kubernetes clusters', 'Infrastructure as code with Terraform']) {
      const section = screen.getByLabelText(`Criterion ${name}`);
      fireEvent.click(within(section).getByLabelText(/^3 Meets/));
      fireEvent.change(within(section).getByRole('textbox'), { target: { value: `Heard about ${name}` } });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Submit scorecard' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit scorecard' }));
    expect(await screen.findByText('Scorecard for C-0005 submitted.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Submit scorecard' })).toBeNull());
  });

  it('saves a draft without needing every rating', async () => {
    const section = await openMyScorecards();
    fireEvent.click(within(section).getByLabelText(/^2 Partly meets/));
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Draft saved.')).toBeTruthy();
  });
});

describe('Assigning interviewers', () => {
  it('adds an interviewer as pending and removes a pending one after confirming', async () => {
    await openRatings();
    fireEvent.click(screen.getByRole('button', { name: 'Add scorecard' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Interviewer' }));
    fireEvent.click(await screen.findByRole('option', { name: 'TA Lead 1 (synthetic)' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add interviewer' }));
    expect(await screen.findByText('TA Lead 1 (synthetic) added as an interviewer for C-0005.')).toBeTruthy();
    const pending = await screen.findByRole('list', { name: 'Pending scorecards' });
    await waitFor(() => expect(within(pending).getByText('TA Lead 1 (synthetic)')).toBeTruthy());
    fireEvent.click(within(pending).getByRole('button', { name: 'More for TA Lead 1 (synthetic)' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove interviewer' }));
    // By its title: on a slow machine the Add interviewer dialog may still be closing.
    const confirm = await screen.findByRole('dialog', { name: 'Remove TA Lead 1 (synthetic)?' });
    fireEvent.click(await within(confirm).findByRole('button', { name: 'Remove interviewer' }));
    expect(await screen.findByText(/pending scorecard removed/)).toBeTruthy();
  });

  it('refuses a second scorecard for the same interviewer', async () => {
    await openRatings();
    fireEvent.click(screen.getByRole('button', { name: 'Add scorecard' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Interviewer' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Panel 1 (synthetic)' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add interviewer' }));
    expect(await within(dialog).findByText('This interviewer already has a scorecard for this candidate.')).toBeTruthy();
  });
});

describe('Scorecard deep link', () => {
  it('opens My scorecards on the linked scorecard', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null, page: 'scorecards', scorecardId: 's3' }} />
      </FluentProvider>,
    );
    expect(await screen.findByLabelText('Criterion Runs production Kubernetes clusters')).toBeTruthy();
    expect(screen.queryByRole('tab', { selected: true })).toBeNull();
  });
});

describe('Home status step', () => {
  it('shows what blocks Decision instead of a disabled button', async () => {
    renderApp();
    const next = await screen.findByRole('list', { name: 'Next actions' });
    expect(within(next).getAllByRole('listitem').at(-1)!.textContent).toMatch(/Record outcome.*(still pending from|waiting for feedback from)/);
    expect(screen.queryByRole('button', { name: 'Move to Decision' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'All feedback is in' })).toBeNull();
  });
});

describe('Market brief', () => {
  it('keeps the inputs behind View inputs, shows figures from the source, and flags a sentence that disagrees', async () => {
    renderApp();
    await openRoleSection('Market brief');
    const sent = await screen.findByRole('region', { name: 'What was sent' });
    expect(within(sent).queryByText(/Platform Engineer · Senior · Toronto/)).toBeNull();
    fireEvent.click(within(sent).getByRole('button', { name: 'View inputs' }));
    expect(within(sent).getByText(/Platform Engineer · Senior · Toronto/)).toBeTruthy();
    const figures = await screen.findByRole('table', { name: 'Figures' });
    const median = within(figures).getByRole('row', { name: 'Median pay' });
    expect(within(median).getByText(/135,000 CAD per year/)).toBeTruthy();
    expect((within(median).getByRole('link', { name: 'Example Salary Guide' }) as HTMLAnchorElement).href).toBe('https://salaries.example.com/platform');
    expect(within(median).getByText(/The median salary is \$135,000 per year/)).toBeTruthy();
    const pay = screen.getByRole('region', { name: 'Pay' });
    expect(within(pay).getByText('High confidence')).toBeTruthy();
    expect(within(pay).getByText('Sentence says 130,000; the source says 135,000 CAD per year')).toBeTruthy();
    expect(within(pay).queryByText(/Citation:/)).toBeNull();
    const scarce = screen.getByRole('region', { name: 'Scarce skills' });
    expect(within(scarce).getByText(/cited data point was not found/)).toBeTruthy();
    expect(screen.queryByText(/C-000/)).toBeNull();
  });

  it('says when the web data was fetched, why figures were dropped, and refetches', async () => {
    renderApp();
    await openRoleSection('Market brief');
    const market = await screen.findByRole('region', { name: 'Market data' });
    expect(await within(market).findByText(/^Fetched /)).toBeTruthy();
    expect(within(market).getByText(/3 figures kept, 1 dropped/)).toBeTruthy();
    fireEvent.click(within(market).getByRole('button', { name: 'Why dropped' }));
    expect(within(market).getByText("Average pay 150000: quote not in the agent's reply")).toBeTruthy();
    // Refetch asks the assistant through the workflow; asking in Teams is the other way (ADR 0008).
    fireEvent.click(within(market).getByRole('button', { name: 'Refetch' }));
    expect(await screen.findByText(/Asked the TA OS assistant to research the web/)).toBeTruthy();
    fireEvent.click(within(market).getByRole('button', { name: 'Or ask in Teams' }));
    expect(await within(market).findByText('Fetch market data for REQ-0001')).toBeTruthy();
    expect(within(market).getByRole('button', { name: 'Copy' })).toBeTruthy();
  });

  it('acknowledges and becomes read-only', async () => {
    renderApp();
    await openRoleSection('Market brief');
    fireEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('Market brief v1 acknowledged.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Acknowledge' })).toBeNull());
  });
});

describe('JD review', () => {
  async function openJd() {
    renderApp();
    await openRoleSection('Job description');
    return screen.findByRole('article', { name: 'JD v2' });
  }

  it('shows the rewrite rendered, with each edit listed once above it: before, after and why', async () => {
    const article = await openJd();
    expect(within(article).getByRole('heading', { name: 'Platform Engineer (synthetic job description)' })).toBeTruthy();
    expect(within(article).getByText('We welcome applicants of every background and age.')).toBeTruthy();
    const edits = screen.getByRole('list', { name: 'Edits' });
    const edit = within(edits).getByRole('listitem');
    expect(within(edit).getByText('Rewritten')).toBeTruthy();
    expect(within(edit).getByText('You must be a young, energetic digital native.')).toBeTruthy();
    expect(within(edit).getByText(/age wording, flagged discriminatory/)).toBeTruthy();
    expect(screen.queryByRole('note', { name: 'Removed from v1' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'About this version' })).toBeNull();
    expect(screen.queryByText(/^#+ /)).toBeNull();
  });

  it('warns on the original JD about its protected-ground wording, and lists each line', async () => {
    await openJd();
    fireEvent.click(screen.getByRole('button', { name: /Intake.*v1/ }));
    expect(await screen.findByText('This JD needs changes before it is posted.')).toBeTruthy();
    const panel = await screen.findByRole('list', { name: 'Protected-ground wording' });
    expect(within(panel).getAllByRole('listitem').some((li) => /young, energetic digital native/.test(li.textContent ?? ''))).toBe(true);
  });

  it('compares with v1 word by word', async () => {
    await openJd();
    fireEvent.click(screen.getByRole('radio', { name: 'Compare' }));
    const compare = await screen.findByRole('article', { name: 'Compare with v1' });
    expect(within(compare).getByText('You must be a young, energetic digital native.')).toBeTruthy();
  });

  it('needs a comment to request changes, then approves and becomes read-only', async () => {
    await openJd();
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));
    expect(await within(dialog).findByText('Enter a comment to request changes.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve JD v2' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve JD' }));
    expect(await screen.findByText('JD v2 approved; it is now the JD in use.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve JD v2' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Edit rewrite' })).toBeNull();
  });
});

function renderLanding() {
  render(
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: null, applicationId: null }} />
    </FluentProvider>,
  );
}

describe('Dashboard', () => {
  it('opens on your work: what you can do now, what waits on others, alerts, and no scores', async () => {
    renderLanding();
    expect(await screen.findByRole('heading', { level: 1, name: 'My day' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'My day', current: 'page' })).toBeTruthy();
    const list = await screen.findByRole('list', { name: 'My tasks' });
    expect(within(list).getByText('Lock criteria v2')).toBeTruthy();
    // Each item once: no separate Act now, Inbox or Overdue cards repeating it.
    for (const name of ['Act now', 'Inbox, action required', 'Overdue and due today']) expect(screen.queryByRole('list', { name })).toBeNull();
    const waiting = screen.getByRole('list', { name: 'Pending with hiring team' });
    expect(within(waiting).getByText(/Blocked: 2 scorecards still pending/)).toBeTruthy();
    expect(screen.getByText(/Interviewer on an older kit\./)).toBeTruthy();
    expect(screen.getByText(/Interviewer assigned outside Interview\./)).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
    expect(screen.queryByText(/\bSoon\b/)).toBeNull();
  });

  it('opens the decision on the right page', async () => {
    renderLanding();
    const list = await screen.findByRole('list', { name: 'My tasks' });
    fireEvent.click(within(list).getByRole('button', { name: 'Review criteria' }));
    expect(await screen.findByRole('tab', { name: 'Role', selected: true })).toBeTruthy();
    expect((await screen.findByRole('button', { name: /^Criteria(,|$)/ })).getAttribute('aria-current')).toBe('page');
  });

  it('lists only the requisitions you recruit for or hire on', async () => {
    renderLanding();
    const table = await screen.findByRole('table', { name: 'Your requisitions' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).queryByText(/REQ-0004/)).toBeNull();
  });
});

describe('Scorecards on Tasks', () => {
  it('has no Interviews menu: scorecards to do are on Tasks, filtered by type, and open from there', async () => {
    renderLanding();
    expect(await screen.findByRole('button', { name: 'My tasks' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Interviews' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'My tasks' }));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Filter by type' }), { target: { value: 'scorecard' } });
    expect(screen.queryByText(/Call the agency/)).toBeNull();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Open scorecard' }))[0]!);
    expect(await screen.findByLabelText('Criterion Runs production Kubernetes clusters')).toBeTruthy();
  });

  it('filters Done by type too', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'My tasks' }));
    fireEvent.click(await screen.findByRole('tab', { name: /Done/ }));
    expect(within(await screen.findByRole('list', { name: 'Done' })).getByText(/Send interview guide/)).toBeTruthy();
    // The signed-in person has submitted no scorecard in the fake data.
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by type' }), { target: { value: 'scorecard' } });
    expect(await screen.findByText('Nothing done yet.')).toBeTruthy();
  });
});

describe('All candidates', () => {
  async function renderCandidates() {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Candidates' }));
    return screen.findByRole('region', { name: 'Candidates' });
  }

  it('lists each candidate once with their applications, and filters by queue, requisition and search', async () => {
    const list = await renderCandidates();
    const applications = () =>
      within(list)
        .queryAllByRole('row')
        .map((r) => r.getAttribute('aria-label') ?? '')
        .filter((l) => l.includes(' on '));
    // C-0001 applied to REQ-0001 and REQ-0004: one candidate, two applications.
    expect(within(within(list).getByRole('row', { name: 'C-0001' })).getByText(/2 applications/)).toBeTruthy();
    expect(applications()).toEqual(expect.arrayContaining(['C-0001 on REQ-0001', 'C-0001 on REQ-0004', 'C-0501 on REQ-0005']));
    expect(applications().some((l) => l.endsWith('REQ-0006'))).toBe(false);
    fireEvent.change(screen.getByRole('combobox', { name: 'Queue' }), { target: { value: 'Interview' } });
    await waitFor(() => expect(applications()).toEqual(['C-0005 on REQ-0001', 'C-0006 on REQ-0001', 'C-0501 on REQ-0005', 'C-0502 on REQ-0005']));
    fireEvent.change(screen.getByRole('combobox', { name: 'Requisition' }), { target: { value: 'r5' } });
    await waitFor(() => expect(applications()).toEqual(['C-0501 on REQ-0005', 'C-0502 on REQ-0005']));
    expect(within(within(list).getByRole('row', { name: 'C-0502 on REQ-0005' })).getByText('Proceed')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Requisition' }), { target: { value: 'All' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Queue' }), { target: { value: 'All' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search candidates' }), { target: { value: 'C-0001' } });
    await waitFor(() => expect(applications()).toEqual(['C-0001 on REQ-0001', 'C-0001 on REQ-0004']));
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it("opens an application's record on its requisition and comes back", async () => {
    const list = await renderCandidates();
    fireEvent.click(within(within(list).getByRole('row', { name: 'C-0005 on REQ-0001' })).getByRole('button'));
    expect(await screen.findByRole('tab', { name: 'Candidates', selected: true })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Candidate C-0005' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All candidates' }));
    expect(await screen.findByRole('textbox', { name: 'Search candidates' })).toBeTruthy();
  });
});

describe('Adding and editing requisitions', () => {
  async function fill(dialog: HTMLElement) {
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Role title/ }), { target: { value: 'Site reliability engineer (synthetic)' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Level/ }), { target: { value: 'Senior' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Location/ }), { target: { value: 'Toronto' } });
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Recruiter' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Recruiter 1 (synthetic)' }));
  }

  it('opens a new requisition with its JD, and refuses one without the required details', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open requisition' }));
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Role title is required\..*Paste the job description\./);
    await fill(dialog);
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Job description/ }), { target: { value: 'A synthetic job description.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open requisition' }));
    expect(await screen.findByText(/Requisition opened as Draft/)).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: 'REQ-0003 Site reliability engineer (synthetic)' })).toBeTruthy();
  });

  it('opens a new requisition from a JD file', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    const dialog = await screen.findByRole('dialog');
    await fill(dialog);
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Upload file' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open requisition' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Choose the job description file.');
    fireEvent.change(within(dialog).getByLabelText('Job description file'), { target: { files: [new File(['%PDF synthetic'], 'synthetic-jd.pdf')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open requisition' }));
    expect(await screen.findByText(/synthetic-jd.pdf is being read/)).toBeTruthy();
  });

  it('edits the details from the header, never the stage', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit details' }));
    const dialog = await screen.findByRole('dialog');
    const level = within(dialog).getByRole('textbox', { name: /Level/ }) as HTMLInputElement;
    expect(level.value).toBe('Senior');
    fireEvent.change(level, { target: { value: 'Staff' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Details saved.')).toBeTruthy();
    expect(await screen.findByText(/^Staff · Toronto/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('deletes a Draft requisition only after its code is typed', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    const table = await screen.findByRole('table', { name: 'Requisitions' });
    fireEvent.click(within(table).getByText('REQ-0002 Data analyst (synthetic)'));
    expect(await screen.findByRole('heading', { level: 1, name: 'REQ-0002 Data analyst (synthetic)' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    const del = within(dialog).getByRole('button', { name: 'Delete requisition' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'REQ-0002' } });
    fireEvent.click(del);
    expect(await screen.findByText('REQ-0002 and its case file were deleted.')).toBeTruthy();
  });
});

describe('Hiring team', () => {
  it('shows the team in the header, and adds, removes and makes a primary from the team dialog', async () => {
    renderApp();
    // The header names the primary and counts the rest; the dialog lists everyone.
    expect(await screen.findByText(/Hiring manager: HR Manager 1 \(synthetic\) \(you\) \+1/)).toBeTruthy();
    expect(screen.getByText(/Recruiter: Recruiter 1 \(synthetic\) \+1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hiring team' }));
    const dialog = await screen.findByRole('dialog');
    const list = await within(dialog).findByRole('table', { name: 'Team members' });
    expect(within(list).getAllByRole('row').slice(1).map((li) => li.getAttribute('aria-label'))).toEqual([
      'HR Manager 1 (synthetic), Hiring manager, primary',
      'HR Manager 2 (synthetic), Hiring manager',
      'Recruiter 1 (synthetic), Recruiter, primary',
      'Recruiter 2 (synthetic), Recruiter',
    ]);

    // The primary recruiter again is refused before anything is written.
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Person' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Recruiter 1 (synthetic)' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to team' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Recruiter 1 (synthetic) is already the primary recruiter.');

    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Person' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Panel 1 (synthetic)' }));
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Role' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Coordinator' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to team' }));
    expect(await within(dialog).findByRole('row', { name: 'Panel 1 (synthetic), Coordinator' })).toBeTruthy();

    const second = within(dialog).getByRole('row', { name: 'Recruiter 2 (synthetic), Recruiter' });
    fireEvent.click(within(second).getByRole('button', { name: 'Make primary' }));
    expect(await within(dialog).findByRole('row', { name: 'Recruiter 2 (synthetic), Recruiter, primary' })).toBeTruthy();
    expect(within(dialog).getByRole('row', { name: 'Recruiter 1 (synthetic), Recruiter' })).toBeTruthy();

    const coordinator = within(dialog).getByRole('row', { name: 'Panel 1 (synthetic), Coordinator' });
    expect(within(coordinator).queryByRole('button', { name: 'Make primary' })).toBeNull();
    fireEvent.click(within(coordinator).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(within(dialog).queryByRole('row', { name: 'Panel 1 (synthetic), Coordinator' })).toBeNull());
  });
});

describe('New JD version', () => {
  it('adds a revised original JD', async () => {
    renderApp();
    await openRoleSection('Job description');
    fireEvent.click(await screen.findByRole('button', { name: 'New JD version' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Job description/ }), { target: { value: 'A revised synthetic job description.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add version' }));
    expect(await screen.findByText(/New JD version added/)).toBeTruthy();
  });

  it('adds one from an uploaded file, which shows as being read', async () => {
    renderApp();
    await openRoleSection('Job description');
    fireEvent.click(await screen.findByRole('button', { name: 'New JD version' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Upload file' }));
    const add = within(dialog).getByRole('button', { name: 'Add version' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    const input = within(dialog).getByLabelText('Job description file');
    fireEvent.change(input, { target: { files: [new File(['x'], 'jd.docx')] } });
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Save a Word file as PDF/);
    fireEvent.change(input, { target: { files: [new File(['%PDF synthetic'], 'synthetic-jd.pdf')] } });
    expect(within(dialog).getByText(/Text recognition reads synthetic-jd.pdf/)).toBeTruthy();
    fireEvent.click(add);
    expect(await screen.findByText(/New JD version added from synthetic-jd.pdf/)).toBeTruthy();
    // The file itself is shown (the PDF is drawn by pdf.js, which jsdom cannot run), with a download and a note while it is read.
    expect(await screen.findByText('Text recognition is still reading this file; Extract criteria starts when it has.')).toBeTruthy();
    expect(screen.getByText('synthetic-jd.pdf')).toBeTruthy();
    await waitFor(() => expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(false));
  });

  it('pastes a .txt file in for review', async () => {
    renderApp();
    await openRoleSection('Job description');
    fireEvent.click(await screen.findByRole('button', { name: 'New JD version' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Upload file' }));
    fireEvent.change(within(dialog).getByLabelText('Job description file'), { target: { files: [new File(['A synthetic JD from a text file.'], 'jd.txt')] } });
    const text = (await within(dialog).findByRole('textbox', { name: /Job description/ })) as HTMLTextAreaElement;
    await waitFor(() => expect(text.value).toBe('A synthetic JD from a text file.'));
  });
});

describe('Requisitions list', () => {
  async function renderList() {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    return screen.findByRole('table', { name: 'Requisitions' });
  }

  it('opens on the list with status, candidates and what waits', async () => {
    const table = await renderList();
    expect(within(table).getByText('REQ-0002 Data analyst (synthetic)')).toBeTruthy();
    const row = within(table).getByText('REQ-0001 Platform Engineer (synthetic)').closest('tr')!;
    expect(within(row).getByText('Interviewing')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Role' })).toBeNull();
  });

  it('searches, opens a requisition and comes back', async () => {
    const table = await renderList();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: 'analyst' } });
    await waitFor(() => expect(within(table).queryByText('REQ-0001 Platform Engineer (synthetic)')).toBeNull());
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: '' } });
    fireEvent.click(await within(table).findByText('REQ-0001 Platform Engineer (synthetic)'));
    expect(await screen.findByRole('tab', { name: 'Overview', selected: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All requisitions' }));
    expect(await screen.findByRole('table', { name: 'Requisitions' })).toBeTruthy();
  });
});

/**
 * Opens the dialog with this title. A closing Fluent dialog stays in the page while it animates out, so wait for any
 * old one to leave, then click (again, if a slow runner lost the click while the list re-rendered) until it is open.
 */
async function openDialog(button: () => HTMLElement, name: string | RegExp) {
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });
  await waitFor(
    () => {
      if (!screen.queryByRole('dialog', { name })) fireEvent.click(button());
      expect(screen.getByRole('dialog', { name })).toBeTruthy();
    },
    { timeout: 5000 },
  );
  return async () => within(await screen.findByRole('dialog', { name }, { timeout: 5000 }));
}

describe('Inbox', () => {
  function renderInbox() {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: null, applicationId: null, page: 'inbox' }} />
      </FluentProvider>,
    );
  }

  it('assigns an unmatched email, dismisses one without a resume, and keeps each in its own tab', async () => {
    renderInbox();
    expect(await screen.findByRole('tab', { name: 'Needs you (2)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Brought in (1)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Dismissed (0)' })).toBeTruthy();
    const unmatched = await screen.findByRole('row', { name: /Cloud Specialist/ });
    expect(within(unmatched).getByText('Unmatched')).toBeTruthy();
    // No resume: nothing to import, so only Dismiss.
    const noResume = screen.getByRole('row', { name: /Synthetic Applicant 9/ });
    expect(within(noResume).queryByRole('button', { name: 'Assign' })).toBeNull();

    const assign = within(unmatched).getByRole('button', { name: 'Assign' }) as HTMLButtonElement;
    expect(assign.disabled).toBe(true);
    fireEvent.change(within(unmatched).getByRole('combobox'), { target: { value: 'r1' } });
    fireEvent.click(assign);
    expect(await screen.findByText(/Assigned to REQ-0001 Platform Engineer/)).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'Needs you (1)' })).toBeTruthy();

    fireEvent.click(within(screen.getByRole('row', { name: /Synthetic Applicant 9/ })).getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByText(/^Dismissed. Nothing was added/)).toBeTruthy();
    expect(await screen.findByText('Nothing waiting.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Dismissed (1)' }));
    const dismissed = await screen.findByRole('row', { name: /Synthetic Applicant 9/ });
    expect(within(dismissed).queryByRole('button', { name: 'Dismiss' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Brought in (2)' }));
    expect(await screen.findByRole('row', { name: /Cloud Specialist/ })).toBeTruthy();
  });

  // One long scenario through three dialogs: a CI runner needs more than the default 5 seconds.
  it('watches a folder picked from the mailbox, edits its rules, and pauses it', async () => {
    renderInbox();
    fireEvent.click(await screen.findByRole('tab', { name: /Watched folders/ }));
    const linkedin = await screen.findByRole('row', { name: 'Inbox / LinkedIn applicants in recruiter1@demo.test' });
    expect(
      within(linkedin).getByText('Subject contains "New application" → find the job title in the subject; Sender contains "microsoft.com" → ignore; otherwise Needs you'),
    ).toBeTruthy();
    // Look the dialog up by its title each time: while it animates in and its folders load, Fluent can replace it.
    const dialog = await openDialog(() => screen.getByRole('button', { name: 'Watch a folder' }), 'Watch a folder');
    expect(await (await dialog()).findByText('hr.manager1@demo.test')).toBeTruthy();
    // The folder list loads after the dialog opens; the option exists only there, so wait on the whole page.
    await screen.findByRole('option', { name: 'Inbox / Referrals' }, { timeout: 5000 });
    fireEvent.change((await dialog()).getByRole('combobox', { name: /Folder/ }), { target: { value: 'f-referrals' } });
    // A rule with no text is refused; with text and a requisition it is saved.
    fireEvent.click((await dialog()).getByRole('button', { name: 'Add rule' }));
    fireEvent.change((await dialog()).getByRole('combobox', { name: 'Rule 1 then' }), { target: { value: 'req:r1' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Watch folder' }));
    expect((await dialog()).getByRole('alert').textContent).toBe('Rule 1: say what the subject contains.');
    fireEvent.change((await dialog()).getByRole('textbox', { name: 'Rule 1 text' }), { target: { value: 'Platform' } });
    fireEvent.change((await dialog()).getByRole('combobox', { name: 'Every other email then' }), { target: { value: 'ignore' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Watch folder' }));
    const added = await screen.findByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' });
    expect(within(added).getByText('Subject contains "Platform" → REQ-0001 Platform Engineer (synthetic); otherwise ignore')).toBeTruthy();

    // Edit rules: drop the rule, so every email is matched by its job title.
    const edit = await openDialog(
      () => within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).getByRole('button', { name: 'Edit rules' }),
      /^Rules for /,
    );
    fireEvent.click((await edit()).getByRole('button', { name: 'Remove rule 1' }));
    fireEvent.change((await edit()).getByRole('combobox', { name: 'Every other email then' }), { target: { value: 'title' } });
    fireEvent.click((await edit()).getByRole('button', { name: 'Save rules' }));
    expect(await screen.findByText(/^Rules for Inbox \/ Referrals saved/)).toBeTruthy();
    expect(
      await within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).findByText('Every email → find the job title in the subject'),
    ).toBeTruthy();

    fireEvent.click(within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).getByRole('button', { name: 'Pause' }));
    expect(await screen.findByText('Inbox / Referrals paused.')).toBeTruthy();
    await waitFor(() =>
      expect(within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).getByText('Paused')).toBeTruthy(),
    );
  }, 20000);

  // Its own test, on a fresh page: a third dialog after two have closed is where a slow runner lost track of them.
  it('refuses a folder that is already watched', async () => {
    renderInbox();
    fireEvent.click(await screen.findByRole('tab', { name: /Watched folders/ }));
    const dialog = await openDialog(() => screen.getByRole('button', { name: 'Watch a folder' }), 'Watch a folder');
    fireEvent.click((await dialog()).getByRole('radio', { name: 'Shared mailbox' }));
    fireEvent.change((await dialog()).getByRole('textbox', { name: /Shared mailbox address/ }), { target: { value: 'recruiter1@demo.test' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Show folders' }));
    await screen.findByRole('option', { name: 'Inbox / LinkedIn applicants' }, { timeout: 5000 });
    fireEvent.change((await dialog()).getByRole('combobox', { name: /Folder/ }), { target: { value: 'f-linkedin' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Watch folder' }));
    expect((await (await dialog()).findByRole('alert')).textContent).toBe('Inbox / LinkedIn applicants in recruiter1@demo.test is already watched.');
  }, 20000);
});

describe('Workspace', () => {
  it("opens on My day: today's interviews from the calendar, the inbox and what is overdue", async () => {
    renderLanding();
    const interviews = await screen.findByRole('list', { name: "Today's interviews" });
    expect(within(interviews).getByText('REQ-0001 · C-0005 interview')).toBeTruthy();
    // Found by the codes in the body preview, not the subject.
    expect(within(interviews).getByText('Panel interview')).toBeTruthy();
    expect(within(interviews).queryByText('Team stand-up')).toBeNull();
    const list = screen.getByRole('list', { name: 'My tasks' });
    expect(within(list).getByText(/Call the agency/)).toBeTruthy();
    expect(within(list).getAllByText(/to screen$/).length).toBeGreaterThan(0);
    expect(screen.getByRole('list', { name: 'Today at a glance' })).toBeTruthy();
  });

  it('says what each Inbox email needs and dismisses one from My day', async () => {
    renderLanding();
    const list = await screen.findByRole('list', { name: 'My tasks' });
    const rows = () => within(screen.getByRole('list', { name: 'My tasks' })).queryAllByRole('button', { name: 'Dismiss' });
    const before = rows().length;
    expect(before).toBeGreaterThan(0);
    expect(within(list).getAllByText(/^Inbox · (No resume attached|No requisition matched|Import failed)/).length).toBe(before);
    fireEvent.click(rows()[0]!);
    await waitFor(() => expect(rows().length).toBe(before - 1));
  });

  it('adds a task, completes it, and shows it under Done', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'My tasks' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My tasks' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add task' }));
    expect(await within(screen.getByRole('dialog')).findByText('Say what the task is.')).toBeTruthy();
    fireEvent.change(within(screen.getByRole('dialog')).getByRole('textbox', { name: /Task/ }), { target: { value: 'Chase the hiring manager' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add task' }));
    const box = await screen.findByRole('checkbox', { name: 'Complete: Chase the hiring manager' });
    fireEvent.click(box);
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Complete: Chase the hiring manager' })).toBeNull());
    fireEvent.click(screen.getByRole('tab', { name: /Done/ }));
    expect(await within(await screen.findByRole('list', { name: 'Done' })).findByText('Chase the hiring manager')).toBeTruthy();
  }, 20000);

  it("opens My tasks on what is pending with the hiring team from My day's tile, and on your own from the menu", async () => {
    renderLanding();
    const waitingOnDay = within(await screen.findByRole('list', { name: 'Pending with hiring team' })).getAllByRole('listitem').length;
    fireEvent.click(within(screen.getByRole('list', { name: 'Today at a glance' })).getByText('Pending with hiring team'));
    expect(await screen.findByRole('heading', { level: 1, name: 'My tasks' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /^Pending with hiring team/, selected: true })).toBeTruthy();
    const pending = await screen.findByRole('list', { name: 'Pending with hiring team' });
    expect(within(pending).getAllByRole('listitem')).toHaveLength(waitingOnDay);
    expect(screen.queryByRole('combobox', { name: 'Filter by type' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'My tasks' }));
    expect(await screen.findByRole('tab', { name: /^My tasks/, selected: true })).toBeTruthy();
  });

  it('shows the week of the calendar and opens the candidate of an interview', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Calendar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Calendar' })).toBeTruthy();
    const interview = await screen.findByRole('button', { name: /REQ-0001 · C-0005 interview/ });
    fireEvent.click(interview);
    expect(await screen.findByRole('region', { name: 'Candidate C-0005' })).toBeTruthy();
  });
});

describe('Interviews by level (ADR 0011)', () => {
  it("shows a candidate's levels with each interviewer's recommendation and feedback side by side, and no figures", async () => {
    await openCandidate('C-0005', 'Interviews');
    // The signed-in hiring manager also has an older scorecard pending for C-0005.
    fireEvent.click(await screen.findByRole('button', { name: 'Show ratings anyway' }));
    const l1 = await screen.findByRole('region', { name: 'L1 Technical' });
    expect(within(l1).getByText('Panel 1 (synthetic)')).toBeTruthy();
    expect(within(l1).getByText('Move ahead')).toBeTruthy();
    expect(within(l1).getByText(/cluster upgrade they led/)).toBeTruthy();
    const l2 = screen.getByRole('region', { name: 'L2 Hiring manager' });
    expect(within(l2).getByText('Scheduled')).toBeTruthy();
    expect(screen.queryByText(/\b(average|total|score|rank)\b/i)).toBeNull();
    // Recommendations are never counted (ADR 0015).
    expect(screen.queryByText(/\d+ (of \d+ )?(say|recommend)/i)).toBeNull();
  });

  it('schedules a level with an interviewer and a date', async () => {
    await openCandidate('C-0006', 'Interviews');
    const l1 = await screen.findByRole('region', { name: 'L1 Technical' });
    fireEvent.click(within(l1).getByRole('button', { name: 'Schedule L1 Technical' }));
    const dialog = await screen.findByRole('dialog', { name: 'Schedule L1 Technical for C-0006' });
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Interviewer' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Panel 1 (synthetic)' }));
    fireEvent.change(within(dialog).getByLabelText(/Date/), { target: { value: '2026-12-02' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    expect(await screen.findByText('L1 Technical for C-0006 scheduled.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'L1 Technical' })).getByText('Scheduled')).toBeTruthy());
  });

  it('plans levels on the kit page and assigns a question to one', async () => {
    await openKit();
    const levels = await screen.findByRole('list', { name: 'Interview levels' });
    expect(within(levels).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'))).toEqual(['L1 Technical', 'L2 Hiring manager']);
    fireEvent.click(screen.getByRole('button', { name: 'Add level' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add interview level' });
    fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: 'HR' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add level' }));
    expect(await screen.findByText('HR added.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Interview levels' })).getAllByRole('listitem')).toHaveLength(3));
    expect(screen.getAllByText('L1 Technical').length).toBeGreaterThan(1);
  });
});

describe('Role tab', () => {
  it('joins the job description, criteria and market brief, each with where it stands, and opens on what waits for you', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('tab', { name: 'Role' }));
    const nav = await screen.findByRole('navigation', { name: 'Role sections' });
    // REQ-0001's market brief waits on a person; the criteria are locked.
    await waitFor(() => expect(within(nav).getByRole('button', { name: 'Market brief, Needs your review' }).getAttribute('aria-current')).toBe('page'));
    expect(await screen.findByRole('button', { name: 'Acknowledge' })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Criteria, Done' })).toBeTruthy();
    fireEvent.click(within(nav).getByRole('button', { name: /^Job description/ }));
    expect(await screen.findByRole('button', { name: /Approve JD/ })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: /^Job description/ }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(nav).getByRole('button', { name: /Interview questions/ }));
    expect(await screen.findByRole('tab', { name: 'Interviews', selected: true })).toBeTruthy();
  });

  it('opens a section from an older link to the Criteria page', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null, page: 'criteria' }} />
      </FluentProvider>,
    );
    expect(await screen.findByRole('tab', { name: 'Role', selected: true })).toBeTruthy();
    expect((await screen.findByRole('button', { name: /^Criteria(,|$)/ })).getAttribute('aria-current')).toBe('page');
  });
});
