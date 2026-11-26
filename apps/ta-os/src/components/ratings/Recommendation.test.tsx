// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import { CandidateInterviews } from './CandidateInterviews';

afterEach(cleanup);

async function show(data: ReturnType<typeof createFakeData>, opts: { actorId: string; applicationId: string; code: string; kit: { id: string; version: number } | null }) {
  render(
    <FluentProvider theme={webLightTheme}>
      <CandidateInterviews
        data={data}
        requisitionId="r1"
        applicationId={opts.applicationId}
        code={opts.code}
        queue="Interview"
        actorId={opts.actorId}
        levels={await data.listLevels('r1')}
        interviews={await data.listInterviews('r1')}
        kit={opts.kit}
        users={{ p1: 'Panel 1 (synthetic)', p2: 'Panel 2 (synthetic)' }}
        onChanged={vi.fn()}
      />
    </FluentProvider>,
  );
}

describe('interviewer recommendation (ADR 0015)', () => {
  it('asks for Move ahead, Hold or Reject and feedback, with the kit questions as optional guidance', async () => {
    const data = createFakeData();
    const submit = vi.spyOn(data, 'submitFeedback');
    await show(data, { actorId: 'p2', applicationId: 'c5', code: 'C-0005', kit: { id: 'kit2', version: 2 } });

    fireEvent.click(await screen.findByRole('button', { name: 'Give feedback' }));
    const dialog = await screen.findByRole('dialog', { name: /Your feedback: C-0005, L2 Hiring manager/ });
    expect(within(dialog).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Move ahead', 'Hold', 'Reject']);
    expect(within(dialog).queryByText(/Below bar|Exceeds/)).toBeNull();
    expect(await within(dialog).findByText(/Interview questions for this round/)).toBeTruthy();

    const send = within(dialog).getByRole('button', { name: 'Submit feedback' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Hold' }));
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Strong on the platform; wants a second look at team fit.' } });
    fireEvent.click(send);
    await vi.waitFor(() => expect(submit).toHaveBeenCalledWith('iv2', { recommendation: 'Hold', feedback: 'Strong on the platform; wants a second look at team fit.' }, 'p2'));
  });

  it('shows each recommendation as words, never a count', async () => {
    const data = createFakeData();
    await show(data, { actorId: 'u2', applicationId: 'c5', code: 'C-0005', kit: { id: 'kit2', version: 2 } });
    const l1 = await screen.findByRole('region', { name: 'L1 Technical' });
    expect(within(l1).getByText('Move ahead')).toBeTruthy();
    expect(screen.queryByText(/\d+ (of \d+ )?(say|recommend)|\baverage\b|\btotal\b/i)).toBeNull();
  });

  it('schedules an interview with no interview kit', async () => {
    const data = createFakeData();
    const schedule = vi.spyOn(data, 'scheduleInterview');
    await show(data, { actorId: 'u2', applicationId: 'c6', code: 'C-0006', kit: null });
    expect(screen.queryByText(/Publish the interview kit/)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule L1 Technical' }));
    const dialog = await screen.findByRole('dialog', { name: 'Schedule L1 Technical for C-0006' });
    fireEvent.change(within(dialog).getByLabelText(/Date/), { target: { value: '2026-12-02' } });
    fireEvent.click(within(dialog).getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: /Panel 1/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule' }));
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'c6', kitId: null })));
  });
});
