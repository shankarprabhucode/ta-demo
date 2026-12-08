// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFakeData } from '../data/fake';
import type { TaOsData } from '../data/types';
import { MarketBrief } from './MarketBrief';

afterEach(cleanup);

function show(source: string) {
  const fake = createFakeData();
  const data: TaOsData = {
    ...fake,
    loadBrief: async (brief) => {
      const content = await fake.loadBrief(brief);
      return { ...content, fetch: content.fetch ? { ...content.fetch, source } : content.fetch };
    },
  };
  render(
    <FluentProvider theme={webLightTheme}>
      <MarketBrief data={data} requisitionId="r1" requisitionCode="REQ-0001" actorId="u1" reloadKey={0} />
    </FluentProvider>,
  );
}

describe('A brief built on sample research (ADR 0023)', () => {
  it('says it is sample data, not real market figures, at the top and beside the inputs', async () => {
    show('Sample data (AI-written, not real market figures)');
    expect(await screen.findByText('Sample data, not real market figures.')).toBeTruthy();
    expect(screen.getByText(/Do not use them for a pay decision/)).toBeTruthy();
    expect(screen.getByText(/checked against that sample text only/)).toBeTruthy();
    expect(screen.queryByText(/Live web research by the GTAOS assistant/)).toBeNull();
  });

  it('says nothing of the kind for web research', async () => {
    show('GTAOS assistant (web search)');
    expect(await screen.findByText(/Live web research by the GTAOS assistant/)).toBeTruthy();
    expect(screen.queryByText(/Sample data, not real market figures/)).toBeNull();
  });
});
