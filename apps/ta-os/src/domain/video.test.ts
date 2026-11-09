import { describe, expect, it } from 'vitest';
import type { VideoInterview } from '../data/types';
import { canWithdraw, flagText, latestByApplication, offset, parseFlags } from './video';

const interview = (over: Partial<VideoInterview>): VideoInterview => ({
  id: 'v',
  applicationId: 'a1',
  status: 'Invited',
  kitVersion: 1,
  invitedAt: '2026-11-08T10:00:00Z',
  expiresAt: null,
  submittedAt: null,
  reviewedAt: null,
  reviewedById: null,
  reviewComment: null,
  answers: [],
  ...over,
});

describe('parseFlags', () => {
  it('reads the kernel flags and drops anything it cannot read', () => {
    const json = JSON.stringify([
      { kind: 'no-face', startMs: 30000, endMs: 36000 },
      { kind: 'gaze', startMs: 1, endMs: 2 },
      { kind: 'tab-hidden', startMs: 'x', endMs: 2 },
      { kind: 'second-display', startMs: 0, endMs: 0 },
    ]);
    expect(parseFlags(json)).toEqual([
      { kind: 'no-face', startMs: 30000, endMs: 36000 },
      { kind: 'second-display', startMs: 0, endMs: 0 },
    ]);
    expect(parseFlags(null)).toEqual([]);
    expect(parseFlags('{oops')).toEqual([]);
    expect(parseFlags('{"kind":"no-face"}')).toEqual([]);
  });
});

describe('offset and flagText', () => {
  it('shows minutes and seconds into the answer', () => {
    expect(offset(0)).toBe('0:00');
    expect(offset(65_400)).toBe('1:05');
    expect(offset(600_000)).toBe('10:00');
  });

  it('names the flag and its moment, a span or a point', () => {
    expect(flagText({ kind: 'no-face', startMs: 30_000, endMs: 36_000 })).toBe('No face 0:30–0:36');
    expect(flagText({ kind: 'tab-hidden', startMs: 62_000, endMs: 62_400 })).toBe('Tab switched 1:02');
    expect(flagText({ kind: 'second-display', startMs: 0, endMs: 0 })).toBe('Second display 0:00');
  });
});

describe('canWithdraw', () => {
  it('only takes back an invite that is not finished', () => {
    expect(canWithdraw(interview({ status: 'Invited' }))).toBe(true);
    expect(canWithdraw(interview({ status: 'In progress' }))).toBe(true);
    for (const status of ['Submitted', 'Reviewed', 'Expired', 'Withdrawn', null] as const) {
      expect(canWithdraw(interview({ status }))).toBe(false);
    }
  });
});

describe('latestByApplication', () => {
  it('keeps the newest interview of each application', () => {
    const latest = latestByApplication([
      interview({ id: 'old', invitedAt: '2026-11-01T00:00:00Z' }),
      interview({ id: 'new', invitedAt: '2026-11-05T00:00:00Z' }),
      interview({ id: 'other', applicationId: 'a2' }),
    ]);
    expect(latest.a1.id).toBe('new');
    expect(latest.a2.id).toBe('other');
  });
});
