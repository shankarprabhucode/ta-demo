// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../data/fake';
import { AllCandidates } from './AllCandidates';

afterEach(cleanup);

const show = (data = createFakeData()) => {
  const onOpen = vi.fn();
  render(
    <FluentProvider theme={webLightTheme}>
      <AllCandidates data={data} reloadKey={0} actorId="u2" onOpen={onOpen} />
    </FluentProvider>,
  );
  return { data, onOpen };
};

describe('candidate profile', () => {
  it('opens from the Candidates tab with details, the watchlist check and the applications', async () => {
    show();
    fireEvent.click(await screen.findByRole('button', { name: "Open C-0001's profile" }));
    expect(await screen.findByRole('heading', { name: 'C-0001' })).toBeTruthy();
    expect(screen.getByText('Watchlist check')).toBeTruthy();
    expect(within(screen.getAllByRole('table', { name: 'Applications' })[0]!).getByText(/REQ-0001/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'All candidates' }));
    expect(await screen.findByRole('heading', { name: 'Candidates' })).toBeTruthy();
  });

  it('suggests an open requisition with verified evidence, and adds the candidate only when asked', async () => {
    const { data } = show();
    const add = vi.spyOn(data, 'addExistingCandidate');
    fireEvent.click(await screen.findByRole('button', { name: "Open C-0001's profile" }));
    const match = await screen.findByRole('listitem', { name: 'REQ-0002 match' });
    expect(within(match).getByText('“Built Power BI dashboards for three regions”')).toBeTruthy();
    expect(add).not.toHaveBeenCalled();
    fireEvent.click(within(match).getByRole('button', { name: 'Add to REQ-0002' }));
    await vi.waitFor(() => expect(add).toHaveBeenCalledWith('r2', 'p1'));
  });

  it('asks for a new check of the open requisitions', async () => {
    const { data } = show();
    const ask = vi.spyOn(data, 'requestFit');
    fireEvent.click(await screen.findByRole('button', { name: "Open C-0001's profile" }));
    fireEvent.click(await screen.findByRole('button', { name: 'Check open requisitions' }));
    await vi.waitFor(() => expect(ask).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText(/Checking the open requisitions/)).toBeTruthy();
  });
});
