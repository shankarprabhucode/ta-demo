import { describe, expect, it } from 'vitest';
import type { HomeData } from '../data/types';
import { addBlocker, hasRole, onTeam, roleNames, teamIds, teamLines } from './team';
import { decisions, rolesOn, splitWork } from './work';

const now = new Date('2026-11-08T12:00:00Z');

const home = (over: Partial<HomeData> = {}): HomeData => ({
  requisition: {
    id: 'r1', code: 'REQ-1000', name: 'Senior data engineer', status: 'Criteria review', level: 'Senior', location: 'Toronto',
    hiringManagerId: 'hm', recruiterId: 'rec', ownerId: 'hm', openedAt: '2026-11-01T09:00:00Z', requestedAction: null, lastRun: null, rowVersion: '1',
  },
  jd: null,
  criteria: { id: 'cv1', table: 'ta_criteriaversion', version: 1, status: 'Proposed', decidedAt: null, decidedById: null, createdAt: '2026-11-07T09:00:00Z' },
  brief: null,
  kit: null,
  applications: [{ id: 'a1', candidateId: 'p1', code: 'C-1001', queue: 'Mixed', since: '2026-11-07T09:00:00Z' }],
  log: [],
  scorecards: { submitted: 0, pending: 0 },
  cards: [],
  users: { hm: 'Hiring Manager 1', rec: 'Recruiter 1', hm2: 'Hiring Manager 2', rec2: 'Recruiter 2', co: 'Coordinator 1' },
  team: [
    { id: 't1', userId: 'rec2', role: 'Recruiter' },
    { id: 't2', userId: 'hm2', role: 'Hiring manager' },
    { id: 't3', userId: 'co', role: 'Coordinator' },
  ],
  ...over,
});

describe('hiring team', () => {
  it('lists everyone by role, primary first', () => {
    const lines = teamLines(home());
    expect(lines.map((l) => [l.name, l.role, l.primary])).toEqual([
      ['Hiring Manager 1', 'Hiring manager', true],
      ['Hiring Manager 2', 'Hiring manager', false],
      ['Recruiter 1', 'Recruiter', true],
      ['Recruiter 2', 'Recruiter', false],
      ['Coordinator 1', 'Coordinator', false],
    ]);
    expect(roleNames(lines, 'Recruiter')).toBe('Recruiter 1 (primary), Recruiter 2');
    expect(roleNames(teamLines(home({ team: [] })), 'Recruiter')).toBe('Recruiter 1');
    expect(teamIds(home(), 'Hiring manager')).toEqual(['hm2']);
  });

  it('gives a role to the primary person and the team in it, and nobody else', () => {
    expect(hasRole(home(), 'rec2', 'Recruiter')).toBe(true);
    expect(hasRole(home(), 'rec2', 'Hiring manager')).toBe(false);
    expect(hasRole(home(), 'co', 'Recruiter')).toBe(false);
    expect(onTeam(home(), 'co')).toBe(true);
    expect(onTeam(home(), 'someone')).toBe(false);
    expect(rolesOn(home(), 'hm2')).toMatchObject({ hiringManager: true, recruiter: false });
  });

  it('refuses a person twice in a role, or the primary again', () => {
    expect(addBlocker(home(), null, 'Recruiter')).toBe('Choose a person.');
    expect(addBlocker(home(), 'rec', 'Recruiter')).toBe('Recruiter 1 is already the primary recruiter.');
    expect(addBlocker(home(), 'rec2', 'Recruiter')).toBe('Recruiter 2 is already on the team as recruiter.');
    expect(addBlocker(home(), 'rec2', 'Coordinator')).toBeNull();
    expect(addBlocker(home(), 'hm', 'Recruiter')).toBeNull();
  });

  it('puts a decision in the team member\'s "act now", while the card still names the primary', () => {
    const all = decisions(home(), now);
    const lock = all.find((d) => d.type === 'LockCriteria')!;
    expect(lock).toMatchObject({ assigneeId: 'hm', assignee: 'Hiring Manager 1', teamIds: ['hm2'] });
    expect(splitWork(all, 'hm2').actNow.map((d) => d.type)).toEqual(['LockCriteria']);
    expect(splitWork(all, 'rec2').actNow.map((d) => d.type)).toEqual(['MoveScreened']);
    expect(splitWork(all, 'co').actNow).toEqual([]);
  });
});
