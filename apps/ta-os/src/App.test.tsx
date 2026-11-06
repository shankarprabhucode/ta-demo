// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';
import { createFakeData } from './data/fake';

afterEach(cleanup);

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
    expect(screen.queryByText(/score|rank/i)).toBeNull();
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
    expect(screen.queryByText(/score|rank/i)).toBeNull();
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
