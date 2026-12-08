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

/** The requisition header's facts, each a label and its value: "Req REQ-0001Grade C1Location Toronto…". */
const facts = () => screen.queryByRole('group', { name: 'Requisition details' })?.textContent ?? '';

/** Opens a row of Brief setup when it is closed, and gives back its content. */
async function openRow(title: string) {
  const steps = await screen.findByRole('list', { name: 'Brief steps' });
  const toggle = await within(steps).findByRole('button', { name: new RegExp(`^${title}`) });
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle);
  return screen.findByRole('region', { name: title });
}

/** An action in the requisition header's More menu: Edit details, Hiring team, Refresh, Delete requisition. */
async function more(action: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'More actions for this requisition' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: action }));
}


describe('App shell', () => {
  it('shows the requisition with its stage, people and the three tabs, and who is viewing', async () => {
    renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'Platform Engineer (synthetic)' })).toBeTruthy();
    // The code, grade, location and people, each with its label; the stage as a chip with its word.
    await waitFor(() => expect(facts()).toMatch(/^Req REQ-0001Grade C1Location TorontoHiring manager HR Manager 1 \(synthetic\) \(you\)/));
    expect(screen.getAllByText('Interviewing').length).toBeGreaterThan(0);
    const tabs = within(screen.getByRole('tablist', { name: 'Requisition pages' }));
    expect(await tabs.findByRole('tab', { name: 'Candidates · 6' })).toBeTruthy();
    expect(tabs.getAllByRole('tab')).toHaveLength(3);
    for (const name of ['Brief', 'Activity']) expect(tabs.getByRole('tab', { name })).toBeTruthy();
    expect(await screen.findByText('HR Manager 1 (synthetic)', { selector: 'span' })).toBeTruthy();
    expect(screen.queryByText(/\bSoon\b/)).toBeNull();
  });
});

describe('Requisition brief', () => {
  it('shows the four steps as rows, opens the one that waits for a person, and shows the others on a click', async () => {
    renderApp();
    const strip = await screen.findByRole('list', { name: 'Brief steps' });
    expect(within(strip).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'))).toEqual(['Job description: To approve', 'Criteria: To lock', 'Market research: To acknowledge', 'Open for candidates: Open']);
    expect(within(strip).getByRole('button', { name: '6 in the pipeline' })).toBeTruthy();
    expect(screen.getByText(/^1 of 4 steps done\./)).toBeTruthy();
    // The first draft that waits on a person is open, with its one action; the rest are closed.
    const jd = await screen.findByRole('region', { name: 'Job description' });
    expect(await within(jd).findByRole('button', { name: 'Review and approve' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Criteria' })).toBeNull();
    const criteria = await openRow('Criteria');
    expect(await within(criteria).findByRole('list', { name: 'Must have' })).toBeTruthy();
    // What the AI flagged is shown as left out before the lock, with the reason in a word.
    expect(within(within(criteria).getByRole('list', { name: 'Left out' })).getByText('Discriminatory')).toBeTruthy();
    const market = await openRow('Market research');
    expect(await within(market).findByText('Median pay')).toBeTruthy();
    expect(within(market).getByText(/Share of postings that mention the skill/)).toBeTruthy();
    // Beside the steps: the last AI run in words, with the way to the whole log.
    const last = within(screen.getByRole('region', { name: 'Last AI run' }));
    expect(last.getByRole('button', { name: 'See all activity' })).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}T/)).toBeNull();
  });

  it('opens a review step from its row and comes back, and runs an AI step from the brief', async () => {
    renderApp();
    const market = await openRow('Market research');
    fireEvent.click(await within(market).findByRole('button', { name: 'Read and acknowledge' }));
    expect(await screen.findByRole('button', { name: 'Acknowledge' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Brief', selected: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Brief' }));
    const again = await openRow('Market research');
    fireEvent.click(await within(again).findByRole('button', { name: 'Refetch' }));
    expect(await screen.findByText(/Fetch market data is running/)).toBeTruthy();
  });

  it('keeps the screening questions for this role on the brief', async () => {
    renderApp();
    const section = await screen.findByRole('region', { name: 'Screening questions for this role' });
    expect(await within(section).findByText(/No role-specific questions yet/)).toBeTruthy();
    fireEvent.click(within(section).getByRole('button', { name: 'Add question' }));
    fireEvent.change(within(section).getByRole('textbox', { name: 'New question' }), { target: { value: 'Have you run an on-call rota?' } });
    fireEvent.click(within(section).getByRole('button', { name: 'Save question' }));
    expect(((await within(section).findByRole('textbox', { name: 'Question 1' })) as HTMLInputElement).value).toBe('Have you run an on-call rota?');
    fireEvent.click(within(section).getByRole('button', { name: 'Remove question 1' }));
    expect(await within(section).findByText(/No role-specific questions yet/)).toBeTruthy();
  });

});

describe('Requisition activity', () => {
  it('groups the log by day, marks people and automation in words, and filters it', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('tab', { name: 'Activity' }));
    const activity = await screen.findByRole('region', { name: 'Activity' });
    expect(within(activity).getByText('HR Manager 1 (synthetic) locked criteria v1')).toBeTruthy();
    // Initials for a person, "Auto" for an automated step: each also said in words.
    expect(within(activity).getAllByRole('img', { name: 'By HR Manager 1 (synthetic)' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Moves' }));
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Activity' })).queryByText(/locked criteria/)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Decisions' }));
    expect(await within(screen.getByRole('region', { name: 'Activity' })).findByText(/locked criteria v1/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Group repeats' }) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText(/LockCriteria|StartScreening/)).toBeNull();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}T/)).toBeNull();
  });
});

/** The requisition's pipeline board. */
async function openPipeline() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: /^Candidates/ }));
  return screen.findByRole('region', { name: 'Recruiter screen' });
}

/** A candidate's journey, opened from their pipeline card. */
async function openJourney(code: string) {
  await openPipeline();
  fireEvent.click(await screen.findByRole('button', { name: `Open ${code}` }));
  return screen.findByRole('region', { name: `Candidate ${code}` });
}

