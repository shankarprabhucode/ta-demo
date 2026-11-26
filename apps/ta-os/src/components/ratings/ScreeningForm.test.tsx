// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import { SUGGESTED_SCREENING_QUESTIONS } from '../../domain/screeningForm';
import { LevelsPanel } from '../kit/LevelsPanel';
import { ScreeningQuestions } from '../../screens/ScreeningQuestions';
import { CandidateInterviews } from './CandidateInterviews';

afterEach(cleanup);

const wrap = (node: React.ReactNode) => render(<FluentProvider theme={webLightTheme}>{node}</FluentProvider>);

/** REQ-0001 with a recruiter screen round holding three standard questions, scheduled for C-0005 with u2. */
async function withScreen() {
  const data = createFakeData();
  await data.addLevel('r1', { name: 'Recruiter screen', lengthMinutes: 30, focus: null, roundType: 'Recruiter screen' });
  const level = (await data.listLevels('r1')).find((l) => l.roundType === 'Recruiter screen')!;
  await data.reorderLevels([level.id, 'lv1', 'lv2']);
  await data.addRoundQuestions('r1', level.id, SUGGESTED_SCREENING_QUESTIONS.slice(0, 3));
  await data.scheduleInterview({ requisitionId: 'r1', applicationId: 'c5', levelId: level.id, interviewerId: 'u2', scheduledAt: new Date().toISOString(), kitId: 'kit2', actorId: 'u2' });
  return { data, level };
}

async function showInterviews(data: ReturnType<typeof createFakeData>, onChanged = vi.fn()) {
  wrap(
    <CandidateInterviews
      data={data}
      requisitionId="r1"
      applicationId="c5"
      code="C-0005"
      queue="Interview"
      actorId="u2"
      levels={await data.listLevels('r1')}
      interviews={await data.listInterviews('r1')}
      kit={{ id: 'kit2', version: 2 }}
      users={{ u2: 'Recruiter 1 (synthetic)' }}
      onChanged={onChanged}
    />,
  );
  return onChanged;
}

describe('recruiter screening form', () => {
  it('refuses a wrong answer, then submits the screen with its answers', async () => {
    const { data } = await withScreen();
    const save = vi.spyOn(data, 'saveScreeningAnswers');
    const submit = vi.spyOn(data, 'submitFeedback');
    await showInterviews(data);

    fireEvent.click(await screen.findByRole('button', { name: 'Fill screening form' }));
    const dialog = await screen.findByRole('dialog', { name: /Screening form: C-0005/ });
    fireEvent.change(within(dialog).getByLabelText(/Notice period/), { target: { value: 'sixty' } });
    fireEvent.change(within(dialog).getByLabelText(/Current location/), { target: { value: 'Pune' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Yes' }));
    fireEvent.click(within(dialog).getAllByRole('radio')[4]!);
    fireEvent.change(within(dialog).getByLabelText(/Feedback/), { target: { value: 'Keen on the role, available soon.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit screen' }));
    expect(await within(dialog).findByText('Give a number, such as 60 or 12.5.')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Notice period/), { target: { value: '60' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit screen' }));
    await vi.waitFor(() => expect(submit).toHaveBeenCalled());
    expect(save.mock.calls[0]![1].map((a) => a.answer)).toEqual(['60', 'Pune', 'Yes']);
    const answers = await data.listScreeningAnswers('r1');
    expect(answers.map((a) => `${a.question}: ${a.answer}`)).toEqual(['Notice period, in days: 60', 'Current location (city): Pune', 'Willing to relocate to the role location?: Yes']);
  });

  it('keeps answers saved part-way, and the kernel rule refuses an incomplete submit', async () => {
    const { data } = await withScreen();
    const interview = (await data.listInterviews('r1')).find((v) => v.levelId !== 'lv1' && v.levelId !== 'lv2')!;
    const question = (await data.listRoundQuestions('r1'))[0]!;
    await data.saveScreeningAnswers(interview, [{ question, answer: '30' }], 'u2');
    await expect(data.submitFeedback(interview.id, { recommendation: 'Move ahead', feedback: 'ok' }, 'u2')).rejects.toThrow(/screening form is not complete/);
    expect((await data.listScreeningAnswers('r1')).map((a) => a.answer)).toEqual(['30']);
  });

  it('warns, but does not block, scheduling L1 before the screen is submitted', async () => {
    const { data } = await withScreen();
    await showInterviews(data);
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule L1 Technical' }));
    expect(await screen.findByText(/recruiter screen for this candidate is not submitted yet/)).toBeTruthy();
  });

  it('copies the standard questions onto a recruiter screen round', async () => {
    const data = createFakeData();
    await data.addLevel('r1', { name: 'Recruiter screen', lengthMinutes: 30, focus: null, roundType: 'Recruiter screen' });
    wrap(<LevelsPanel data={data} requisitionId="r1" levels={await data.listLevels('r1')} interviews={[]} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add standard screening questions' }));
    const list = await screen.findByRole('list', { name: 'Recruiter screen screening questions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(SUGGESTED_SCREENING_QUESTIONS.length);
    expect(within(screen.getByRole('list', { name: 'Interview levels' })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('offers a recruiter screen when a requisition has none', async () => {
    const data = createFakeData();
    const onChanged = vi.fn();
    wrap(<LevelsPanel data={data} requisitionId="r1" levels={await data.listLevels('r1')} interviews={[]} onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add a recruiter screen first' }));
    await vi.waitFor(() => expect(onChanged).toHaveBeenCalled());
    const levels = await data.listLevels('r1');
    expect(levels.map((l) => `${l.name} ${l.roundType}`)).toEqual(['Recruiter screen Recruiter screen', 'L1 Technical Interview', 'L2 Hiring manager Interview']);
  });

  it('keeps the TA team’s standard list on its own page', async () => {
    const data = createFakeData();
    wrap(<ScreeningQuestions data={data} reloadKey={0} />);
    const list = await screen.findByRole('list', { name: 'Standard screening questions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(SUGGESTED_SCREENING_QUESTIONS.length);
    fireEvent.click(screen.getByRole('button', { name: 'Add question' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add screening question' });
    fireEvent.change(within(dialog).getByLabelText(/Question/), { target: { value: 'Open to travel?' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add question' }));
    expect(await screen.findByText('Question added.')).toBeTruthy();
    await vi.waitFor(() =>
      expect(within(screen.getByRole('list', { name: 'Standard screening questions' })).getAllByRole('listitem')).toHaveLength(SUGGESTED_SCREENING_QUESTIONS.length + 1),
    );
  });
});
