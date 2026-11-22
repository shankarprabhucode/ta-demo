// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import { StartAiStep } from './StartAiStep';

afterEach(cleanup);

const show = (action: 'Build interview kit' | 'Extract criteria', data = createFakeData()) => {
  render(
    <FluentProvider theme={webLightTheme}>
      <StartAiStep data={data} requisitionId="r1" action={action} title="Empty" text="What this step is for." onDone={() => undefined} />
    </FluentProvider>,
  );
  return data;
};

describe('StartAiStep', () => {
  it('offers the AI action when it can run, presses it, and says it is running', async () => {
    const data = createFakeData();
    const press = vi.spyOn(data, 'requestAction');
    show('Build interview kit', data);
    fireEvent.click(await screen.findByRole('button', { name: 'Build interview kit' }));
    expect(await screen.findByText(/^Build interview kit is running/)).toBeTruthy();
    expect(press).toHaveBeenCalledWith('r1', 'Build interview kit');
  });

  it('stops a request so it can be run again', async () => {
    const data = createFakeData();
    // A request nothing picks up: the flow is off, so Requested action stays set.
    vi.spyOn(data, 'requestAction').mockImplementation(async () => {});
    const clear = vi.spyOn(data, 'clearAction');
    show('Build interview kit', data);
    fireEvent.click(await screen.findByRole('button', { name: 'Build interview kit' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('button', { name: 'Build interview kit' })).toBeTruthy();
    expect(clear).toHaveBeenCalledWith('r1');
  });

  it('says why not when the action cannot run', async () => {
    show('Extract criteria');
    expect(await screen.findByText(/^Not yet: criteria v1 are locked/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Extract criteria' })).toBeNull();
  });
});
