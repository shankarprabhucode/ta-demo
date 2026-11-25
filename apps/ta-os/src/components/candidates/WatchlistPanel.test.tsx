// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import { WatchlistPanel } from './WatchlistPanel';

afterEach(cleanup);

const show = (applicationId: string, data = createFakeData()) => {
  render(
    <FluentProvider theme={webLightTheme}>
      <WatchlistPanel data={data} applicationId={applicationId} actorId="u2" reloadKey={0} />
    </FluentProvider>,
  );
  return data;
};

describe('WatchlistPanel', () => {
  it('says a clean resume is clear', async () => {
    show('c1');
    expect(await screen.findByText(/No employer or university on the watchlists/)).toBeTruthy();
  });

  it('shows a hit with the resume line, and Interview waits for the decision', async () => {
    const data = show('c3');
    expect(await screen.findByText('Platform engineer, Brightpath Infosystems Private Limited (2019-2022)')).toBeTruthy();
    expect(screen.getByText('DNH Yes')).toBeTruthy();
    expect(screen.getByText('Match · to review')).toBeTruthy();
    await expect(data.transition({ applicationId: 'c3', action: 'MoveToInterview', actorId: 'u2', comment: 'ok', correlationId: 'x' })).rejects.toThrow(/watchlist/);
  });

  it('needs a reason to clear, then records the decision', async () => {
    const data = show('c3');
    const decide = vi.spyOn(data, 'decideWatchlist');
    fireEvent.click(await screen.findByRole('button', { name: 'Record decision' }));
    fireEvent.click(screen.getByLabelText(/Cleared/));
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    expect(await screen.findByText(/Say why the hit is cleared/)).toBeTruthy();
    expect(decide).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'A different company with the same name, in Delhi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save decision' }));
    expect(await screen.findByText('Match · cleared')).toBeTruthy();
    expect(decide).toHaveBeenCalledWith('c3', 'Cleared', 'A different company with the same name, in Delhi', 'u2');
    await data.transition({ applicationId: 'c3', action: 'MoveToInterview', actorId: 'u2', comment: 'ok', correlationId: 'x' });
  });
});
