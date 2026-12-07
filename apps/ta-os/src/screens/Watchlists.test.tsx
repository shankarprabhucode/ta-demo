// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../data/fake';
import type { TaOsData } from '../data/types';
import { Watchlists } from './Watchlists';

afterEach(cleanup);

async function open() {
  const fake = createFakeData();
  const replace = vi.fn(fake.replaceWatchlist);
  const data: TaOsData = { ...fake, replaceWatchlist: replace };
  render(
    <FluentProvider theme={webLightTheme}>
      <Watchlists data={data} reloadKey={0} onReview={() => undefined} />
    </FluentProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /list: USA/ }));
  await screen.findByRole('dialog');
  return replace;
}

// Every organisation below is invented.
describe('Loading a watchlist', () => {
  it('shows the columns it found and lets a person change one before saving', async () => {
    const replace = await open();
    fireEvent.change(screen.getByPlaceholderText('Paste the sheet here'), { target: { value: 'Company Name\tAddress\tCity\tState\nQuorrafin Inc\t1 Main St\tSpringfield\tIL\n' } });
    expect(await screen.findByText(/1 entry read/)).toBeTruthy();
    expect((screen.getByLabelText('City') as HTMLSelectElement).value).toBe('2');
    // The person says the city is in the State column.
    fireEvent.change(screen.getByLabelText('City'), { target: { value: '3' } });
    expect(await screen.findByText(/First: Quorrafin Inc, IL, IL/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replace the list' }));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace.mock.calls[0]![1]).toEqual([expect.objectContaining({ name: 'Quorrafin Inc', city: 'IL', address: '1 Main St' })]);
  });

  it('asks for the name column when the headings are not ones it knows, then reads the sheet', async () => {
    await open();
    fireEvent.change(screen.getByPlaceholderText('Paste the sheet here'), { target: { value: 'Organisation\tTown\nQuorrafin Inc\tSpringfield\nBrightpath Infosystems\tPune\n' } });
    expect(await screen.findByText(/Choose below which column holds the name/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Replace the list' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '0' } });
    expect(await screen.findByText(/2 entries read/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Replace the list' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('turns away the older .xls format with what to do', async () => {
    await open();
    const file = new File(['x'], 'lists.xls');
    fireEvent.change(screen.getByLabelText('Upload an Excel or CSV file'), { target: { files: [file] } });
    expect(await screen.findByText(/save the workbook as \.xlsx/)).toBeTruthy();
  });
});
