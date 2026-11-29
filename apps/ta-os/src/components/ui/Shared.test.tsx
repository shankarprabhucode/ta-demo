// @vitest-environment jsdom
import { FluentProvider } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialsOf } from '../../domain/format';
import { matchLabel } from '../../domain/pipeline';
import { taTheme } from '../../theme';
import { Button } from './Button';
import { Card, CardRow } from './Card';
import { DecisionForm } from './DecisionForm';
import { NextStepBanner } from './NextStepBanner';
import { PipelineCard } from './PipelineCard';
import { RequisitionHeader } from './RequisitionHeader';
import { TopBar } from './TopBar';

afterEach(cleanup);
const show = (node: React.ReactNode) => render(<FluentProvider theme={taTheme}>{node}</FluentProvider>);

describe('shared components', () => {
  it('top bar: four sections and Settings, the open one marked, the inbox count said in words', () => {
    const go = vi.fn();
    const settings = vi.fn();
    show(
      <TopBar
        items={[
          { key: 'today', label: 'Today' },
          { key: 'requisitions', label: 'Requisitions' },
          { key: 'candidates', label: 'Candidates' },
          { key: 'inbox', label: 'Inbox', count: 2 },
        ]}
        current="requisitions"
        onNavigate={go}
        onHome={vi.fn()}
        settingsOpen={false}
        onSettings={settings}
        user={{ name: 'Recruiter 1 (synthetic)', role: 'Recruiter' }}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'TA OS' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['Today', 'Requisitions', 'Candidates', 'Inbox2']);
    expect(within(nav).getByRole('button', { name: 'Requisitions' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(nav).getByRole('button', { name: 'Inbox, 2 waiting for a person' }));
    expect(go).toHaveBeenCalledWith('inbox');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(settings).toHaveBeenCalled();
    expect(screen.getByText('Recruiter 1 (synthetic)')).toBeTruthy();
    expect(screen.getByText('R1')).toBeTruthy();
  });

  it('initials come from the first and last word, without a bracketed note', () => {
    expect(initialsOf('Shankar Prabhu')).toBe('SP');
    expect(initialsOf('HR Manager 1 (synthetic)')).toBe('H1');
    expect(initialsOf('Panel')).toBe('PA');
    expect(initialsOf('')).toBe('?');
  });

  it('requisition header: title, the stage in words, one line of facts and the tabs', () => {
    const select = vi.fn();
    show(
      <RequisitionHeader
        title="Platform Engineer (synthetic)"
        stage="Interviewing"
        meta={[
          { label: 'Req', value: 'REQ-0001' },
          { label: 'Grade', value: 'C1' },
          { label: 'Location', value: 'Toronto' },
        ]}
        tabs={[
          ['brief', 'Brief'],
          ['candidates', 'Candidates · 6'],
          ['activity', 'Activity'],
        ]}
        selected="brief"
        onSelect={select}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Platform Engineer (synthetic)' })).toBeTruthy();
    expect(screen.getByText('Interviewing')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Brief', selected: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Candidates · 6' }));
    expect(select).toHaveBeenCalledWith('candidates');
  });

  it('card and next-step banner: a labelled region with rows, and a banner that says its label in words', () => {
    show(
      <>
        <Card title="Needs your decision" aside="Nothing moves until you decide.">
          <CardRow actions={<Button>Review JD</Button>}>Approve job description v2</CardRow>
        </Card>
        <NextStepBanner tone="warning" label="Step 2 · review and lock" title="Lock the criteria screening should use." detail="The AI extracted 8.">
          <Button appearance="primary">Lock 6 criteria</Button>
        </NextStepBanner>
      </>,
    );
    const card = screen.getByRole('region', { name: 'Needs your decision' });
    expect(within(card).getByRole('heading', { level: 2, name: 'Needs your decision' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Review JD' })).toBeTruthy();
    const banner = screen.getByRole('status');
    expect(within(banner).getByText('Step 2 · review and lock')).toBeTruthy();
    expect(within(banner).getByRole('button', { name: 'Lock 6 criteria' })).toBeTruthy();
  });

  it('decision form: a choice and a reason are both required before anything is recorded', () => {
    const submit = vi.fn();
    const later = vi.fn();
    show(
      <DecisionForm
        legend="Your call"
        options={[
          { value: 'Cleared', label: 'Clear it', detail: 'Not the same organisation.' },
          { value: 'Confirmed', label: 'Confirm it', detail: 'It is the same organisation.' },
        ]}
        note="Written to the activity log with your name."
        submitLabel="Record and go to next"
        onSubmit={submit}
        onLater={later}
      />,
    );
    const group = screen.getByRole('group', { name: 'Your call' });
    fireEvent.click(within(group).getByRole('button', { name: 'Record and go to next' }));
    expect(within(group).getByText('Choose one of the options first.')).toBeTruthy();
    expect(within(group).getByText('Give a reason. It is logged with your name.')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.click(within(group).getByRole('radio', { name: /Clear it/ }));
    fireEvent.change(within(group).getByRole('textbox', { name: /Reason/ }), { target: { value: '  A different company in Delhi  ' } });
    fireEvent.click(within(group).getByRole('button', { name: 'Record and go to next' }));
    expect(submit).toHaveBeenCalledWith('Cleared', 'A different company in Delhi');
    fireEvent.click(within(group).getByRole('button', { name: 'Decide later' }));
    expect(later).toHaveBeenCalled();
  });

  it('pipeline card: the ID, the watchlist in words, the must-haves said for a screen reader, one action', () => {
    const open = vi.fn();
    const act = vi.fn();
    show(
      <ul>
        <PipelineCard
          code="C-0006"
          watchlist={{ kind: 'met', text: 'Watchlist clear' }}
          bars={['partly', 'met', 'unclear', 'met']}
          summary="2 met · 1 partly · 1 unclear"
          sub="17 days waiting"
          action={{ label: 'Screen', primary: true, onClick: act }}
          onOpen={open}
        />
      </ul>,
    );
    const card = screen.getByRole('listitem', { name: 'C-0006' });
    expect(within(card).getByText('Watchlist clear')).toBeTruthy();
    expect(within(card).getByRole('img', { name: 'Must-haves: 2 met, 1 partly met, 1 unclear' })).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Open C-0006' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Screen' }));
    expect(open).toHaveBeenCalled();
    expect(act).toHaveBeenCalled();
    expect(matchLabel(['notRun', 'notRun'])).toBe('Must-haves: 2 not matched yet');
  });
});
