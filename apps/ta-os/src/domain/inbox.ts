import {
  RULE_ACTIONS,
  RULE_FIELDS,
  type InboxMessage,
  type InboxRule,
  type InboxRules,
  type InboxSource,
  type InboxSourceInput,
  type InboxStatus,
  type MailFolder,
  type RuleOutcome,
} from '../data/types';

/** A mail folder as Microsoft Graph returns it, with its child folders loaded into `children`. */
export interface GraphFolder {
  id: string;
  displayName: string;
  childFolderCount?: number;
  children?: GraphFolder[];
}

/** Every folder as "Inbox / LinkedIn applicants", each under its parent, the Inbox first. */
export function folderPaths(folders: GraphFolder[], parent?: string): MailFolder[] {
  const ordered = parent ? folders : [...folders].sort((a, b) => Number(b.displayName === 'Inbox') - Number(a.displayName === 'Inbox'));
  return ordered.flatMap((f) => {
    const path = parent ? `${parent} / ${f.displayName}` : f.displayName;
    return [{ id: f.id, path }, ...folderPaths(f.children ?? [], path)];
  });
}

/** What stops a new source: no address, no folder, or a folder already watched. */
export function sourceProblems(input: InboxSourceInput, existing: InboxSource[]): string[] {
  const problems: string[] = [];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.mailbox.trim())) problems.push('Enter the mailbox as an email address.');
  if (!input.folderId) problems.push('Choose a folder.');
  const mailbox = input.mailbox.trim().toLowerCase();
  const same = input.folderId ? existing.find((s) => s.mailbox.toLowerCase() === mailbox && s.folderId === input.folderId) : undefined;
  if (same) problems.push(`${same.folder} in ${input.mailbox.trim()} is already watched.`);
  return problems;
}

/** Statuses a person has to act on: assign a requisition, add the resume by hand, try again or dismiss. */
export const NEEDS_PERSON: readonly InboxStatus[] = ['Unmatched', 'No resume', 'Failed'];

const newestFirst = (a: InboxMessage, b: InboxMessage) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '');

export interface MessageGroups {
  attention: InboxMessage[];
  broughtIn: InboxMessage[];
  dismissed: InboxMessage[];
}

/** Needs you, Brought in (matched, imported, already applied, still being read) and Dismissed, each newest first. */
export function splitMessages(messages: InboxMessage[]): MessageGroups {
  const groups: MessageGroups = { attention: [], broughtIn: [], dismissed: [] };
  for (const m of [...messages].sort(newestFirst)) {
    if (m.status === 'Dismissed') groups.dismissed.push(m);
    else if (m.status !== null && NEEDS_PERSON.includes(m.status)) groups.attention.push(m);
    else groups.broughtIn.push(m);
  }
  return groups;
}

/**
 * Applications to assign: a resume arrived but matched no single open requisition (or its import failed), so a person
 * has to choose. An email with no resume is probably not an application and is not counted as a task.
 */
export function toAssign(messages: InboxMessage[]): InboxMessage[] {
  return messages.filter((m) => (m.status === 'Unmatched' || m.status === 'Failed') && !!m.attachmentName);
}

/** Assigning starts TA - Inbox import, which needs the attached resume. A dismissed email can still be assigned. */
export function canAssign(m: InboxMessage): boolean {
  return (m.status === 'Unmatched' || m.status === 'Failed' || m.status === 'Dismissed') && !!m.attachmentName;
}

// Folder rules (schemas/inbox-rules.v1.json). TA - Inbox intake applies them; these keep what is saved valid.

export const MAX_RULES = 20;
export const MAX_TEXT = 200;

/** A new folder, and any folder without rules: find the requisition by the job title in the subject. */
export const DEFAULT_RULES: InboxRules = { version: 1, rules: [], otherwise: { then: 'title' } };

const FIELD_LABEL: Record<InboxRule['field'], string> = { subject: 'Subject', sender: 'Sender', body: 'Body' };
export const fieldLabel = (f: InboxRule['field']) => FIELD_LABEL[f];

const isOutcome = (o: unknown): o is RuleOutcome =>
  typeof o === 'object' && o !== null && (RULE_ACTIONS as readonly string[]).includes((o as RuleOutcome).then);

/** The rules saved on a source; anything unreadable counts as no rules. */
export function parseRules(json: string | null | undefined): InboxRules {
  if (!json) return DEFAULT_RULES;
  try {
    const raw = JSON.parse(json) as Partial<InboxRules>;
    if (!isOutcome(raw.otherwise) || !Array.isArray(raw.rules)) return DEFAULT_RULES;
    const rules = raw.rules.filter(
      (r): r is InboxRule => isOutcome(r) && (RULE_FIELDS as readonly string[]).includes(r.field) && typeof r.contains === 'string',
    );
    return { version: 1, rules, otherwise: raw.otherwise };
  } catch {
    return DEFAULT_RULES;
  }
}

/** Only what the flow reads: a requisition id only for a requisition outcome, the text trimmed. */
export function cleanRules(rules: InboxRules): InboxRules {
  const outcome = (o: RuleOutcome): RuleOutcome => (o.then === 'requisition' ? { then: o.then, requisitionId: o.requisitionId ?? null } : { then: o.then });
  return {
    version: 1,
    rules: rules.rules.map((r) => ({ field: r.field, contains: r.contains.trim(), ...outcome(r) })),
    otherwise: outcome(rules.otherwise),
  };
}

export function rulesProblems(rules: InboxRules, openRequisitionIds: string[]): string[] {
  const problems: string[] = [];
  const requisition = (o: RuleOutcome, where: string) => {
    if (o.then !== 'requisition') return;
    if (!o.requisitionId) problems.push(`${where}: choose a requisition.`);
    else if (!openRequisitionIds.includes(o.requisitionId)) problems.push(`${where}: that requisition is closed; choose another.`);
  };
  if (rules.rules.length > MAX_RULES) problems.push(`At most ${MAX_RULES} rules.`);
  rules.rules.forEach((r, i) => {
    if (!r.contains.trim()) problems.push(`Rule ${i + 1}: say what the ${r.field} contains.`);
    else if (r.contains.trim().length > MAX_TEXT) problems.push(`Rule ${i + 1}: keep the text to ${MAX_TEXT} characters.`);
    requisition(r, `Rule ${i + 1}`);
  });
  requisition(rules.otherwise, 'Every other email');
  if (rules.otherwise.then === 'ignore' && rules.rules.every((r) => r.then === 'ignore')) problems.push('Every email would be ignored: add a rule that brings some in.');
  return problems;
}

export function outcomeLabel(o: RuleOutcome, requisitions: Record<string, string>): string {
  switch (o.then) {
    case 'requisition':
      return o.requisitionId ? (requisitions[o.requisitionId] ?? 'a requisition that is closed') : 'a requisition';
    case 'title':
      return 'find the job title in the subject';
    case 'person':
      return 'Needs you';
    case 'ignore':
      return 'ignore';
  }
}

/** One line for the Watched folders table, e.g. 'Subject contains "Java" → REQ-1007 Java developer; otherwise ignore'. */
export function rulesSummary(rules: InboxRules, requisitions: Record<string, string>): string {
  const lines = rules.rules.map((r) => `${fieldLabel(r.field)} contains "${r.contains}" → ${outcomeLabel(r, requisitions)}`);
  const otherwise = outcomeLabel(rules.otherwise, requisitions);
  if (!lines.length) return otherwise === 'ignore' ? 'Ignore every email' : `Every email → ${otherwise}`;
  return `${lines.join('; ')}; otherwise ${otherwise}`;
}
