// @vitest-environment jsdom
import { FluentProvider, webLightTheme } from '@fluentui/react-components';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeData } from '../../data/fake';
import { ResumeTab } from './ResumeTab';

afterEach(cleanup);

const show = (data = createFakeData()) => {
  render(
    <FluentProvider theme={webLightTheme}>
      <ResumeTab data={data} requisitionId="r1" applicationId="c1" actorId="u-rec" code="CAND-0001" reloadKey={0} />
    </FluentProvider>,
  );
  return data;
};

describe('ResumeTab', () => {
  it('shows the redacted text and no original when the resume has no file', async () => {
    show();
    expect(await screen.findByText(/Built the Azure landing zone/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show original' })).toBeNull();
  });

  it('logs the view before it opens the original', async () => {
    const data = createFakeData();
    vi.spyOn(data, 'loadResume').mockResolvedValue({ id: 'res1', fileName: 'resume.docx', redactedText: '[NAME]', parseStatus: 'Parsed', createdAt: null });
    const order: string[] = [];
    vi.spyOn(data, 'logResumeView').mockImplementation(async () => void order.push('log'));
    vi.spyOn(data, 'downloadResumeFile').mockImplementation(async () => (order.push('download'), new Uint8Array([1, 2, 3])));
    show(data);
    fireEvent.click(await screen.findByRole('button', { name: 'Show original' }));
    expect(await screen.findByRole('button', { name: 'Download' })).toBeTruthy();
    expect(order).toEqual(['log', 'download']);
    expect(data.logResumeView).toHaveBeenCalledWith('r1', 'c1', 'u-rec');
  });

  it('says when there is no resume yet', async () => {
    const data = createFakeData();
    vi.spyOn(data, 'loadResume').mockResolvedValue(null);
    show(data);
    expect(await screen.findByText(/CAND-0001 has no resume on this requisition yet/)).toBeTruthy();
  });
});
