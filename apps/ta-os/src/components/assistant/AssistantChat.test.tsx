// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import type { TaOsData } from '../../data/types';
import { AssistantChat } from './AssistantChat';

afterEach(cleanup);

type Ask = TaOsData['askAssistant'];

function open(askAssistant: Ask) {
  const onOpenRequisition = vi.fn();
  render(
    <FluentProvider theme={webLightTheme}>
      <AssistantChat data={{ ...createFakeData(), askAssistant }} actorId="u1" onOpenRequisition={onOpenRequisition} onNewRequisition={() => undefined} />
    </FluentProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open the assistant' }));
  const panel = within(screen.getByRole('dialog', { name: 'Assistant' }));
  const send = (text: string) => {
    fireEvent.change(panel.getByRole('textbox', { name: 'Your question' }), { target: { value: text } });
    fireEvent.click(panel.getByRole('button', { name: 'Send' }));
  };
  return { panel, send, onOpenRequisition };
}

const ok = (answer: object) => ({ result: 'ok', answer: JSON.stringify(answer), promptVersion: 'TA Assistant answer v1', message: '' });

describe('The in-app assistant', () => {
  it('shows the AI answer with names put back, marked as AI, and opens the requisition it names', async () => {
    const ask = vi.fn<Ask>(async () => ok({ kind: 'answer', title: 'REQ-0001 waits on [P1]', lines: ['Three candidates to screen'], requisitions: ['REQ-0001'], new_requisition: false }));
    const { panel, send, onOpenRequisition } = open(ask);
    send('What is stuck on the platform role?');
    expect(await panel.findByText('Assistant · AI answer')).toBeTruthy();
    expect(panel.getByText('Three candidates to screen')).toBeTruthy();
    // The token became a name on the screen, and no name went to the prompt.
    expect(panel.queryByText(/\[P1\]/)).toBeNull();
    const sent = ask.mock.calls[0]![0];
    expect(sent.factsJson).not.toMatch(/\(synthetic\)"?,"recruiter|HR Manager|Recruiter 1/);
    expect(JSON.parse(sent.factsJson).viewer).toBe('[P1]');
    fireEvent.click(panel.getByRole('button', { name: 'Open REQ-0001' }));
    expect(onOpenRequisition).toHaveBeenCalledWith('r1', undefined);
  });

  it('never sends a market question to the prompt', async () => {
    const ask = vi.fn<Ask>(async () => ok({ kind: 'answer', title: 'x', lines: [], requisitions: [], new_requisition: false }));
    const { panel, send } = open(ask);
    send('What salary should we offer for REQ-0001?');
    expect(await panel.findByText('This needs the Teams assistant')).toBeTruthy();
    expect(ask).not.toHaveBeenCalled();
  });

  it('answers by its fixed rules, and says why, when the prompt fails or answers in the wrong shape', async () => {
    const { panel, send } = open(async () => ({ result: 'ok', answer: '{"verdict":"best"}', promptVersion: null, message: '' }));
    send('Show the open requisitions');
    expect(await panel.findByText(/^\d+ open requisitions?$/)).toBeTruthy();
    expect(panel.getByText(/^The AI answer was not available \(its answer was not in the agreed shape\)/)).toBeTruthy();
    cleanup();
    const failed = open(async () => {
      throw new Error('No AI Builder credits');
    });
    failed.send('Show the open requisitions');
    expect(await failed.panel.findByText(/^The AI answer was not available \(No AI Builder credits\)/)).toBeTruthy();
  });

  it('drafts a new requisition from what was typed, and creates it only on the click', async () => {
    const data = createFakeData();
    const create = vi.spyOn(data, 'createRequisition');
    const onCreated = vi.fn();
    render(
      <FluentProvider theme={webLightTheme}>
        <AssistantChat
          data={{ ...data, createRequisition: create as TaOsData['createRequisition'], askAssistant: async () => ok({ kind: 'answer', title: 'A draft is ready to check', lines: ['The job description is still missing.'], requisitions: [], new_requisition: true, requisition: { role: 'Cloud architect', grade: 'c2', location: 'Pune' } }) }}
          actorId="u1"
          onOpenRequisition={() => undefined}
          onNewRequisition={() => undefined}
          onRequisitionCreated={onCreated}
        />
      </FluentProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open the assistant' }));
    const panel = within(screen.getByRole('dialog', { name: 'Assistant' }));
    fireEvent.change(panel.getByRole('textbox', { name: 'Your question' }), { target: { value: 'Open a requisition for a cloud architect in Pune, grade C2' } });
    fireEvent.click(panel.getByRole('button', { name: 'Send' }));
    const draft = within(await panel.findByRole('group', { name: 'New requisition draft' }));
    expect((draft.getByRole('textbox', { name: /Role title/ }) as HTMLInputElement).value).toBe('Cloud architect');
    expect((draft.getByRole('textbox', { name: 'Grade' }) as HTMLInputElement).value).toBe('C2');
    expect((draft.getByRole('textbox', { name: /Location/ }) as HTMLInputElement).value).toBe('Pune');
    // Nothing is created by asking, and not without a job description.
    expect(create).not.toHaveBeenCalled();
    fireEvent.click(draft.getByRole('button', { name: 'Create requisition' }));
    expect(await draft.findByText('Paste the job description.')).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(draft.getByRole('textbox', { name: /Job description/ }), { target: { value: 'Design and run our cloud platform. Required: 5 years of AWS.' } });
    fireEvent.click(draft.getByRole('button', { name: 'Create requisition' }));
    expect(await panel.findByText('Cloud architect is created')).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ name: 'Cloud architect', level: 'C2', location: 'Pune', hiringManagerId: 'u1', recruiterId: 'u1' }, { kind: 'text', text: 'Design and run our cloud platform. Required: 5 years of AWS.' }, 'u1');
    expect(onCreated).toHaveBeenCalled();
    // The chain is followed in the chat.
    expect(await panel.findByRole('group', { name: 'Requisition progress' })).toBeTruthy();
  });

  it('puts a pasted job description into the draft', async () => {
    const jd = `Open a requisition from this job description.\n${'We are hiring a platform engineer in Toronto. '.repeat(12)}`;
    const { panel, send } = open(async () => ok({ kind: 'answer', title: 'A draft is ready', lines: [], requisitions: [], new_requisition: true, requisition: { role: 'Platform engineer', grade: '', location: 'Toronto' } }));
    send(jd);
    const draft = within(await panel.findByRole('group', { name: 'New requisition draft' }));
    expect((draft.getByRole('textbox', { name: /Job description/ }) as HTMLTextAreaElement).value).toBe(jd.trim());
  });

  it('starts market research only after its button is pressed, and never asks the prompt to', async () => {
    const data = createFakeData();
    const request = vi.spyOn(data, 'requestAction');
    const ask = vi.fn<Ask>(async () => ok({ kind: 'answer', title: 'x', lines: [], requisitions: [], new_requisition: false }));
    render(
      <FluentProvider theme={webLightTheme}>
        <AssistantChat data={{ ...data, requestAction: request as TaOsData['requestAction'], askAssistant: ask }} actorId="u1" onOpenRequisition={() => undefined} onNewRequisition={() => undefined} />
      </FluentProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open the assistant' }));
    const panel = within(screen.getByRole('dialog', { name: 'Assistant' }));
    fireEvent.change(panel.getByRole('textbox', { name: 'Your question' }), { target: { value: 'Fetch market data for REQ-0001' } });
    fireEvent.click(panel.getByRole('button', { name: 'Send' }));
    const go = await panel.findByRole('button', { name: 'Fetch market data' });
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(go);
    expect(await panel.findByText('Market research started for REQ-0001')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('r1', 'Fetch market data');
    expect(ask).not.toHaveBeenCalled();
  });

  it('sends the earlier turns with the question', async () => {
    const ask = vi.fn<Ask>(async () => ok({ kind: 'answer', title: 'Two are open', lines: [], requisitions: [], new_requisition: false }));
    const { panel, send } = open(ask);
    send('How many requisitions are open?');
    await panel.findByText('Two are open');
    send('And which is oldest?');
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    expect(JSON.parse(ask.mock.calls[1]![0].historyJson)).toEqual([
      { from: 'you', text: 'How many requisitions are open?' },
      { from: 'assistant', text: 'Two are open' },
    ]);
  });
});
