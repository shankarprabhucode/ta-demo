// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { protectedGroundWording } from '../../domain/bias';
import { BiasPanel } from './BiasPanel';

afterEach(cleanup);

describe('BiasPanel', () => {
  it('shows six lines, then all of them on request', () => {
    const findings = protectedGroundWording(Array.from({ length: 8 }, (_, i) => `Line ${i + 1}: applicants must be young.`).join('\n'));
    expect(findings).toHaveLength(8);
    render(
      <FluentProvider theme={webLightTheme}>
        <BiasPanel findings={findings} covered={() => false} />
      </FluentProvider>,
    );
    const list = screen.getByRole('list', { name: 'Protected-ground wording' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('Showing 6 of 8')).toBeTruthy();
    expect(screen.getByText(/None of these lines is a criterion/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all 8' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Show fewer' })).toBeTruthy();
  });
});
