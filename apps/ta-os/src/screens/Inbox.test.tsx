// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../data/fake';
import type { TaOsData } from '../data/types';
import { Inbox } from './Inbox';

afterEach(cleanup);

async function show(checkInbox: TaOsData['checkInbox']) {
  const fake = createFakeData();
  const list = vi.fn(fake.listInboxMessages);
  const data: TaOsData = { ...fake, listInboxMessages: list, checkInbox };
  render(
    <FluentProvider theme={webLightTheme}>
      <Inbox data={data} actorId="u1" reloadKey={0} requisitions={[]} onOpenApplication={() => undefined} onAddCandidate={() => undefined} />
    </FluentProvider>,
  );
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  await screen.findByRole('tab', { name: /Watched folders · [1-9]/ });
  return list;
}

describe('Refresh on the Inbox', () => {
  it('checks Outlook now, says what it found and reads the list again', async () => {
    let finish: (v: { added: number }) => void = () => undefined;
    const check = vi.fn(() => new Promise<{ added: number }>((resolve) => (finish = resolve)));
    const list = await show(check);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(((await screen.findByRole('button', { name: 'Checking Outlook…' })) as HTMLButtonElement).disabled).toBe(true);
    finish({ added: 2 });
    expect(await screen.findByText(/Checked Outlook: 2 new emails/)).toBeTruthy();
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy();
  });

  it('still reads the list again when Outlook could not be checked, and says so', async () => {
    const list = await show(() => Promise.reject(new Error('the flow is off')));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/Outlook could not be checked just now \(the flow is off\)/)).toBeTruthy();
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });
});
