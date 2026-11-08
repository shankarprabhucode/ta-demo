import type { HomeData, TeamMember, TeamRole } from '../data/types';

// A requisition has one primary hiring manager and one primary recruiter, who get its cards and reminders, and a hiring
// team of further people (ADR 0006). In the app, work for a role is anyone's in that role. Labels, not permissions.

export interface TeamLine {
  /** The team member row, or null for the primary person (on the requisition itself). */
  memberId: string | null;
  userId: string;
  name: string;
  role: TeamRole;
  primary: boolean;
}

const PRIMARY: Partial<Record<TeamRole, 'hiringManagerId' | 'recruiterId'>> = { 'Hiring manager': 'hiringManagerId', Recruiter: 'recruiterId' };

/** Team members in a role, besides the primary person. */
export function teamIds(home: HomeData, role: TeamRole): string[] {
  return (home.team ?? []).filter((m) => m.role === role).map((m) => m.userId);
}

/** Whether the viewer is the primary person or on the team in that role. */
export function hasRole(home: HomeData, viewerId: string | null, role: TeamRole): boolean {
  if (!viewerId) return false;
  const key = PRIMARY[role];
  const r = home.requisition;
  if (key && (r[key] ?? r.ownerId) === viewerId) return true;
  return teamIds(home, role).includes(viewerId);
}

/** Whether the viewer is on the requisition at all: primary or on the team. */
export function onTeam(home: HomeData, viewerId: string | null): boolean {
  return !!viewerId && (home.requisition.hiringManagerId === viewerId || home.requisition.recruiterId === viewerId || (home.team ?? []).some((m) => m.userId === viewerId));
}

/** Everyone on the requisition by role, primary first, for the header and the team dialog. */
export function teamLines(home: HomeData): TeamLine[] {
  const name = (id: string) => home.users[id] ?? 'Unknown user';
  const r = home.requisition;
  const out: TeamLine[] = [];
  const order: TeamRole[] = ['Hiring manager', 'Recruiter', 'Coordinator'];
  for (const role of order) {
    const key = PRIMARY[role];
    const primary = key ? r[key] : null;
    if (primary) out.push({ memberId: null, userId: primary, name: name(primary), role, primary: true });
    // Someone made primary in Edit details who was already on the team in that role shows once, as the primary.
    for (const m of (home.team ?? []).filter((x) => x.role === role && x.userId !== primary).sort((a, b) => name(a.userId).localeCompare(name(b.userId))))
      out.push({ memberId: m.id, userId: m.userId, name: name(m.userId), role, primary: false });
  }
  return out;
}

/** "A (primary), B" for one role, or null when nobody holds it. */
export function roleNames(lines: TeamLine[], role: TeamRole): string | null {
  const names = lines.filter((l) => l.role === role).map((l) => (l.primary ? `${l.name} (primary)` : l.name));
  if (names.length === 1) return names[0]!.replace(/ \(primary\)$/, '');
  return names.length ? names.join(', ') : null;
}

/** Why the person cannot be added in that role, or null. */
export function addBlocker(home: HomeData, userId: string | null, role: TeamRole): string | null {
  if (!userId) return 'Choose a person.';
  const name = home.users[userId] ?? 'They';
  const key = PRIMARY[role];
  if (key && home.requisition[key] === userId) return `${name} is already the primary ${role.toLowerCase()}.`;
  if (teamIds(home, role).includes(userId)) return `${name} is already on the team as ${role.toLowerCase()}.`;
  return null;
}

/** Only a hiring manager or recruiter on the team can become the primary one; a coordinator has no primary. */
export function canBePrimary(member: TeamMember): boolean {
  return member.role in PRIMARY;
}
