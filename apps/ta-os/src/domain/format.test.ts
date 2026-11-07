import { describe, expect, it } from 'vitest';
import { codeList, daysSince, formatWhen, plural, readableTimes } from './format';

describe('text rules', () => {
  it('writes dates as "Nov 6, 4:17 PM", never ISO', () => {
    const local = new Date(2026, 10, 6, 16, 17).toISOString();
    expect(formatWhen(local)).toBe('Nov 6, 4:17 PM');
    expect(readableTimes(`Run at ${local}`)).toBe('Run at Nov 6, 4:17 PM');
    expect(formatWhen(null)).toBe('');
  });

  it('counts whole days and pluralises', () => {
    const now = new Date('2026-11-07T12:00:00Z');
    expect(daysSince('2026-11-05T13:00:00Z', now)).toBe(1);
    expect(daysSince(null, now)).toBeNull();
    expect(plural(1, 'day')).toBe('1 day');
    expect(plural(3, 'day')).toBe('3 days');
  });

  it('shortens a run of candidate codes', () => {
    expect(codeList(['C-1006', 'C-1004', 'C-1005', 'C-1007', 'C-1008'])).toBe('C-1004 to C-1008');
    expect(codeList(['C-1001', 'C-1003', 'C-1009'])).toBe('C-1001, C-1003, C-1009');
  });
});
