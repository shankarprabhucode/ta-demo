import { describe, expect, it } from 'vitest';
import type { InboxMessage, InboxRules, InboxSource, InboxSourceInput } from '../data/types';
import { DEFAULT_RULES, canAssign, cleanRules, folderPaths, parseRules, rulesProblems, rulesSummary, splitMessages, sourceProblems, toAssign, type GraphFolder } from './inbox';

const message = (over: Partial<InboxMessage>): InboxMessage => ({
  id: 'm',
  subject: 'New application',
  sender: null,
  receivedAt: '2026-11-08T10:00:00Z',
  status: 'Unmatched',
  detail: null,
  sourceId: 's1',
  requisitionId: null,
  applicationId: null,
  attachmentName: 'resume.pdf',
  ...over,
});

const source = (over: Partial<InboxSource>): InboxSource => ({
  id: 's1',
  recruiterId: 'u2',
  mailbox: 'recruiter@demo.test',
  folderId: 'f1',
  folder: 'Inbox / LinkedIn',
  rules: DEFAULT_RULES,
  active: true,
  checkedUpTo: null,
  lastRun: null,
  ...over,
});

describe('folderPaths', () => {
  it('flattens nested folders into paths, Inbox first, children under their parent', () => {
    const tree: GraphFolder[] = [
      { id: 'a', displayName: 'Archive' },
      {
        id: 'i',
        displayName: 'Inbox',
        children: [{ id: 'l', displayName: 'LinkedIn applicants', children: [{ id: 'j', displayName: 'Java' }] }],
      },
    ];
    expect(folderPaths(tree)).toEqual([
      { id: 'i', path: 'Inbox' },
      { id: 'l', path: 'Inbox / LinkedIn applicants' },
      { id: 'j', path: 'Inbox / LinkedIn applicants / Java' },
      { id: 'a', path: 'Archive' },
    ]);
  });
});

describe('sourceProblems', () => {
  const input: InboxSourceInput = { mailbox: 'careers@demo.test', folderId: 'f9', folder: 'Inbox', rules: DEFAULT_RULES };

  it('accepts a mailbox address and a picked folder', () => {
    expect(sourceProblems(input, [source({})])).toEqual([]);
  });

  it('needs a mailbox address and a folder', () => {
    expect(sourceProblems({ ...input, mailbox: 'careers', folderId: '' }, [])).toEqual([
      'Enter the mailbox as an email address.',
      'Choose a folder.',
    ]);
  });

  it('refuses a folder that is already watched, in any letter case of the mailbox', () => {
    expect(sourceProblems({ ...input, mailbox: 'Recruiter@Demo.test', folderId: 'f1' }, [source({})])).toEqual([
      'Inbox / LinkedIn in Recruiter@Demo.test is already watched.',
    ]);
  });
});

describe('splitMessages', () => {
  it('splits what needs a person, what was brought in and what was dismissed, each newest first', () => {
    const { attention, broughtIn, dismissed } = splitMessages([
      message({ id: 'old', status: 'Unmatched', receivedAt: '2026-11-01T00:00:00Z' }),
      message({ id: 'imp', status: 'Imported' }),
      message({ id: 'new', status: 'Failed', receivedAt: '2026-11-08T11:00:00Z' }),
      message({ id: 'nr', status: 'No resume', receivedAt: '2026-11-05T00:00:00Z' }),
      message({ id: 'dis', status: 'Dismissed', receivedAt: '2026-11-07T00:00:00Z' }),
      message({ id: 'reading', status: 'Received', receivedAt: '2026-11-06T00:00:00Z' }),
    ]);
    expect(attention.map((m) => m.id)).toEqual(['new', 'nr', 'old']);
    expect(broughtIn.map((m) => m.id)).toEqual(['imp', 'reading']);
    expect(dismissed.map((m) => m.id)).toEqual(['dis']);
  });
});

describe('canAssign', () => {
  it('lets a person assign an unmatched, failed or dismissed email with a resume, not one without', () => {
    expect(canAssign(message({ status: 'Unmatched' }))).toBe(true);
    expect(canAssign(message({ status: 'Failed' }))).toBe(true);
    expect(canAssign(message({ status: 'Dismissed' }))).toBe(true);
    expect(canAssign(message({ status: 'No resume', attachmentName: null }))).toBe(false);
    expect(canAssign(message({ status: 'Imported' }))).toBe(false);
  });
});

