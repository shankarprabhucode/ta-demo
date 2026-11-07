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
      <App data={createFakeData()} launch={{ reqId: 'r1', candidateId: null }} />
    </FluentProvider>,
  );
}

async function openQueues() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Screening queues' }));
}

describe('Requisition home', () => {
  it('opens on the requisition with what waits on whom and the timeline', async () => {
    renderApp();
    expect(await screen.findByText('REQ-0001 Platform Engineer (synthetic)')).toBeTruthy();
    const pending = screen.getByRole('region', { name: 'Waiting on people' });
    expect(within(pending).getByText('Acknowledge market brief v1')).toBeTruthy();
    expect(within(pending).getByText(/Move to interview or hold: C-0001, C-0002, C-0003/)).toBeTruthy();
    const timeline = screen.getByRole('region', { name: 'Timeline' });
    expect(within(timeline).getByText('StartScreening: Criteria locked → Screening')).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('presses an AI action and shows it running', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Run matching' }));
    expect(await screen.findByText(/Run matching is running/)).toBeTruthy();
  });

  it('filters the timeline by kind', async () => {
    renderApp();
    const timeline = await screen.findByRole('region', { name: 'Timeline' });
    fireEvent.click(within(timeline).getByRole('button', { name: 'Decision' }));
    expect(within(timeline).getByText('LockCriteria: Criteria version v1')).toBeTruthy();
    expect(within(timeline).queryByText(/StartScreening/)).toBeNull();
  });
});

describe('Screening queues', () => {
  it('shows one column per queue and no scores', async () => {
    await openQueues();
    const mixed = await screen.findByRole('region', { name: 'Mixed' });
    expect(within(mixed).getByText('C-0002')).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('moves a candidate to interview from the evidence panel', async () => {
    await openQueues();
    fireEvent.click(await screen.findByText('C-0002'));
    fireEvent.click(await screen.findByRole('button', { name: 'Move to interview' }));
    expect(await screen.findByText(/moved from Mixed to Interview/)).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Interview' })).getByText('C-0002')).toBeTruthy());
  });

  it('asks for a reason before putting on hold', async () => {
    await openQueues();
    fireEvent.click(await screen.findByText('C-0001'));
    fireEvent.click(await screen.findByRole('button', { name: 'Put on hold' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Put on hold' }));
    expect(await within(dialog).findByText('Enter a reason first.')).toBeTruthy();
  });
});

async function openCriteria() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Criteria' }));
  return screen.findByLabelText('Criterion 4');
}

describe('Criteria review', () => {
  it('starts with the flagged criterion left out and highlights sources in the JD', async () => {
    const flagged = await openCriteria();
    expect(within(flagged).getByText('Flagged: Discriminatory')).toBeTruthy();
    expect((within(flagged).getByRole('switch') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText('3 of 4 criteria go into the lock; 1 left out.')).toBeTruthy();
    const jd = screen.getByRole('complementary', { name: 'Job description' });
    expect(within(jd).getByText('You will run production Kubernetes clusters for our customer-facing services.').tagName).toBe('MARK');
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

async function openRatings() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Ratings' }));
  fireEvent.click(await screen.findByText('C-0005'));
  await waitFor(() => expect(screen.getByText('2 of 3 scorecards submitted')).toBeTruthy());
  return screen.findByRole('table', { name: 'Ratings side by side' });
}

describe('Ratings', () => {
  it('shows submitted ratings side by side, pending ones empty, and no figures', async () => {
    const table = await openRatings();
    expect(within(table).getByText('Panel 1 (synthetic)')).toBeTruthy();
    expect(within(table).getAllByText('Not submitted')).toHaveLength(2);
    expect(within(table).getByText('Only edited existing modules.')).toBeTruthy();
    expect(within(table).getAllByText('Discuss')).toHaveLength(1);
    expect(screen.queryByText(/\b(average|total|score|rank(ed|ing)?)\b/i)).toBeNull();
    expect(screen.getByText('2 of 3 scorecards submitted')).toBeTruthy();
  });

  it('needs a reason to close and records a hold', async () => {
    await openRatings();
    const outcome = screen.getByRole('region', { name: 'Outcome' });
    fireEvent.click(within(outcome).getByLabelText('Close'));
    fireEvent.click(within(outcome).getByRole('button', { name: 'Record outcome' }));
    expect(await within(outcome).findByText('Enter a reason. Every outcome is recorded with the reason for it.')).toBeTruthy();
    fireEvent.click(within(outcome).getByLabelText('Hold'));
    fireEvent.change(within(outcome).getByRole('textbox'), { target: { value: 'Waiting for budget' } });
    fireEvent.click(within(outcome).getByRole('button', { name: 'Record outcome' }));
    expect(await screen.findByText('Hold recorded for C-0005.')).toBeTruthy();
    expect(await within(screen.getByRole('region', { name: 'Outcome' })).findByText(/Hold · /)).toBeTruthy();
  });
});

describe('Ratings without scorecards', () => {
  it('explains instead of offering the outcome form', async () => {
    await openRatings();
    fireEvent.click(screen.getByText('C-0006'));
    const outcome = await screen.findByRole('region', { name: 'Outcome' });
    expect(within(outcome).getByText(/No scorecard is submitted yet/)).toBeTruthy();
    expect(within(outcome).queryByRole('button', { name: 'Record outcome' })).toBeNull();
  });
});

async function openKit() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'Interview kit' }));
  return screen.findByRole('region', { name: 'Questions' });
}

describe('Interview kit', () => {
  it('shows questions by criterion with all four rubric levels and no candidate rating', async () => {
    const questions = await openKit();
    expect(within(questions).getByText('Tell me about a production Kubernetes incident you handled.')).toBeTruthy();
    const rubric = within(questions).getAllByRole('list', { name: 'Rubric' })[0];
    expect(within(rubric).getAllByRole('listitem')).toHaveLength(4);
    expect(within(rubric).getByText('1 Below bar')).toBeTruthy();
    expect(screen.queryByText(/\b(average|total|score|rank(ed|ing)?)\b/i)).toBeNull();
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
    expect(screen.queryByRole('button', { name: /^Edit / })).toBeNull();
  });

  it('edits a rubric level before publishing', async () => {
    await openKit();
    fireEvent.click(screen.getByRole('button', { name: /Edit Question 1 on Runs production Kubernetes clusters/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('3 Meets'), { target: { value: 'Walks through their own incident end to end.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Question saved.')).toBeTruthy();
    expect(await screen.findByText('Walks through their own incident end to end.')).toBeTruthy();
  });
});

async function openMyScorecards() {
  renderApp();
  fireEvent.click(await screen.findByRole('tab', { name: 'My scorecards' }));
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
  it('adds an interviewer as a pending column and removes a pending one', async () => {
    await openRatings();
    fireEvent.click(screen.getByRole('button', { name: 'Add interviewer' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('combobox', { name: 'Interviewer' }));
    fireEvent.click(await screen.findByRole('option', { name: 'TA Lead 1 (synthetic)' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add interviewer' }));
    expect(await screen.findByText('TA Lead 1 (synthetic) added as an interviewer for C-0005.')).toBeTruthy();
    const table = await screen.findByRole('table', { name: 'Ratings side by side' });
    await waitFor(() => expect(within(table).getByText('TA Lead 1 (synthetic)')).toBeTruthy());
    fireEvent.click(within(table).getAllByRole('button', { name: 'Remove' })[0]);
    expect(await screen.findByText(/pending scorecard removed/)).toBeTruthy();
  });

  it('refuses a second scorecard for the same interviewer', async () => {
    await openRatings();
    fireEvent.click(screen.getByRole('button', { name: 'Add interviewer' }));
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
        <App data={createFakeData()} launch={{ reqId: 'r1', candidateId: null, page: 'scorecards', scorecardId: 's3' }} />
      </FluentProvider>,
    );
    expect(await screen.findByLabelText('Criterion Runs production Kubernetes clusters')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'My scorecards', selected: true })).toBeTruthy();
  });
});

describe('Home status step', () => {
  it('holds Decision pending while scorecards are pending', async () => {
    renderApp();
    const button = await screen.findByRole('button', { name: 'All scorecards are in' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('3 scorecards are still pending.')).toBeTruthy();
  });
});

describe('Market brief', () => {
  it('shows what was sent and every finding with its source and confidence', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('tab', { name: 'Market' }));
    const sent = await screen.findByRole('region', { name: 'What was sent' });
    expect(within(sent).getByText(/Platform Engineer · Senior · Toronto/)).toBeTruthy();
    const pay = await screen.findByRole('region', { name: 'Pay' });
    expect(within(pay).getByText('High confidence')).toBeTruthy();
    expect(within(pay).getByText(/Source: Synthetic salary survey/)).toBeTruthy();
    const scarce = screen.getByRole('region', { name: 'Scarce skills' });
    expect(within(scarce).getByText(/cited data point was not found/)).toBeTruthy();
    expect(screen.queryByText(/C-000/)).toBeNull();
  });

  it('acknowledges and becomes read-only', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('tab', { name: 'Market' }));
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
    fireEvent.click(await screen.findByRole('tab', { name: 'JD' }));
    return screen.findByRole('region', { name: 'Rewrite (v2)' });
  }

  it('shows the original and the rewrite side by side with removals and additions marked', async () => {
    const rewrite = await openJd();
    const original = screen.getByRole('region', { name: 'Original (v1)' });
    expect(within(original).getByText('You must be a young, energetic digital native.').className).toMatch(/\S/);
    expect(within(rewrite).getByText('We welcome applicants of every background and age.')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Compliance notes' })).getByText(/young, energetic digital native/)).toBeTruthy();
  });

  it('needs a comment to request changes, then approves and becomes read-only', async () => {
    await openJd();
    fireEvent.click(screen.getByRole('button', { name: 'Request changes' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Request changes' }));
    expect(await within(dialog).findByText('Enter a comment to request changes.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve JD' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve JD' }));
    expect(await screen.findByText('JD v2 approved; it is now the JD in use.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Approve JD' })).toBeNull());
    expect(screen.queryByRole('button', { name: 'Edit rewrite' })).toBeNull();
  });
});

function renderLanding() {
  render(
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: null, candidateId: null }} />
    </FluentProvider>,
  );
}

describe('Landing dashboard', () => {
  const scope = (n: number) => screen.findByText(`${n} open requisitions`);

  it('opens on the dashboard with the scope, counts and pipeline, and no scores', async () => {
    renderLanding();
    expect(await screen.findByRole('tab', { name: 'Dashboard', selected: true })).toBeTruthy();
    expect(await scope(5)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Decisions waiting on people' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Requisitions by stage' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Candidates by queue' })).toBeTruthy();
    expect(screen.queryByText(/\b(score|rank(ed|ing)?)\b/i)).toBeNull();
  });

  it('filters every count by recruiter and remembers the filter', async () => {
    renderLanding();
    await scope(5);
    fireEvent.click(screen.getByRole('combobox', { name: 'Recruiter' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Recruiter 2 (synthetic)' }));
    expect(await scope(2)).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('ta-os.dashboard.filter') ?? '{}')).toMatchObject({ recruiterId: 'u4' });
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await scope(5)).toBeTruthy();
  });

  it('shows my requisitions only', async () => {
    renderLanding();
    await scope(5);
    fireEvent.click(screen.getByRole('switch', { name: 'My requisitions' }));
    expect(await scope(3)).toBeTruthy();
  });

  it('filters by a recruiter selected in Workload', async () => {
    renderLanding();
    const workload = await screen.findByRole('region', { name: 'Workload' });
    fireEvent.click(within(workload).getByRole('button', { name: /Recruiter 2 \(synthetic\)/ }));
    expect(await scope(2)).toBeTruthy();
  });

  it('lists the longest-waiting decisions with their age and opens the right page', async () => {
    renderLanding();
    const list = await screen.findByRole('list', { name: 'Decisions waiting' });
    const [oldest] = within(list).getAllByRole('listitem');
    expect(within(oldest).getByText('Record outcome')).toBeTruthy();
    expect(within(oldest).getByText('12 days')).toBeTruthy();
    const row = within(list).getByText('REQ-0004 Cloud architect (synthetic)').closest('li')!;
    expect(within(row).getByText('Move screened candidates')).toBeTruthy();
    expect(within(row).getByText('Recruiter 2 (synthetic)')).toBeTruthy();
    fireEvent.click(within(list).getByText('Lock criteria'));
    expect(await screen.findByRole('tab', { name: 'Criteria', selected: true })).toBeTruthy();
  });

  it('shows only what waits on hiring managers', async () => {
    renderLanding();
    const queue = await screen.findByRole('region', { name: 'Needs attention' });
    fireEvent.click(within(queue).getByRole('tab', { name: /Hiring managers/ }));
    const roles = within(within(queue).getByRole('list', { name: 'Decisions waiting' })).getAllByText(/^(Hiring manager|Recruiter)$/);
    expect(roles.length).toBeGreaterThan(0);
    expect(roles.every((r) => r.textContent === 'Hiring manager')).toBe(true);
  });

  it('watches the busiest, recent and stalled requisitions', async () => {
    renderLanding();
    const watch = await screen.findByRole('region', { name: 'Requisitions to watch' });
    expect(within(watch).getByRole('table', { name: 'Most candidates waiting' })).toBeTruthy();
    fireEvent.click(within(watch).getByRole('tab', { name: 'Recently opened' }));
    expect(within(within(watch).getByRole('table', { name: 'Recently opened' })).getAllByRole('row')).toHaveLength(6);
    fireEvent.click(within(watch).getByRole('tab', { name: /Stalled/ }));
    const stalled = within(watch).getByRole('table', { name: 'Stalled' });
    expect(within(stalled).getByText('REQ-0004 Cloud architect (synthetic)')).toBeTruthy();
    expect(within(stalled).queryByText(/REQ-0001/)).toBeNull();
    fireEvent.click(within(watch).getByText('All requisitions'));
    expect(await screen.findByRole('table', { name: 'Requisitions' })).toBeTruthy();
  });

  it('shows the inbox as coming soon', async () => {
    renderLanding();
    fireEvent.click(await screen.findByRole('tab', { name: /Inbox/ }));
    expect(await screen.findByText('Coming soon')).toBeTruthy();
  });
});

describe('Requisitions list', () => {
  async function renderList() {
    renderLanding();
    fireEvent.click(await screen.findByRole('tab', { name: 'Requisitions' }));
    return screen.findByRole('table', { name: 'Requisitions' });
  }

  it('opens on the list with status, candidates and what waits', async () => {
    const table = await renderList();
    expect(within(table).getByText('REQ-0002 Data analyst (synthetic)')).toBeTruthy();
    const row = within(table).getByText('REQ-0001 Platform Engineer (synthetic)').closest('tr')!;
    expect(within(row).getByText('Interviewing')).toBeTruthy();
    expect(within(row).getByText(/decisions?$/)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Criteria' })).toBeNull();
  });

  it('searches, opens a requisition and comes back', async () => {
    const table = await renderList();
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: 'analyst' } });
    await waitFor(() => expect(within(table).queryByText('REQ-0001 Platform Engineer (synthetic)')).toBeNull());
    fireEvent.change(screen.getByRole('textbox', { name: 'Search requisitions' }), { target: { value: '' } });
    fireEvent.click(await within(table).findByText('REQ-0001 Platform Engineer (synthetic)'));
    expect(await screen.findByRole('tab', { name: 'Home', selected: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(await screen.findByRole('table', { name: 'Requisitions' })).toBeTruthy();
  });
});