/** An action in the candidate's More menu. */
async function candidateMore(code: string, action: string) {
  fireEvent.click(await screen.findByRole('button', { name: `More actions for ${code}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: action }));
}

describe('Pipeline', () => {
  it('shows every candidate by ID in four columns, each with its watchlist chip, must-have bars and one action, and no scores', async () => {
    const screenColumn = await openPipeline();
    const codes = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'));
    expect(codes('New')).toEqual(['C-0004']);
    expect(codes('Recruiter screen')).toEqual(['C-0001', 'C-0002', 'C-0003']);
    expect(codes('Interview')).toEqual(['C-0005', 'C-0006']);
    expect(within(screen.getByRole('region', { name: 'Outcome' })).getByText(/Nobody yet/)).toBeTruthy();
    const first = within(screenColumn).getByRole('listitem', { name: 'C-0001' });
    expect(within(first).getByText('Watchlist clear')).toBeTruthy();
    // The bars say their meaning in words, never by colour alone.
    expect(within(first).getByRole('img', { name: 'Must-haves: 2 met' })).toBeTruthy();
    expect(within(first).getByRole('button', { name: 'Screen' })).toBeTruthy();
    // A watchlist match waiting for a person comes before the screen.
    expect(within(within(screenColumn).getByRole('listitem', { name: 'C-0003' })).getByRole('button', { name: 'Review match' })).toBeTruthy();
    expect(within(within(screen.getByRole('region', { name: 'Interview' })).getByRole('listitem', { name: 'C-0006' })).getByRole('button', { name: 'Schedule interview' })).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('starts the AI match for new candidates from its banner', async () => {
    await openPipeline();
    fireEvent.click(screen.getByRole('button', { name: 'Run matching' }));
    expect(await screen.findByText(/The AI match started for every candidate not matched yet/)).toBeTruthy();
  });

  it('starts the AI match from a new candidate\'s journey as well', async () => {
    await openPipeline();
    const code = within(screen.getByRole('region', { name: 'New' })).getAllByRole('listitem')[0]!.getAttribute('aria-label')!;
    fireEvent.click(screen.getByRole('button', { name: `Open ${code}` }));
    const journey = await screen.findByRole('region', { name: `Candidate ${code}` });
    fireEvent.click(within(journey).getByRole('button', { name: 'Run AI match' }));
    expect(await screen.findByText(/The AI match started for every candidate not matched yet/)).toBeTruthy();
  });

  it('adds a new candidate with a resume file, on its own page', async () => {
    await openPipeline();
    fireEvent.click(screen.getByRole('button', { name: 'Add candidate' }));
    const form = await screen.findByRole('region', { name: 'Add candidate' });
    fireEvent.change(within(form).getByLabelText('Resume file'), { target: { files: [new File(['synthetic resume'], 'synthetic-resume.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(within(form).getByRole('button', { name: /^Add/ }));
    expect(await screen.findByText(/C-0007 added to REQ-0001/)).toBeTruthy();
    expect(await within(await screen.findByRole('region', { name: 'New' })).findByRole('listitem', { name: 'C-0007' })).toBeTruthy();
  });
});

describe('Candidate journey', () => {
  it('walks the six steps with where each stands, the next one marked, and the candidate at a glance', async () => {
    const journey = await openJourney('C-0001');
    const steps = within(within(journey).getByRole('list', { name: 'Candidate journey' }))
      .getAllByRole('listitem')
      .map((l) => l.getAttribute('aria-label'))
      .filter((l) => l?.startsWith('Step'));
    expect(steps).toEqual([
      'Step 1: Received, Done',
      'Step 2: Watchlist check, Watchlist clear',
      'Step 3: AI match against criteria v1, All met',
      'Step 4: Recruiter screen, Your next step',
      'Step 5: Interview, Not yet',
      'Step 6: Outcome, Not yet',
    ]);
    const glance = within(journey).getByRole('region', { name: 'At a glance' });
    expect(within(glance).getByText('2 met')).toBeTruthy();
    expect(within(glance).getByText('None yet')).toBeTruthy();
    expect(within(journey).getByText(/shown by ID/)).toBeTruthy();
    // The fit summary says what the AI match found in one place: the band, the counts and what is left to check.
    const fit = within(screen.getByRole('region', { name: /^Fit summary for C-/ }));
    expect(fit.getByText('Must-haves')).toBeTruthy();
    expect(fit.getByRole('button', { name: 'See the quotes behind this' })).toBeTruthy();
    expect(fit.getByText(/no number or grade, and candidates are put in no order/)).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('opens why the AI matched a criterion the way it did, with the evidence rule and the quote, and comes back', async () => {
    const journey = await openJourney('C-0003');
    fireEvent.click(within(journey).getByRole('button', { name: 'Why: Runs production Kubernetes clusters' }));
    const evidence = await screen.findByRole('region', { name: 'AI match evidence for C-0003' });
    expect(within(evidence).getByRole('heading', { level: 1, name: 'Why the AI matched C-0003 this way' })).toBeTruthy();
    const criterion = within(evidence).getByRole('region', { name: 'Runs production Kubernetes clusters' });
    expect(within(criterion).getByText('Evidence rule')).toBeTruthy();
    expect(within(criterion).getByText('Unclear')).toBeTruthy();
    // It sorts; it never moves or rejects, and no verdict can be changed here.
    expect(within(evidence).getByText(/It sorts; it does not move or reject anyone/)).toBeTruthy();
    expect(within(evidence).queryByRole('button', { name: /Change the verdict/ })).toBeNull();
    fireEvent.click(within(evidence).getByRole('button', { name: '← Candidate C-0003' }));
    expect(await screen.findByRole('region', { name: 'Candidate C-0003' })).toBeTruthy();
  });

  it("shows the candidate's activity and goes back to the pipeline", async () => {
    const journey = await openJourney('C-0005');
    fireEvent.click(within(journey).getByRole('button', { name: 'View activity' }));
    expect(await screen.findByRole('region', { name: 'Activity for C-0005' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Candidate C-0005' }));
    fireEvent.click(await screen.findByRole('button', { name: '← Platform Engineer (synthetic) pipeline' }));
    expect(await screen.findByRole('region', { name: 'Recruiter screen' })).toBeTruthy();
  });

  it('uploads a newer resume from More', async () => {
    await openJourney('C-0002');
    await candidateMore('C-0002', 'Upload new resume');
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Resume file'), { target: { files: [new File(['synthetic'], 'synthetic.pdf')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload resume' }));
    expect(await screen.findByText(/New resume uploaded for C-0002/)).toBeTruthy();
  });

  it('removes an application nobody has acted on, and goes back to the pipeline without it', async () => {
    await openJourney('C-0004');
    await candidateMore('C-0004', 'Remove from this requisition');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove application' }));
    expect(await screen.findByText('C-0004 was removed from REQ-0001.')).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'New' })).queryByRole('listitem', { name: 'C-0004' })).toBeNull());
  });

  it('shows a video interview with its answers and flagged moments, never a count, and withdraws an unfinished one with a reason', async () => {
    await openJourney('C-0005');
    await candidateMore('C-0005', 'Video interview');
    const answers = await screen.findByRole('list', { name: 'Answers' });
    expect(within(within(answers).getByRole('listitem', { name: 'Answer 2' })).getByText('No face 0:30–0:36')).toBeTruthy();
    expect(within(within(answers).getByRole('listitem', { name: 'Answer 1' })).getByText('Nothing flagged')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Withdraw invite' })).toBeNull();
    expect(screen.queryByText(/\b\d+ flags?\b/i)).toBeNull();
    cleanup();

    await openJourney('C-0006');
    await candidateMore('C-0006', 'Video interview');
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw invite' }));
    const dialog = await screen.findByRole('dialog');
    const withdraw = within(dialog).getByRole('button', { name: 'Withdraw invite' }) as HTMLButtonElement;
    expect(withdraw.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Role paused (synthetic)' } });
    fireEvent.click(withdraw);
    expect(await screen.findByText("C-0006's video interview was withdrawn. Their link no longer works.")).toBeTruthy();
  });
});

describe('Watchlist match review', () => {
  it('shows the resume line beside the watchlist entry, and records a decision only with a choice and a reason', async () => {
    await openPipeline();
    fireEvent.click(await screen.findByRole('button', { name: 'Review match' }));
    const review = await screen.findByRole('region', { name: 'Watchlist match for C-0003' });
    expect(within(review).getByText(/A match is only a flag\. Nobody is rejected by the check/)).toBeTruthy();
    const match = within(review).getByRole('group', { name: 'Match: Brightpath Infosystems Pvt Ltd' });
    expect(within(match).getByText(/Brightpath Infosystems Private Limited/)).toBeTruthy();
    // The watchlist's own words, relabelled: Level and Do not hire.
    expect(within(match).getByText('Level')).toBeTruthy();
    expect(within(match).getByText('Do not hire')).toBeTruthy();
    expect(within(match).getByText('India employers')).toBeTruthy();
    // Confirming never rejects: the page says what it does instead.
    expect(within(review).getByText(/cannot be moved to Interview until someone clears it/)).toBeTruthy();

    fireEvent.click(within(review).getByRole('button', { name: 'Record decision' }));
    expect(await within(review).findByText('Choose one of the options first.')).toBeTruthy();
    expect(within(review).getByText('Give a reason. It is logged with your name.')).toBeTruthy();
    fireEvent.click(within(review).getByRole('radio', { name: /^Clear it/ }));
    fireEvent.change(within(review).getByRole('textbox', { name: /Reason/ }), { target: { value: 'A different company with a similar name (synthetic)' } });
    fireEvent.click(within(review).getByRole('button', { name: 'Record decision' }));
    expect(await screen.findByText('Your watchlist decision for C-0003 is recorded in the activity log.')).toBeTruthy();
    const journey = await screen.findByRole('region', { name: 'Candidate C-0003' });
    expect(await within(journey).findByText(/cleared the match/)).toBeTruthy();
  });
});

describe('Recruiter screen', () => {
  it('shows what the AI found beside the questions, saves the answers and moves the candidate only with a reason', async () => {
    await openPipeline();
    fireEvent.click(within(screen.getByRole('listitem', { name: 'C-0002' })).getByRole('button', { name: 'Screen' }));
    const page = await screen.findByRole('region', { name: 'Recruiter screen for C-0002' });
    const found = within(page).getByRole('region', { name: 'What the AI found' });
    expect(within(found).getByText('Partly')).toBeTruthy();
    expect(within(found).getByText(/^Ask about:/)).toBeTruthy();
    const standard = await within(page).findByRole('group', { name: 'Standard questions' });
    fireEvent.change(within(standard).getByRole('spinbutton', { name: 'Notice period, in days' }), { target: { value: '60' } });
    fireEvent.click(within(within(standard).getByRole('radiogroup', { name: 'Willing to relocate to the role location? (required)' })).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(within(page).getByRole('button', { name: 'Save for later' }));
    expect(await within(page).findByText('Answers saved.')).toBeTruthy();

    // The design's "Not a fit" is not offered: the recruiter moves to interview or holds; only an outcome closes.
    expect(within(page).queryByRole('radio', { name: /Not a fit/ })).toBeNull();
    fireEvent.click(within(page).getByRole('radio', { name: /^Move to interview/ }));
    fireEvent.click(within(page).getByRole('button', { name: 'Record decision' }));
    expect(await within(page).findByText('Give a reason. It is logged with your name.')).toBeTruthy();
    fireEvent.change(within(within(page).getByRole('group', { name: 'Your decision' })).getByRole('textbox'), { target: { value: 'Terraform across environments; relocation confirmed (synthetic)' } });
    fireEvent.click(within(page).getByRole('button', { name: 'Record decision' }));
    expect(await screen.findByText('C-0002 moved to Interview. Scheduling is the next step.')).toBeTruthy();
    const journey = await screen.findByRole('region', { name: 'Candidate C-0002' });
    expect(await within(journey).findByText(/moved this candidate to Interview on .* Reason given: “Terraform across environments/)).toBeTruthy();
    // Interview is next: a date, a time and an interviewer.
    expect(await within(journey).findByRole('group', { name: 'Schedule an interview' })).toBeTruthy();
  });

  it('puts a candidate on hold with a reason, and says a watchlist match has to be decided before Interview', async () => {
    await openJourney('C-0003');
    fireEvent.click(screen.getByRole('button', { name: 'Screen' }));
    const page = await screen.findByRole('region', { name: 'Recruiter screen for C-0003' });
    expect(within(page).getByText(/watchlist match: review it and record a decision first/)).toBeTruthy();
    await within(page).findByRole('group', { name: 'Standard questions' });
    fireEvent.click(within(page).getByRole('radio', { name: /^Hold/ }));
    fireEvent.change(within(within(page).getByRole('group', { name: 'Your decision' })).getByRole('textbox'), { target: { value: 'Waiting for the watchlist review (synthetic)' } });
    fireEvent.click(within(page).getByRole('button', { name: 'Record decision' }));
    expect(await screen.findByText(/C-0003 is now on hold/)).toBeTruthy();
    expect(await within(await screen.findByRole('region', { name: 'Candidate C-0003' })).findByText('On hold', { selector: 'h1 ~ *, h1 ~ * *' })).toBeTruthy();
  });
});

describe('Interview and outcome', () => {
  it('schedules an interview with a date, a time and an interviewer, and cancels one only with a reason', async () => {
    const journey = await openJourney('C-0006');
    const form = await within(journey).findByRole('group', { name: 'Schedule an interview' });
    fireEvent.click(within(journey).getByRole('button', { name: 'Schedule interview' }));
    expect(await within(journey).findByText('Choose the date of the interview.')).toBeTruthy();
    fireEvent.change(within(form).getByLabelText(/Date/), { target: { value: '2026-12-02' } });
    await within(form).findByRole('option', { name: /Panel 1 \(synthetic\)/ });
    fireEvent.change(within(form).getByRole('combobox', { name: /Interviewer/ }), { target: { value: 'p1' } });
    fireEvent.click(within(journey).getByRole('button', { name: 'Schedule interview' }));
    expect(await screen.findByText('Interview scheduled with Panel 1 (synthetic). They get the interview form in Teams.')).toBeTruthy();
    const interviews = await within(await screen.findByRole('region', { name: 'Candidate C-0006' })).findByRole('list', { name: 'Interviews' });
    expect(within(interviews).getByText(/Scheduled · form sent in Teams/)).toBeTruthy();

    fireEvent.click(within(interviews).getByRole('button', { name: 'Cancel the interview with Panel 1 (synthetic)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel the interview' }));
    expect(await screen.findByText('Give a reason for cancelling. It is logged with your name.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Reason for cancelling/ }), { target: { value: 'Interviewer away (synthetic)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel the interview' }));
    expect(await screen.findByText('Interview with Panel 1 (synthetic) cancelled.')).toBeTruthy();
  });

  it('lets only the interviewer fill in the interview form: a recommendation and written feedback, with no rating per criterion', async () => {
    const journey = await openJourney('C-0006');
    const form = await within(journey).findByRole('group', { name: 'Schedule an interview' });
    fireEvent.change(within(form).getByLabelText(/Date/), { target: { value: '2026-11-20' } });
    // The hiring manager, who is signed in, is offered first.
    fireEvent.click(within(journey).getByRole('button', { name: 'Schedule interview' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open your interview form' }));
    const page = await screen.findByRole('region', { name: 'Interview form for C-0006' });
    expect(within(page).getByRole('heading', { level: 1, name: 'Interview form · Candidate C-0006' })).toBeTruthy();
    expect(within(page).getByText(/you are the interviewer/)).toBeTruthy();
    expect(within(page).queryByRole('radio', { name: /Not shown|Strong/ })).toBeNull();
    fireEvent.click(within(page).getByRole('button', { name: 'Submit scorecard' }));
    expect(await within(page).findByText('Choose one of the options first.')).toBeTruthy();
    expect(within(page).getByText(/Write your feedback/)).toBeTruthy();
    fireEvent.click(within(page).getByRole('radio', { name: 'Proceed' }));
    fireEvent.change(within(page).getByRole('textbox', { name: /Feedback/ }), { target: { value: 'Explained a cluster upgrade end to end (synthetic)' } });
    fireEvent.click(within(page).getByRole('button', { name: 'Submit scorecard' }));
    expect(await screen.findByText('Your scorecard for C-0006 is in. The hiring manager records the outcome.')).toBeTruthy();
    expect(await within(await screen.findByRole('region', { name: 'Candidate C-0006' })).findByText(/Scorecard in · Proceed/)).toBeTruthy();
  });

  it("shows each interviewer's recommendation and feedback as written, and records the outcome only with a choice and a reason", async () => {
    const journey = await openJourney('C-0005');
    // The Interview step already shows what came back, before the outcome page is opened.
    const step = within(journey).getByRole('list', { name: 'Interviews' });
    expect(within(step).getByText('Recommends: Proceed')).toBeTruthy();
    expect(within(step).getByText('Walked through a cluster upgrade they led; clear on rollback.')).toBeTruthy();
    fireEvent.click(within(journey).getByRole('button', { name: 'Record outcome' }));
    const page = await screen.findByRole('region', { name: 'Record outcome for C-0005' });
    const cards = within(page).getByRole('region', { name: 'Scorecards' });
    expect(within(cards).getByText('Recommends: Proceed')).toBeTruthy();
    expect(within(cards).getByText('Walked through a cluster upgrade they led; clear on rollback.')).toBeTruthy();
    expect(within(cards).getByText('Scorecard not in yet')).toBeTruthy();
    expect(within(cards).getByText(/never counted, averaged or ranked/)).toBeTruthy();
    // No totals, averages or figures of any kind.
    expect(within(page).queryByText(/\b(score|total|average)\b/i)).toBeNull();
    fireEvent.click(within(page).getByRole('button', { name: 'Record outcome' }));
    expect(await within(page).findByText('Choose one of the options first.')).toBeTruthy();
    fireEvent.click(within(page).getByRole('radio', { name: /^Do not proceed/ }));
    fireEvent.change(within(page).getByRole('textbox', { name: /Reason/ }), { target: { value: 'Not enough depth on Terraform (synthetic)' } });
    fireEvent.click(within(page).getByRole('button', { name: 'Record outcome' }));
    expect(await screen.findByText(/Do not proceed recorded for C-0005/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: '← Platform Engineer (synthetic) pipeline' }));
    expect(await within(await screen.findByRole('region', { name: 'Outcome' })).findByRole('listitem', { name: 'C-0005' })).toBeTruthy();
  });

  it('opens a link to the old Ratings page on the first candidate waiting for an outcome', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null, page: 'ratings' }} />
      </FluentProvider>,
    );
    expect(await screen.findByRole('region', { name: 'Record outcome for C-0005' })).toBeTruthy();
  });
});





/** Opens one of the brief's three review steps from its row on the Brief. */
async function openRoleSection(title: 'Job description' | 'Criteria' | 'Market brief') {
  fireEvent.click(await screen.findByRole('tab', { name: 'Brief' }));
  const card = await openRow(title === 'Market brief' ? 'Market research' : title);
  const link = { 'Job description': /Review and approve|Read the full JD|Add the job description/, Criteria: /Review and lock|Definitions and evidence rules/, 'Market brief': /Read and acknowledge|figures and sources/ }[title];
  fireEvent.click(await within(card).findByRole('button', { name: link }));
  await screen.findByRole('button', { name: '← Brief' });
}

async function openCriteria() {
  renderApp();
  await openRoleSection('Criteria');
  return screen.findByLabelText('Criterion 4');
}

describe('Criteria review', () => {
  it('starts with the flagged criterion left out, and names each source sentence with no JD panel beside it', async () => {
    const flagged = await openCriteria();
    expect(within(flagged).getByText('Discriminatory')).toBeTruthy();
    expect((within(flagged).getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/3 of 4 criteria go into the lock; 1 left out\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Lock criteria' }).textContent).toBe('Lock 3 criteria');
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
    expect(screen.getByText(/JD lines use protected-ground wording; see below/)).toBeTruthy();
  });

  it('adds a criterion to the draft, checked like an edit, and puts it in the lock', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Add a criterion' }));
    const dialog = () => within(screen.getByRole('dialog', { name: 'Add criterion' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Add criterion' }));
    expect(dialog().getByText('Enter the criterion text first.')).toBeTruthy();
    fireEvent.change(dialog().getByRole('textbox', { name: /Criterion/ }), { target: { value: 'Has run on-call for production services' } });
    fireEvent.click(dialog().getByRole('radio', { name: 'Nice to have' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Add criterion' }));
    expect(await screen.findByText('Criterion 5 added. It goes into the lock unless you switch it off.')).toBeTruthy();
    expect(await screen.findByText('Has run on-call for production services')).toBeTruthy();
    expect(screen.getByText(/4 of 5 criteria go into the lock; 1 left out\./)).toBeTruthy();
    expect(screen.getByText('Added by a person')).toBeTruthy();
  });

  it('keeps the ticks a person made when a criterion is saved or its type changes', async () => {
    await openCriteria();
    const tick = (n: number) => screen.getByRole('checkbox', { name: `Include criterion ${n} in the lock` }) as HTMLInputElement;
    // Leave criterion 1 out, and put the flagged criterion 4 back in.
    fireEvent.click(tick(1));
    fireEvent.click(tick(4));
    expect([tick(1).checked, tick(4).checked]).toEqual([false, true]);
    // Saving an edit reloads the criteria; the ticks are the person's and stay.
    fireEvent.click(screen.getByRole('button', { name: 'Edit criterion 2' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByRole('textbox', { name: /Criterion/ }), { target: { value: 'Edited criterion text' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Criterion 2 saved.')).toBeTruthy();
    expect(await screen.findByText('Edited criterion text')).toBeTruthy();
    expect([tick(1).checked, tick(4).checked]).toEqual([false, true]);
    // So does changing a type, which saves at once.
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Criterion 3 is' })).getByRole('radio', { name: /Nice to have|Must have/, checked: false }));
    expect(await screen.findByText(/^Criterion 3 is now /)).toBeTruthy();
    await waitFor(() => expect([tick(1).checked, tick(4).checked]).toEqual([false, true]));
    // A criterion added afterwards starts in the lock, and the ticks still stand.
    fireEvent.click(screen.getByRole('button', { name: 'Add a criterion' }));
    const add = within(screen.getByRole('dialog', { name: 'Add criterion' }));
    fireEvent.change(add.getByRole('textbox', { name: /Criterion/ }), { target: { value: 'Has run on-call for production services' } });
    fireEvent.click(add.getByRole('button', { name: 'Add criterion' }));
    expect(await screen.findByText('Has run on-call for production services')).toBeTruthy();
    expect([tick(1).checked, tick(4).checked, tick(5).checked]).toEqual([false, true, true]);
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

  it('reopens locked criteria as an editable next version, never editing the locked one', async () => {
    await openCriteria();
    fireEvent.click(screen.getByRole('button', { name: 'Lock criteria' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Lock criteria' }));
    expect(await screen.findByText('Criteria v2 locked.')).toBeTruthy();
    // A person locked these, so they are not called automatic; they can still be reopened.
    expect(await screen.findByText('These criteria are locked')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Edit criterion/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reopen criteria' }));
    expect(await screen.findByText('Criteria v3 is ready to edit and lock.')).toBeTruthy();
    // The copy is the next version, open for editing and for a person's lock.
    expect(await screen.findByRole('button', { name: 'Lock criteria' })).toBeTruthy();
    expect((await screen.findAllByRole('button', { name: /Edit criterion/ })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Reopen criteria' })).toBeNull();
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










describe('Home status step', () => {
  it('shows what blocks Decision instead of a disabled button', async () => {
    renderApp();
    await screen.findByRole('list', { name: 'Brief steps' });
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
    // "Scarcity" is called what it is: the share of postings that mention the skill.
    expect(within(figures).getByRole('row', { name: 'In postings' })).toBeTruthy();
    expect(within(figures).queryByText('Scarcity')).toBeNull();
    // Figures and sources only: no AI sentences about what they suggest; a figure over 90 days old is marked in words.
    expect(screen.queryByRole('region', { name: 'Pay' })).toBeNull();
    expect(within(figures).getAllByText(/· old$/).length).toBeGreaterThan(0);
    expect(within(screen.getByRole('region', { name: 'Confidence' })).getByText(/more than 90 days old/)).toBeTruthy();
    // The research names no candidate.
    expect(screen.queryByText(/C-000/)).toBeNull();
  });

  it('says when the web data was fetched, why figures were dropped, and refetches', async () => {
    renderApp();
    await openRoleSection('Market brief');
    const market = await screen.findByRole('region', { name: /^All figures · 3$/ });
    expect(await within(market).findByText(/^Fetched /)).toBeTruthy();
    expect(within(market).getByText(/3 figures kept, 1 dropped/)).toBeTruthy();
    fireEvent.click(within(market).getByRole('button', { name: 'Why dropped' }));
    expect(within(market).getByText("Average pay 150000: quote not in the agent's reply")).toBeTruthy();
    // Refetch asks the assistant through the workflow; asking in Teams is the other way (ADR 0008).
    fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));
    expect(await screen.findByText(/Market research started\. The new brief appears here in a few minutes/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Or ask in Teams' }));
    expect(await screen.findByText('Fetch market data for REQ-0001')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });

  it('acknowledges and becomes read-only', async () => {
    renderApp();
    await openRoleSection('Market brief');
    fireEvent.click(await screen.findByRole('button', { name: 'Acknowledge' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Acknowledge' }));
    expect(await screen.findByText('Market research v1 acknowledged.')).toBeTruthy();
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
    // The original sits beside the rewrite, its rewritten line marked.
    const original = screen.getByRole('region', { name: 'Your original, v1' });
    expect(within(original).getByText('Rewritten')).toBeTruthy();
    fireEvent.click(screen.getByRole('combobox', { name: 'JD version' }));
    fireEvent.click(await screen.findByRole('option', { name: /v1 — original intake/ }));
    expect(await screen.findByText('1 line needs changing before this JD is posted')).toBeTruthy();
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
    // Asking for changes needs the note first.
    const ask = screen.getByRole('button', { name: 'Ask for changes and draft a new version' }) as HTMLButtonElement;
    expect(ask.disabled).toBe(true);
    expect(within(screen.getByRole('status')).getByText(/^Step 1 · waiting for your approval$/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Approve v2' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve JD' }));
    expect(await screen.findByText('JD v2 approved; it is now the JD in use.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve v2' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Edit the text myself' })).toBeNull();
  });

  it('asks for changes with a note, which sends the rewrite back and starts a new draft', async () => {
    await openJd();
    fireEvent.change(screen.getByRole('textbox', { name: /Ask for changes/ }), { target: { value: 'Keep the on-call line as I wrote it.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask for changes and draft a new version' }));
    expect(await screen.findByText(/Changes requested; JD v2 is back to Draft\. .*Your note is logged for people to read/)).toBeTruthy();
  });
});

function renderLanding() {
  render(
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: null, applicationId: null }} />
    </FluentProvider>,
  );
}




describe('Adding and editing requisitions', () => {
  async function fill(dialog: HTMLElement) {
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Role title/ }), { target: { value: 'Site reliability engineer (synthetic)' } });
    // Grade is optional and stays empty; a location can name several places.
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Location/ }), { target: { value: 'Toronto, Pune' } });
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Recruiter' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Recruiter 1 (synthetic)' }));
  }

  it('opens a new requisition with its JD, and refuses one without the required details', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    // A page of its own: five fields, the job description, and what happens next.
    const dialog = await screen.findByRole('region', { name: 'New requisition' });
    expect(screen.getByRole('heading', { level: 1, name: 'New requisition' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'What happens next' })).getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create and draft the brief' }));
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Role title is required\..*Paste the job description\./);
    await fill(dialog);
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Job description/ }), { target: { value: 'A synthetic job description.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create and draft the brief' }));
    expect(await screen.findByText(/Requisition opened as Draft/)).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: 'Site reliability engineer (synthetic)' })).toBeTruthy();
  });

  it('takes the ATS requisition ID and further hiring managers and recruiters, the first of each being the primary', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    const dialog = await screen.findByRole('region', { name: 'New requisition' });
    await fill(dialog);
    // Optional, beside GTAOS's own automatic REQ number.
    fireEvent.change(within(dialog).getByRole('textbox', { name: /ATS requisition ID/ }), { target: { value: '20415' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add another recruiter' }));
    const second = within(dialog).getByRole('combobox', { name: 'Recruiter 2' });
    fireEvent.click(second);
    // The primary recruiter is not offered again.
    expect(screen.queryByRole('option', { name: 'Recruiter 1 (synthetic)' })).toBeNull();
    fireEvent.click((await screen.findAllByRole('option'))[0]!);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add another hiring manager' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove hiring manager 2' }));
    expect(within(dialog).queryByRole('combobox', { name: 'Hiring manager 2' })).toBeNull();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Job description/ }), { target: { value: 'A synthetic job description.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create and draft the brief' }));
    expect(await screen.findByText(/Requisition opened as Draft/)).toBeTruthy();
    expect(await screen.findByRole('heading', { level: 1, name: 'Site reliability engineer (synthetic)' })).toBeTruthy();
  });

  it('opens a new requisition from a JD file', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    const dialog = await screen.findByRole('region', { name: 'New requisition' });
    await fill(dialog);
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Upload file' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create and draft the brief' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('Choose the job description file.');
    fireEvent.change(within(dialog).getByLabelText('Job description file'), { target: { files: [new File(['%PDF synthetic'], 'synthetic-jd.pdf')] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create and draft the brief' }));
    expect(await screen.findByText(/synthetic-jd.pdf is being read/)).toBeTruthy();
  });

  it('edits the details from the header, never the stage', async () => {
    renderApp();
    await more('Edit details');
    const dialog = await screen.findByRole('dialog');
    const level = within(dialog).getByRole('textbox', { name: /Grade/ }) as HTMLInputElement;
    expect(level.value).toBe('C1');
    // Typed in lower case, kept in capitals.
    fireEvent.change(level, { target: { value: 'c2' } });
    // The ATS number can be added later; it shows beside GTAOS's own code.
    fireEvent.change(within(dialog).getByRole('textbox', { name: /ATS requisition ID/ }), { target: { value: '20415' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save details' }));
    expect(await screen.findByText('Details saved.')).toBeTruthy();
    await waitFor(() => expect(facts()).toMatch(/^Req REQ-0001ATS 20415Grade C2Location Toronto/));
    // Only a Draft can be deleted: this one is Interviewing.
    fireEvent.click(screen.getByRole('button', { name: 'More actions for this requisition' }));
    expect(await screen.findByRole('menuitem', { name: 'Hiring team' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Delete requisition' })).toBeNull();
  });

  it('deletes a Draft requisition only after its code is typed', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Requisitions' }));
    const table = await screen.findByRole('table', { name: 'Requisitions' });
    fireEvent.click(within(table).getByRole('button', { name: 'REQ-0002 Data analyst (synthetic)' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Data analyst (synthetic)' })).toBeTruthy();
    await more('Delete requisition');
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
    await waitFor(() => expect(facts()).toMatch(/Hiring manager HR Manager 1 \(synthetic\) \(you\) \+1Recruiter Recruiter 1 \(synthetic\) \+1/));
    await more('Hiring team');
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
    expect(within(table).getByRole('button', { name: 'REQ-0002 Data analyst (synthetic)' })).toBeTruthy();
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Requisition', 'Brief', 'Candidates', 'Next step', 'Opened']);
    // Brief status in words, candidates as the pipeline's counts, the next step and who has it.
    const row = within(table).getByRole('row', { name: 'REQ-0001' });
    expect(within(row).getByText('Research to acknowledge')).toBeTruthy();
    expect(within(row).getByText('1 new · 3 to screen · 2 in interview')).toBeTruthy();
    expect(within(row).getByText('Screen 3 candidates: move to Interview or Hold')).toBeTruthy();
    expect(screen.getByText('5 open · 1 is waiting on you')).toBeTruthy();
    // Waiting on me: only what the signed-in person can act on now.
    fireEvent.click(screen.getByRole('button', { name: /^Waiting on me/ }));
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Requisitions' })).getAllByRole('row')).toHaveLength(2));
    expect(screen.queryByRole('tab', { name: 'Brief' })).toBeNull();
  });

  it('searches, opens a requisition and comes back', async () => {
    const table = await renderList();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: 'analyst' } });
    await waitFor(() => expect(within(table).queryByRole('button', { name: 'REQ-0001 Platform Engineer (synthetic)' })).toBeNull());
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: '' } });
    fireEvent.click(await within(table).findByRole('button', { name: 'REQ-0001 Platform Engineer (synthetic)' }));
    expect(await screen.findByRole('tab', { name: 'Brief', selected: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Requisitions' }));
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




describe('Older links to the brief steps', () => {
  it('opens the Criteria review from a link to the old Criteria page', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: 'r1', applicationId: null, page: 'criteria' }} />
      </FluentProvider>,
    );
    expect(await screen.findByRole('tab', { name: 'Brief', selected: true })).toBeTruthy();
    expect(await screen.findByLabelText('Criterion 4')).toBeTruthy();
    expect(screen.getByRole('button', { name: '← Brief' })).toBeTruthy();
  });
});

describe('Today', () => {
  it('opens on what waits on you, the candidates to screen, what waits on others and the pipeline, with no scores', async () => {
    renderLanding();
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeTruthy();
    expect(await screen.findByText(/1 decision, 3 candidates to screen, 1 application to assign/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Your decisions: 1, all overdue' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Candidates to screen: 3, on 1 requisition' })).toBeTruthy();
    const mine = screen.getByRole('region', { name: 'Needs your decision' });
    expect(within(mine).getByText('Lock criteria v2')).toBeTruthy();
    // Overdue is said in words on the chip, not by its colour.
    expect(within(mine).getByText(/^Overdue · \d+ days?$/)).toBeTruthy();
    const others = screen.getByRole('region', { name: 'Waiting on others' });
    expect(within(others).getByText('REQ-0005 Scrum master (synthetic)')).toBeTruthy();
    const pipeline = screen.getByRole('region', { name: 'Pipeline' });
    for (const column of ['New', 'Recruiter screen', 'Interview', 'Outcome']) expect(within(pipeline).getByText(column)).toBeTruthy();
    // My day, My tasks and Calendar are gone: Today is one page.
    expect(screen.queryByRole('button', { name: 'My tasks' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Calendar' })).toBeNull();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('opens a decision on the page it is made on, and the pipeline of a requisition with candidates to screen', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: /^Review criteria: Lock criteria v2/ }));
    expect(await screen.findByRole('button', { name: '← Brief' })).toBeTruthy();
    expect(await screen.findByLabelText('Criterion 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open pipeline: REQ-0001 Platform Engineer (synthetic)' }));
    expect(await screen.findByRole('region', { name: 'Recruiter screen' })).toBeTruthy();
  });

  it('opens Add candidate and New requisition from its header', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Add candidate' }));
    expect(await screen.findByRole('region', { name: 'Add candidate' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Today' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New requisition' }));
    expect(await screen.findByRole('region', { name: 'New requisition' })).toBeTruthy();
  });
});

describe('Interviews', () => {
  async function openInterviews() {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Open interviews' }));
    return screen.findByRole('heading', { level: 1, name: 'Interviews' });
  }

  it('shows the week, what is scheduled, who still needs a date and whose scorecard is outstanding', async () => {
    await openInterviews();
    expect(within(await screen.findByRole('list', { name: 'Week' })).getAllByRole('listitem')).toHaveLength(7);
    const scheduled = await screen.findByRole('region', { name: /^Scheduled this week/ });
    expect(within(scheduled).getByRole('button', { name: 'C-0005' })).toBeTruthy();
    expect(within(scheduled).getByText(/Interviewer: Panel 2 \(synthetic\)/)).toBeTruthy();
    const toSchedule = screen.getByRole('region', { name: /^To schedule/ });
    expect(within(toSchedule).getByRole('button', { name: 'Schedule interview for C-0006' })).toBeTruthy();
    expect(screen.getByRole('region', { name: /^Scorecards outstanding/ })).toBeTruthy();
    expect(screen.getByRole('region', { name: /^Ready for an outcome/ })).toBeTruthy();
    // Today stays the current section while the week is open.
    expect(within(screen.getByRole('navigation', { name: 'GTAOS' })).getByRole('button', { name: 'Today' }).getAttribute('aria-current')).toBe('page');
  });

  it('opens a candidate to schedule on their journey, at the Interview step', async () => {
    await openInterviews();
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule interview for C-0006' }));
    const journey = await screen.findByRole('region', { name: 'Candidate C-0006' });
    expect(await within(journey).findByRole('group', { name: 'Schedule an interview' })).toBeTruthy();
  });
});

describe('All candidates', () => {
  async function renderCandidates() {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Candidates' }));
    return screen.findByRole('table', { name: 'Candidates' });
  }

  it('lists each candidate once with their applications, and filters by stage, requisition and search', async () => {
    await renderCandidates();
    const applications = () =>
      within(screen.getByRole('table', { name: 'Candidates' }))
        .getAllByRole('row')
        .map((r) => r.getAttribute('aria-label') ?? '')
        .filter((l) => l.includes(' on '));
    // C-0001 applied to REQ-0001 and REQ-0004: one candidate, two applications. Closed requisitions are left out.
    expect(applications()).toEqual(expect.arrayContaining(['C-0001 on REQ-0001', 'C-0001 on REQ-0004', 'C-0501 on REQ-0005']));
    expect(applications().some((l) => l.endsWith('REQ-0006'))).toBe(false);
    expect(screen.getAllByRole('button', { name: 'Open C-0001' })).toHaveLength(1);
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Interview/ }));
    await waitFor(() => expect(applications()).toEqual(['C-0005 on REQ-0001', 'C-0006 on REQ-0001', 'C-0501 on REQ-0005']));
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Outcome/ }));
    await waitFor(() => expect(applications()).toEqual(['C-0502 on REQ-0005']));
    expect(within(screen.getByRole('row', { name: 'C-0502 on REQ-0005' })).getByText('Proceed')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^Watchlist match/ }));
    await waitFor(() => expect(applications()).toEqual(['C-0003 on REQ-0001']));
    fireEvent.click(within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name: /^All/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Search candidates' }), { target: { value: 'C-0001' } });
    await waitFor(() => expect(applications()).toEqual(['C-0001 on REQ-0001', 'C-0001 on REQ-0004']));
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it("opens an application's journey on its requisition and comes back", async () => {
    await renderCandidates();
    fireEvent.click(await screen.findByRole('button', { name: 'Open C-0005' }));
    expect(await screen.findByRole('tab', { name: /^Candidates/, selected: true })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Candidate C-0005' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Candidates' }));
    expect(await screen.findByRole('textbox', { name: 'Search candidates' })).toBeTruthy();
  });
});

describe('Inbox', () => {
  function renderInbox() {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: null, applicationId: null, page: 'inbox' }} />
      </FluentProvider>,
    );
  }

  it('assigns an application with a resume, sets mail with no resume apart, and keeps each in its own tab', async () => {
    renderInbox();
    expect(await screen.findByRole('tab', { name: 'Needs you · 2' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Brought in · 1' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Dismissed · 0' })).toBeTruthy();
    const toAssign = await screen.findByRole('region', { name: 'Applications to assign · 1' });
    const unmatched = within(toAssign).getByRole('group', { name: /^Assign .*Cloud Specialist/ });
    // No resume: nothing to import, so it is not offered a requisition.
    const noResume = screen.getByRole('region', { name: 'No resume attached · 1' });
    expect(within(noResume).queryByRole('button', { name: 'Assign' })).toBeNull();
    expect(within(noResume).getByRole('button', { name: 'Dismiss all 1' })).toBeTruthy();

    const assign = within(unmatched).getByRole('button', { name: 'Assign' }) as HTMLButtonElement;
    expect(assign.disabled).toBe(true);
    fireEvent.change(within(unmatched).getByRole('combobox'), { target: { value: 'r1' } });
    fireEvent.click(assign);
    expect(await screen.findByText(/Assigned to REQ-0001 Platform Engineer/)).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'Needs you · 1' })).toBeTruthy();
    expect(await screen.findByText('Nothing to assign.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss all 1' }));
    expect(await screen.findByText(/^1 email dismissed\. Nothing was added/)).toBeTruthy();
    expect(await screen.findByText('Nothing here.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Dismissed · 1' }));
    const dismissed = await screen.findByRole('row', { name: /Synthetic Applicant 9/ });
    expect(within(dismissed).queryByRole('button', { name: 'Dismiss' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Brought in · 2' }));
    expect(await screen.findByRole('row', { name: /Cloud Specialist/ })).toBeTruthy();
  });

  it('adds a resume by hand from the Inbox, on the Add candidate page', async () => {
    renderInbox();
    fireEvent.click(await screen.findByRole('button', { name: 'Add candidate by hand' }));
    expect(await screen.findByRole('region', { name: 'Add candidate' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Inbox' }));
    expect(await screen.findByRole('tab', { name: /^Needs you/ })).toBeTruthy();
  });

  // One long scenario through three dialogs: a CI runner needs more than the default 5 seconds.
  it('watches a folder picked from the mailbox, edits its rules, and stops watching it', async () => {
    renderInbox();
    fireEvent.click(await screen.findByRole('tab', { name: /Watched folders/ }));
    const linkedin = await screen.findByRole('row', { name: 'Inbox / LinkedIn applicants in recruiter1@demo.test' });
    expect(
      within(linkedin).getByText('Subject contains "New application" → find the job title in the subject; Sender contains "microsoft.com" → ignore; otherwise Needs you'),
    ).toBeTruthy();
    // Look the dialog up by its title each time: while it animates in and its folders load, Fluent can replace it.
    const dialog = await openDialog(() => screen.getByRole('button', { name: 'Add a folder' }), 'Watch a folder');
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

    fireEvent.click(within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).getByRole('button', { name: 'Stop watching' }));
    expect(await screen.findByText('Inbox / Referrals is no longer read. Its settings are kept.')).toBeTruthy();
    await waitFor(() =>
      expect(within(screen.getByRole('row', { name: 'Inbox / Referrals in hr.manager1@demo.test' })).getByText('Not watching')).toBeTruthy(),
    );
  }, 20000);

  // Its own test, on a fresh page: a third dialog after two have closed is where a slow runner lost track of them.
  it('refuses a folder that is already watched', async () => {
    renderInbox();
    fireEvent.click(await screen.findByRole('tab', { name: /Watched folders/ }));
    const dialog = await openDialog(() => screen.getByRole('button', { name: 'Add a folder' }), 'Watch a folder');
    fireEvent.click((await dialog()).getByRole('radio', { name: 'Shared mailbox' }));
    fireEvent.change((await dialog()).getByRole('textbox', { name: /Shared mailbox address/ }), { target: { value: 'recruiter1@demo.test' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Show folders' }));
    await screen.findByRole('option', { name: 'Inbox / LinkedIn applicants' }, { timeout: 5000 });
    fireEvent.change((await dialog()).getByRole('combobox', { name: /Folder/ }), { target: { value: 'f-linkedin' } });
    fireEvent.click((await dialog()).getByRole('button', { name: 'Watch folder' }));
    expect((await (await dialog()).findByRole('alert')).textContent).toBe('Inbox / LinkedIn applicants in recruiter1@demo.test is already watched.');
  }, 20000);
});

describe('Settings', () => {
  function renderSettings(settings: string) {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: null, applicationId: null, page: 'settings', settings }} />
      </FluentProvider>,
    );
  }

  it('lists the watchlists with Level and Do not hire, and opens a match that waits for review', async () => {
    renderSettings('watchlists');
    expect(await screen.findByRole('heading', { level: 2, name: 'Watchlists' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'India employers' })).toBeTruthy();
    const table = await screen.findByRole('table', { name: 'Watchlist entries' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Name', 'Also known as', 'List', 'Level', 'Do not hire', 'Place', 'Listed']);
    expect(await screen.findByText(/1 candidate has a watchlist match waiting for review: C-0003/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review matches' }));
    expect(await screen.findByRole('region', { name: 'Watchlist match for C-0003' })).toBeTruthy();
  });

  it('keeps the standard screening questions in the order they are asked, moved by keyboard', async () => {
    renderSettings('screening');
    const list = await screen.findByRole('list', { name: 'Standard screening questions' });
    const order = () => within(screen.getByRole('list', { name: 'Standard screening questions' })).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'));
    const [first, second] = order();
    expect((within(list).getByRole('button', { name: `Move up: ${first}` }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(list).getByRole('button', { name: `Move down: ${first}` }));
    await waitFor(() => expect(order().slice(0, 2)).toEqual([second, first]));
    expect(screen.getByText(/The AI does not score the answers/)).toBeTruthy();
  });

  it('says whether the calendar can be read, how Teams cards are sent, and lists the watched folders', async () => {
    renderSettings('connections');
    const calendar = await screen.findByRole('region', { name: 'Outlook calendar' });
    expect(await within(calendar).findByText('Connected')).toBeTruthy();
    expect(within(calendar).getByRole('button', { name: 'Test again' })).toBeTruthy();
    const teams = screen.getByRole('region', { name: 'Microsoft Teams' });
    // Nothing the app cannot do: no test card and no switches.
    expect(within(teams).queryByRole('button')).toBeNull();
    expect(within(teams).queryByRole('checkbox')).toBeNull();
    expect(await screen.findByRole('region', { name: 'Watched mail folders' })).toBeTruthy();
    expect(await screen.findByRole('row', { name: 'Inbox / LinkedIn applicants in recruiter1@demo.test' })).toBeTruthy();
  });
});

describe('Navigation', () => {
  it('has Today, Requisitions, Candidates and Inbox, with what waits in the inbox counted', async () => {
    renderLanding();
    const nav = await screen.findByRole('navigation', { name: 'GTAOS' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent?.replace(/\d+$/, ''))).toEqual(['Today', 'Requisitions', 'Candidates', 'Inbox']);
    expect(within(nav).getByRole('button', { name: 'Today' }).getAttribute('aria-current')).toBe('page');
    // The fake inbox has one application with a resume and no matching requisition.
    expect(await within(nav).findByRole('button', { name: /^Inbox, \d+ waiting for a person$/ })).toBeTruthy();
  });


  it('has Ask GTAOS in the top bar on every page, which opens the assistant; without the prompt it answers by its fixed rules and says so', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Ask GTAOS' }));
    const panel = await screen.findByRole('dialog', { name: 'Assistant' });
    expect(document.activeElement).toBe(within(panel).getByRole('textbox', { name: 'Your question' }));
    const log = within(panel).getByRole('log', { name: 'Conversation' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Show the open requisitions' }));
    expect(await within(log).findByText(/^\d+ open requisitions?$/)).toBeTruthy();
    expect(within(log).getByText(/^The AI answer was not available \(the prompt does not run in the local preview\)/)).toBeTruthy();
    // A market question is never answered with made-up figures.
    fireEvent.change(within(panel).getByRole('textbox', { name: 'Your question' }), { target: { value: 'What does a data engineer earn?' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Send' }));
    expect(await within(log).findByText('This needs the Teams assistant')).toBeTruthy();
    // Escape closes the panel and the conversation is kept for the next time.
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Assistant' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ask GTAOS' }));
    const again = within(screen.getByRole('dialog', { name: 'Assistant' }));
    expect(again.getByText('This needs the Teams assistant')).toBeTruthy();
    // A reply's link closes the panel and opens the requisition; the button is on that page too.
    fireEvent.click(again.getAllByRole('button', { name: /^Open REQ-/ })[0]!);
    expect(await screen.findByRole('button', { name: 'More actions for this requisition' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask GTAOS' })).toBeTruthy();
  });

  it('keeps Watchlists, Screening questions and Connections under Settings', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const settings = await screen.findByRole('navigation', { name: 'Settings' });
    expect(within(settings).getAllByRole('button').map((b) => b.textContent)).toEqual(['Watchlists', 'Screening questions', 'Connections']);
    expect(await screen.findByRole('heading', { name: 'Watchlists' })).toBeTruthy();
    fireEvent.click(within(settings).getByRole('button', { name: 'Screening questions' }));
    expect(await screen.findByRole('heading', { name: 'Screening questions' })).toBeTruthy();
    fireEvent.click(within(settings).getByRole('button', { name: 'Connections' }));
    expect(await screen.findByRole('heading', { name: 'Connections' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-current')).toBe('page');
  });

  it('opens Settings from an older link to the Watchlist page', async () => {
    render(
      <FluentProvider theme={webLightTheme}>
        <App data={createFakeData()} launch={{ reqId: null, applicationId: null, section: 'watchlist' }} />
      </FluentProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Watchlists' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Watchlists' }).getAttribute('aria-current')).toBe('page');
  });
});
