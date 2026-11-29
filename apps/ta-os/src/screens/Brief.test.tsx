// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFakeData } from '../data/fake';
import type { HomeData, TaOsData } from '../data/types';
import { Brief } from './Brief';

afterEach(cleanup);

/** The Brief of a requisition whose case file is as `change` leaves it. */
async function show(change: (h: HomeData) => void, over: Partial<TaOsData> = {}) {
  const fake = createFakeData();
  const data: TaOsData = {
    ...fake,
    loadHome: async (id) => {
      const h = await fake.loadHome(id);
      change(h);
      return h;
    },
    listJds: async () => [],
    listCriteriaVersions: async () => [],
    listBriefs: async () => [],
    ...over,
  };
  render(
    <FluentProvider theme={webLightTheme}>
      <Brief data={data} requisitionId="r1" actorId="u1" reloadKey={0} onOpen={() => undefined} onOpenStandard={() => undefined} />
    </FluentProvider>,
  );
  return screen.findByRole('list', { name: 'Brief steps' });
}

const fresh = (h: HomeData, minutesAgo: number) => {
  h.criteria = null;
  h.brief = null;
  h.requisition.requestedAction = null;
  h.requisition.lastRun = null;
  h.requisition.status = 'Draft';
  h.applications = [];
  h.jd = { id: 'j1', table: 'ta_jdversion', version: 1, status: null, decidedAt: null, decidedById: null, createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(), kind: 'Original' };
};

describe('Brief setup while the steps run by themselves', () => {
  it('offers no button for a step that is starting or running: it says the step runs by itself', async () => {
    const steps = await show((h) => fresh(h, 1));
    expect(within(steps).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'))[1]).toBe('Criteria: Running');
    const criteria = await screen.findByRole('region', { name: 'Criteria' });
    expect(within(criteria).getByText(/^This runs by itself\. Nothing to press/)).toBeTruthy();
    expect(within(criteria).queryByRole('button', { name: 'Extract criteria' })).toBeNull();
  });

  it('gives the button back, as the way to run it again, when the step never started', async () => {
    const steps = await show((h) => fresh(h, 30));
    expect(within(steps).getAllByRole('listitem').map((l) => l.getAttribute('aria-label'))[1]).toBe('Criteria: Next step');
    const criteria = await screen.findByRole('region', { name: 'Criteria' });
    expect(within(criteria).getByRole('button', { name: 'Extract criteria' })).toBeTruthy();
    expect(within(criteria).queryByText(/runs by itself/)).toBeNull();
  });

  it('offers no Fetch market data while the assistant is researching, and shows the Teams way', async () => {
    await show((h) => {
      fresh(h, 30);
      h.criteria = { id: 'k1', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: new Date().toISOString() };
      h.requisition.lastRun = `Fetch market data: asked the TA OS assistant for web research; the market brief is built when it answers at ${new Date(Date.now() - 60_000).toISOString()}`;
    });
    const market = await screen.findByRole('region', { name: 'Market research' });
    expect(within(market).getByText(/^This runs by itself/)).toBeTruthy();
    expect(within(market).queryByRole('button', { name: 'Fetch market data' })).toBeNull();
    // Nothing answers where the assistant's workflow is not set up, so the Teams way is shown while it waits.
    expect(within(market).getByRole('group', { name: 'Ask in Teams' })).toBeTruthy();
  });
});
