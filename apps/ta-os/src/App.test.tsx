// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';
import { createFakeData } from './data/fake';

afterEach(cleanup);

function renderApp() {
  return render(
    <FluentProvider theme={webLightTheme}>
      <App data={createFakeData()} launch={{ reqId: 'r1', candidateId: null }} />
    </FluentProvider>,
  );
}

describe('Screening queues', () => {
  it('shows one column per queue and no scores', async () => {
    renderApp();
    const mixed = await screen.findByRole('region', { name: 'Mixed' });
    expect(within(mixed).getByText('C-0002')).toBeTruthy();
    expect(screen.queryByText(/score|rank/i)).toBeNull();
  });

  it('moves a candidate to interview from the evidence panel', async () => {
    renderApp();
    fireEvent.click(await screen.findByText('C-0002'));
    fireEvent.click(await screen.findByRole('button', { name: 'Move to interview' }));
    expect(await screen.findByText(/moved from Mixed to Interview/)).toBeTruthy();
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Interview' })).getByText('C-0002')).toBeTruthy());
  });

  it('asks for a reason before putting on hold', async () => {
    renderApp();
    fireEvent.click(await screen.findByText('C-0001'));
    fireEvent.click(await screen.findByRole('button', { name: 'Put on hold' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Put on hold' }));
    expect(await within(dialog).findByText('Enter a reason first.')).toBeTruthy();
  });
});