const rules = (over: Partial<InboxRules>): InboxRules => ({ ...DEFAULT_RULES, ...over });

describe('parseRules', () => {
  it('reads saved rules, and treats nothing or anything unreadable as no rules', () => {
    const saved: InboxRules = {
      version: 1,
      rules: [{ field: 'subject', contains: 'Java', then: 'requisition', requisitionId: 'r1' }],
      otherwise: { then: 'ignore' },
    };
    expect(parseRules(JSON.stringify(saved))).toEqual(saved);
    expect(parseRules(null)).toEqual(DEFAULT_RULES);
    expect(parseRules('{not json')).toEqual(DEFAULT_RULES);
    expect(parseRules('{"rules":[],"otherwise":{"then":"shred"}}')).toEqual(DEFAULT_RULES);
  });

  it('drops a rule it cannot read and keeps the rest', () => {
    const json = '{"version":1,"rules":[{"field":"cc","contains":"x","then":"ignore"},{"field":"sender","contains":"x","then":"person"}],"otherwise":{"then":"title"}}';
    expect(parseRules(json).rules).toEqual([{ field: 'sender', contains: 'x', then: 'person' }]);
  });
});

describe('cleanRules', () => {
  it('trims the text and keeps a requisition only where it is the outcome', () => {
    expect(
      cleanRules(
        rules({
          rules: [{ field: 'subject', contains: '  Java ', then: 'title', requisitionId: 'r1' }],
          otherwise: { then: 'requisition', requisitionId: 'r2' },
        }),
      ),
    ).toEqual({ version: 1, rules: [{ field: 'subject', contains: 'Java', then: 'title' }], otherwise: { then: 'requisition', requisitionId: 'r2' } });
  });
});

describe('rulesProblems', () => {
  it('accepts no rules at all', () => {
    expect(rulesProblems(DEFAULT_RULES, [])).toEqual([]);
  });

  it('needs the text, an open requisition, and something that is not ignored', () => {
    expect(
      rulesProblems(
        rules({
          rules: [
            { field: 'subject', contains: ' ', then: 'ignore' },
            { field: 'sender', contains: 'a', then: 'requisition', requisitionId: null },
            { field: 'body', contains: 'b', then: 'requisition', requisitionId: 'closed' },
          ],
          otherwise: { then: 'requisition' },
        }),
        ['r1'],
      ),
    ).toEqual([
      'Rule 1: say what the subject contains.',
      'Rule 2: choose a requisition.',
      'Rule 3: that requisition is closed; choose another.',
      'Every other email: choose a requisition.',
    ]);
    expect(rulesProblems(rules({ rules: [{ field: 'sender', contains: 'x', then: 'ignore' }], otherwise: { then: 'ignore' } }), [])).toEqual([
      'Every email would be ignored: add a rule that brings some in.',
    ]);
  });
});

describe('rulesSummary', () => {
  const labels = { r1: 'REQ-1007 Java developer' };

  it('reads as one line, rules in order then the rest', () => {
    expect(
      rulesSummary(
        rules({
          rules: [
            { field: 'subject', contains: 'Java', then: 'requisition', requisitionId: 'r1' },
            { field: 'sender', contains: 'microsoft.com', then: 'ignore' },
          ],
          otherwise: { then: 'person' },
        }),
        labels,
      ),
    ).toBe('Subject contains "Java" → REQ-1007 Java developer; Sender contains "microsoft.com" → ignore; otherwise Needs you');
  });

  it('says what happens to every email when there are no rules', () => {
    expect(rulesSummary(DEFAULT_RULES, labels)).toBe('Every email → find the job title in the subject');
    expect(rulesSummary(rules({ otherwise: { then: 'requisition', requisitionId: 'r1' } }), labels)).toBe('Every email → REQ-1007 Java developer');
  });
});

describe('applications to assign', () => {
  it('counts a resume with no single requisition, or a failed import, and never an email without a resume', () => {
    const m = (id: string, status: InboxMessage['status'], attachmentName: string | null) => ({ id, status, attachmentName, receivedAt: null }) as InboxMessage;
    const waiting = toAssign([m('a', 'Unmatched', 'cv.pdf'), m('b', 'No resume', null), m('c', 'Failed', 'cv.pdf'), m('d', 'Unmatched', null), m('e', 'Imported', 'cv.pdf'), m('f', 'Dismissed', 'cv.pdf')]);
    expect(waiting.map((x) => x.id)).toEqual(['a', 'c']);
  });
});
