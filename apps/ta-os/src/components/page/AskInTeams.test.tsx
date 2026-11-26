// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AskInTeams } from './AskInTeams';

describe('AskInTeams', () => {
  it('shows the message for the requisition and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<AskInTeams code="REQ-1035" />);
    const box = screen.getByRole('group', { name: 'Ask in Teams' });
    expect(within(box).getByText('Fetch market data for REQ-1035')).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'Copy' }));
    expect(await within(box).findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith('Fetch market data for REQ-1035');
  });
});
