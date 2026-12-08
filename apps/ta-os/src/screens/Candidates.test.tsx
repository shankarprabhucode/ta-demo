// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../data/fake';
import type { RunState, TaOsData } from '../data/types';
import { Candidates } from './Candidates';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The pipeline of REQ-0001 with a run the test controls: what the requisition says while and after the match. */
async function show(run: { now: RunState }) {
  const fake = createFakeData();
  const loads = vi.fn(fake.loadHome);
  const data: TaOsData = {
    ...fake,
    loadHome: async (id) => {
      const h = await loads(id);
      h.requisition.requestedAction = run.now.requestedAction;
      h.requisition.lastRun = run.now.lastRun;
      return h;
    },
    readRun: async () => ({ ...run.now }),
    requestAction: async (_id, action) => {
      run.now = { ...run.now, requestedAction: action };
    },
  };
  render(
    <FluentProvider theme={webLightTheme}>
      <Candidates data={data} requisitionId="r1" actorId="u1" reloadKey={0} initialApplicationId={null} onAddCandidate={() => undefined} onOpenInbox={() => undefined} onOpenBrief={() => undefined} />
    </FluentProvider>,
  );
  const start = await screen.findByRole('button', { name: 'Run matching' });
  // From here the clock is the test's, so the page's 10-second look can be stepped.
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fireEvent.click(start);
  await screen.findByText(/The AI match started for every candidate not matched yet/);
  return loads;
}

describe('The AI match, followed to its end', () => {
  it('shows the result by itself when the flow has finished, and stops saying it is running', async () => {
    const run = { now: { requestedAction: null, lastRun: null, rowVersion: '1' } as RunState };
    const loads = await show(run);
    const before = loads.mock.calls.length;
    // Still running after the first look: nothing changes.
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.queryByText(/The AI match finished/)).toBeNull();
    // The flow clears the request and writes its last run.
    run.now = { requestedAction: null, lastRun: 'Run matching: matched 6 applications against criteria v1 at 2026-11-30T01:40:31Z', rowVersion: '2' };
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await screen.findByText('The AI match finished. Each candidate below shows what it found.')).toBeTruthy();
    expect(loads.mock.calls.length).toBeGreaterThan(before);
    expect(screen.queryByText(/The AI match is running/)).toBeNull();
  });

  it('says what the flow said when the match failed', async () => {
    const run = { now: { requestedAction: null, lastRun: null, rowVersion: '1' } as RunState };
    await show(run);
    run.now = { requestedAction: null, lastRun: 'Run matching FAILED at 2026-11-30T01:40:31Z: Advance_status: the criteria are not locked yet', rowVersion: '2' };
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(await screen.findByText(/^Run matching FAILED at .*the criteria are not locked yet$/)).toBeTruthy();
  });
});

describe('A candidate who has just arrived (ADR 0022)', () => {
  it('is shown as being matched by itself, with nothing to press, and the page looks again', async () => {
    const fake = createFakeData();
    const loads = vi.fn(fake.loadHome);
    let matched = false;
    const data: TaOsData = {
      ...fake,
      loadHome: async (id) => {
        const h = await loads(id);
        // Everyone not matched yet arrived a minute ago; later the flow has matched them.
        for (const a of h.applications) {
          if (!a.queue || a.queue === 'Unscreened') {
            a.since = new Date(Date.now() - 60_000).toISOString();
            if (matched) a.queue = 'Unclear';
          }
        }
        return h;
      },
    };
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(
      <FluentProvider theme={webLightTheme}>
        <Candidates data={data} requisitionId="r1" actorId="u1" reloadKey={0} initialApplicationId={null} onAddCandidate={() => undefined} onOpenInbox={() => undefined} onOpenBrief={() => undefined} />
      </FluentProvider>,
    );
    expect(await screen.findByText(/being read and matched to the criteria/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Run matching' })).toBeNull();
    const before = loads.mock.calls.length;
    matched = true;
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    await waitFor(() => expect(screen.queryByText(/being read and matched to the criteria/)).toBeNull());
    expect(loads.mock.calls.length).toBeGreaterThan(before);
  });
});

