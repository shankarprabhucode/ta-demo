import {
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  Input,
  MessageBar,
  MessageBarBody,
  Select,
  Spinner,
  Tab,
  TabList,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, ArrowUp16Regular, Delete16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePage } from '../components/page/styles';
import { Chip, type ChipKind } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import {
  RULE_FIELDS,
  type InboxMessage,
  type InboxRule,
  type InboxRules,
  type InboxSource,
  type InboxSourceInput,
  type InboxStatus,
  type MailFolder,
  type Requisition,
  type RuleField,
  type RuleOutcome,
  type TaOsData,
} from '../data/types';
import { Button as AppButton } from '../components/ui/Button';
import { Card, CardRow } from '../components/ui/Card';
import { PageHead } from '../components/ui/PageHead';
import { formatDay, plural, readableTimes } from '../domain/format';
import { DEFAULT_RULES, MAX_RULES, canAssign, fieldLabel, rulesProblems, rulesSummary, sourceProblems, splitMessages, toAssign } from '../domain/inbox';

const useStyles = makeStyles({
  subject: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' },
  strong: { fontWeight: tokens.fontWeightSemibold },
  meta: { fontSize: '13px', color: C.muted, marginTop: '2px' },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  spacer: { flex: 1 },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '10px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '10px 12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  nowrap: { whiteSpace: 'nowrap' },
  actions: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' },
  assign: { minWidth: '200px', maxWidth: '260px' },
  muted: { color: C.muted },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  surface: { maxWidth: '780px' },
  rule: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap' },
  ruleText: { flex: 1, minWidth: '140px' },
  ruleField: { width: '110px' },
  ruleThen: { minWidth: '220px', maxWidth: '300px' },
  rules: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  row: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-end' },
  grow: { flex: 1, minWidth: 0 },
});

const STATUS_CHIP: Record<InboxStatus, ChipKind> = {
  Received: 'neutral',
  Matched: 'aiDraft',
  Unmatched: 'partly',
  'No resume': 'partly',
  Imported: 'met',
  'Already applied': 'neutral',
  Dismissed: 'neutral',
  Failed: 'notMet',
};

type View = 'attention' | 'broughtIn' | 'dismissed' | 'folders';

/**
 * The Inbox (design E): applications that arrived by email in the watched folders. Only the ones that need a person
 * wait under Needs you, split in two: a resume that matched no single open requisition (assign it), and mail with no
 * resume, which is probably not an application (dismiss it, one by one or all at once).
 */
export function Inbox({
  data,
  actorId,
  reloadKey,
  requisitions,
  onOpenApplication,
  onAddCandidate,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  requisitions: Requisition[];
  onOpenApplication: (requisitionId: string, applicationId: string) => void;
  /** Opens the Add candidate page: a resume added by hand. */
  onAddCandidate: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [view, setView] = useState<View>('attention');
  const [messages, setMessages] = useState<InboxMessage[] | null>(null);
  const [sources, setSources] = useState<InboxSource[] | null>(null);
  const [loads, setLoads] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.listInboxMessages(), data.listInboxSources()])
      .then(([m, s]) => {
        if (cancelled) return;
        setMessages(m);
        setSources(s);
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, loads]);

  const act = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(done);
      setLoads((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // Refresh reads Outlook now, not only what the 5-minute flow has already brought in. Whatever the check says, the
  // list is read again: an email it kept, or one the schedule kept meanwhile, should show.
  const refresh = async () => {
    setError(null);
    setNotice(null);
    if (!(sources ?? []).some((s) => s.active)) {
      setLoads((n) => n + 1);
      return;
    }
    setChecking(true);
    try {
      const { added } = await data.checkInbox();
      setNotice(
        added === 0
          ? 'Checked Outlook: no new emails in the watched folders.'
          : `Checked Outlook: ${plural(added, 'new email')}. One with a resume that matches a single open requisition becomes a candidate within a minute.`,
      );
    } catch (e) {
      setError(`Outlook could not be checked just now (${e instanceof Error ? e.message : String(e)}). This list shows what has been brought in so far; the folders are also read every 5 minutes.`);
    } finally {
      setChecking(false);
      setLoads((n) => n + 1);
    }
  };

  const open = requisitions.filter((r) => r.status !== 'Closed');
  const reqLabel = useMemo(() => Object.fromEntries(requisitions.map((r) => [r.id, `${r.code} ${r.name}`])), [requisitions]);
  const sourceLabel = (id: string | null) => {
    const s = sources?.find((x) => x.id === id);
    return s ? `${s.folder} · ${s.mailbox}` : '';
  };
  const split = messages ? splitMessages(messages) : null;
  const assignable = split ? toAssign(split.attention) : [];
  const noResume = split ? split.attention.filter((m) => !assignable.includes(m)) : [];
  const watching = (sources ?? []).filter((s) => s.active);
  const assign = (id: string, reqId: string) =>
    void act(() => data.assignInboxMessage(id, reqId), `Assigned to ${reqLabel[reqId] ?? 'the requisition'}. The candidate appears there within a minute.`);
  const dismiss = (m: InboxMessage) => void act(() => data.dismissInboxMessage(m.id), 'Dismissed. Nothing was added; it is kept under Dismissed.');
  const dismissAll = () =>
    void act(async () => {
      for (const m of noResume) await data.dismissInboxMessage(m.id);
    }, `${plural(noResume.length, 'email')} dismissed. Nothing was added; they are kept under Dismissed.`);
  const same = (m: InboxMessage, i: number) => assignable.slice(0, i).some((x) => x.sender === m.sender && x.attachmentName === m.attachmentName && x.subject === m.subject);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <PageHead
          title="Inbox"
          sub="An email with a resume that matches one open requisition becomes a candidate within about 5 minutes, or straight away when you press Refresh. Only the ones that need a person wait here."
        >
          <AppButton disabled={checking} onClick={() => void refresh()}>
            {checking ? 'Checking Outlook…' : 'Refresh'}
          </AppButton>
          <AppButton onClick={onAddCandidate}>Add candidate by hand</AppButton>
        </PageHead>
        <TabList selectedValue={view} onTabSelect={(_, d) => setView(d.value as View)} aria-label="Inbox pages">
          <Tab value="attention">Needs you{split ? ` · ${split.attention.length}` : ''}</Tab>
          <Tab value="broughtIn">Brought in{split ? ` · ${split.broughtIn.length}` : ''}</Tab>
          <Tab value="dismissed">Dismissed{split ? ` · ${split.dismissed.length}` : ''}</Tab>
          <Tab value="folders">Watched folders{sources ? ` · ${sources.length}` : ''}</Tab>
        </TabList>
        {notice && (
          <MessageBar intent="success">
            <MessageBarBody>{notice}</MessageBarBody>
          </MessageBar>
        )}
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!messages && !error && <Spinner label="Loading the inbox" />}

        {split && view === 'attention' && (
          <>
            <Card title={`Applications to assign · ${assignable.length}`} aside="A resume arrived, but the subject matches no single open requisition.">
              {assignable.length === 0 && (
                <CardRow>
                  <span className={styles.muted}>Nothing to assign.</span>
                </CardRow>
              )}
              {assignable.map((m, i) => (
                <CardRow
                  key={m.id}
                  actions={
                    <div className={styles.actions} role="group" aria-label={`Assign ${m.subject || 'the email'}`}>
                      <AttentionActions message={m} requisitions={open} busy={busy} onAssign={(reqId) => assign(m.id, reqId)} onDismiss={() => dismiss(m)} />
                    </div>
                  }
                >
                  <div className={styles.subject}>
                    <span className={styles.strong}>{m.subject || '(no subject)'}</span>
                    <Chip kind="neutral" size="small">
                      {m.attachmentName}
                    </Chip>
                    {m.status === 'Failed' && (
                      <Chip kind="notMet" size="small">
                        Import failed
                      </Chip>
                    )}
                    {same(m, i) && (
                      <Chip kind="partly" size="small">
                        Same sender and file as above
                      </Chip>
                    )}
                  </div>
                  <div className={styles.meta}>{[m.sender, m.receivedAt ? `received ${formatDay(m.receivedAt)}` : null, m.status === 'Failed' ? m.detail : null].filter(Boolean).join(' · ')}</div>
                </CardRow>
              ))}
            </Card>
            <Card title={`No resume attached · ${noResume.length}`} aside="Probably not applications. They do not count as tasks.">
              {noResume.length === 0 ? (
                <CardRow>
                  <span className={styles.muted}>Nothing here.</span>
                </CardRow>
              ) : (
                <CardRow
                  actions={
                    <AppButton compact disabled={busy} onClick={dismissAll}>
                      Dismiss all {noResume.length}
                    </AppButton>
                  }
                >
                  <span className={styles.muted}>Service notices, digests and replies with no file. To bring one in as a candidate, add the resume by hand.</span>
                </CardRow>
              )}
              {noResume.map((m) => (
                <CardRow
                  key={m.id}
                  actions={
                    <div className={styles.actions} role="group" aria-label={m.subject || 'Email'}>
                      <button type="button" className={page.link} onClick={onAddCandidate}>
                        Add resume
                      </button>
                      <button type="button" className={page.link} disabled={busy} onClick={() => dismiss(m)} aria-label={`Dismiss ${m.subject || 'the email'}`}>
                        Dismiss
                      </button>
                    </div>
                  }
                >
                  <div>{m.subject || '(no subject)'}</div>
                  <div className={styles.meta}>{[m.sender, m.receivedAt ? formatDay(m.receivedAt) : null].filter(Boolean).join(' · ')}</div>
                </CardRow>
              ))}
            </Card>
            {sources && (
              <div className={styles.meta}>
                {watching.length === 0 ? 'No folder is being watched. ' : `Watching ${plural(watching.length, 'folder')}: ${watching.map((s) => `${s.folder} · ${s.mailbox}`).join('; ')}. `}
                <button type="button" className={page.link} onClick={() => setView('folders')}>
                  Watched folders
                </button>
              </div>
            )}
          </>
        )}

        {split && view === 'broughtIn' && (
          <section className={page.card}>
            <div className={page.section}>
              <Body1 className={styles.muted}>Emails that became a candidate on a requisition, or are being read now.</Body1>
              {split.broughtIn.length === 0 ? (
                <Body1 className={styles.muted}>Nothing brought in yet. Add a watched folder to start.</Body1>
              ) : (
                <MessageTable
                  rows={split.broughtIn}
                  sourceLabel={sourceLabel}
                  reqLabel={reqLabel}
                  actions={(m) =>
                    m.requisitionId && m.applicationId ? (
                      <button type="button" className={page.link} onClick={() => onOpenApplication(m.requisitionId!, m.applicationId!)}>
                        Open candidate
                      </button>
                    ) : null
                  }
                />
              )}
            </div>
          </section>
        )}

        {split && view === 'dismissed' && (
          <section className={page.card}>
            <div className={page.section}>
              <Body1 className={styles.muted}>Emails someone dismissed. Nothing was added for them; one with a resume can still be assigned.</Body1>
              {split.dismissed.length === 0 ? (
                <Body1 className={styles.muted}>Nothing dismissed.</Body1>
              ) : (
                <MessageTable
                  rows={split.dismissed}
                  sourceLabel={sourceLabel}
                  reqLabel={reqLabel}
                  actions={(m) => <AttentionActions message={m} requisitions={open} busy={busy} onAssign={(reqId) => assign(m.id, reqId)} />}
                />
              )}
            </div>
          </section>
        )}

        {view === 'folders' && <WatchedFolders data={data} actorId={actorId} reloadKey={reloadKey + loads} requisitions={requisitions} onChanged={() => setLoads((n) => n + 1)} />}
      </div>
    </div>
  );
}

/**
 * The mail folders TA - Inbox intake reads (ADR 0007): add one, edit its rules, pause it or stop watching it. Shown on
 * the Inbox and under Settings, Connections.
 */
export function WatchedFolders({
  data,
  actorId,
  reloadKey,
  requisitions,
  onChanged,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  requisitions: Requisition[];
  onChanged?: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [sources, setSources] = useState<InboxSource[] | null>(null);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [loads, setLoads] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<InboxSource | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.listInboxSources(), data.listPeople()])
      .then(([s, p]) => {
        if (cancelled) return;
        setSources(s);
        setPeople(Object.fromEntries(p.map((x) => [x.id, x.name])));
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, loads]);

  const act = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(done);
      setLoads((n) => n + 1);
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const open = requisitions.filter((r) => r.status !== 'Closed');
  const reqLabel = useMemo(() => Object.fromEntries(requisitions.map((r) => [r.id, `${r.code} ${r.name}`])), [requisitions]);

  return (
    <>
      {notice && (
        <MessageBar intent="success">
          <MessageBarBody>{notice}</MessageBarBody>
        </MessageBar>
      )}
      {error && (
        <MessageBar intent="error">
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {!sources && !error && <Spinner size="tiny" label="Loading the watched folders" />}
      {sources && (
          <section className={page.card} aria-label="Watched mail folders">
            <div className={page.section}>
              <div className={styles.bar}>
                <h2 className={page.h2}>Watched mail folders</h2>
                <Chip kind={sources.some((s) => s.active) ? 'met' : 'neutral'} size="small">
                  {plural(sources.length, 'folder')}
                </Chip>
                <span className={styles.spacer} />
                <AppButton onClick={() => setAdding(true)}>Add a folder</AppButton>
              </div>
              <Body1 className={styles.muted}>
                Any folder in your mailbox or a shared one: a folder your LinkedIn job posts deliver to, a careers mailbox, a referrals folder. Pause a folder
                to stop reading it without losing its settings.
              </Body1>
              {sources.length === 0 ? (
                <Body1 className={styles.muted}>No folders watched yet.</Body1>
              ) : (
                <div className={styles.scroll}>
                  <table className={styles.table} aria-label="Watched folders">
                    <thead>
                      <tr>
                        <th className={styles.th}>Folder</th>
                        <th className={styles.th}>Mailbox</th>
                        <th className={styles.th}>Rules</th>
                        <th className={styles.th}>Added by</th>
                        <th className={styles.th}>Last read</th>
                        <th className={styles.th}>
                          <span className={page.muted}>Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sources.map((s) => (
                        <tr key={s.id} aria-label={`${s.folder} in ${s.mailbox}`}>
                          <td className={styles.td}>
                            {s.folder} {s.active ? <Chip kind="met" size="small">Watching</Chip> : <Chip kind="neutral" size="small">Not watching</Chip>}
                          </td>
                          <td className={styles.td}>{s.mailbox}</td>
                          <td className={styles.td}>{rulesSummary(s.rules, reqLabel)}</td>
                          <td className={styles.td}>{s.recruiterId ? (people[s.recruiterId] ?? '') : ''}</td>
                          <td className={styles.td}>
                            <Caption1 className={styles.muted}>{s.lastRun ? readableTimes(s.lastRun) : 'Not read yet'}</Caption1>
                          </td>
                          <td className={styles.td}>
                            <div className={styles.actions}>
                              <Button size="small" appearance="subtle" disabled={busy} onClick={() => setEditing(s)}>
                                Edit rules
                              </Button>
                              <Button
                                size="small"
                                appearance="subtle"
                                disabled={busy}
                                onClick={() => void act(() => data.setInboxSourceActive(s.id, !s.active), s.active ? `${s.folder} is no longer read. Its settings are kept.` : `${s.folder} is read again.`)}
                              >
                                {s.active ? 'Stop watching' : 'Watch again'}
                              </Button>
                              <Button
                                size="small"
                                appearance="subtle"
                                disabled={busy}
                                onClick={() => void act(() => data.removeInboxSource(s.id), `${s.folder} is no longer watched. Emails already brought in stay.`)}
                              >
                                Remove folder
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      {adding && sources && (
        <AddSourceDialog
          data={data}
          sources={sources}
          requisitions={open}
          reqLabel={reqLabel}
          onCancel={() => setAdding(false)}
          onAdd={(input) =>
            act(async () => {
              await data.addInboxSource(input, actorId);
              setAdding(false);
            }, `Watching ${input.folder} in ${input.mailbox}. It is read within 5 minutes, starting with the last 7 days of mail.`)
          }
        />
      )}
      {editing && (
        <RulesDialog
          source={editing}
          requisitions={open}
          reqLabel={reqLabel}
          onCancel={() => setEditing(null)}
          onSave={(rules) =>
            act(async () => {
              await data.setInboxSourceRules(editing.id, rules);
              setEditing(null);
            }, `Rules for ${editing.folder} saved. They apply to mail read from the next run on; emails already read stay as they are.`)
          }
        />
      )}
    </>
  );
}

function MessageTable({
  rows,
  sourceLabel,
  reqLabel,
  actions,
}: {
  rows: InboxMessage[];
  sourceLabel: (id: string | null) => string;
  reqLabel: Record<string, string>;
  actions: (m: InboxMessage) => ReactNode;
}) {
  const styles = useStyles();
  return (
    <div className={styles.scroll}>
      <table className={styles.table} aria-label="Emails">
        <thead>
          <tr>
            <th className={styles.th}>Received</th>
            <th className={styles.th}>Email</th>
            <th className={styles.th}>Status</th>
            <th className={styles.th}>Requisition</th>
            <th className={styles.th}>
              <span className={styles.muted}>Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id} aria-label={m.subject}>
              <td className={`${styles.td} ${styles.nowrap}`}>{m.receivedAt ? formatDay(m.receivedAt) : ''}</td>
              <td className={styles.td}>
                <div>{m.subject || '(no subject)'}</div>
                <Caption1 className={styles.muted}>
                  {[m.sender, m.attachmentName ?? 'no resume attached', sourceLabel(m.sourceId)].filter(Boolean).join(' · ')}
                </Caption1>
              </td>
              <td className={styles.td}>
                {m.status && <Chip kind={STATUS_CHIP[m.status]}>{m.status}</Chip>}
                {m.detail && (
                  <div>
                    <Caption1 className={styles.muted}>{m.detail}</Caption1>
                  </div>
                )}
              </td>
              <td className={styles.td}>{m.requisitionId ? (reqLabel[m.requisitionId] ?? '') : ''}</td>
              <td className={styles.td}>
                <div className={styles.actions}>{actions(m)}</div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AttentionActions({
  message,
  requisitions,
  busy,
  onAssign,
  onDismiss,
}: {
  message: InboxMessage;
  requisitions: Requisition[];
  busy: boolean;
  onAssign: (requisitionId: string) => void;
  onDismiss?: () => void;
}) {
  const styles = useStyles();
  const [reqId, setReqId] = useState(message.requisitionId ?? '');
  return (
    <>
      {canAssign(message) && (
        <>
          <Select className={styles.assign} aria-label={`Requisition for ${message.subject}`} value={reqId} onChange={(_, d) => setReqId(d.value)}>
            <option value="">Choose a requisition</option>
            {requisitions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} {r.name}
              </option>
            ))}
          </Select>
          <Button size="small" appearance="primary" disabled={busy || !reqId} onClick={() => onAssign(reqId)}>
            {message.status === 'Failed' ? 'Try again' : 'Assign'}
          </Button>
        </>
      )}
      {onDismiss && (
        <Button size="small" appearance="subtle" disabled={busy} onClick={onDismiss}>
          Dismiss
        </Button>
      )}
    </>
  );
}

function AddSourceDialog({
  data,
  sources,
  requisitions,
  reqLabel,
  onAdd,
  onCancel,
}: {
  data: TaOsData;
  sources: InboxSource[];
  requisitions: Requisition[];
  reqLabel: Record<string, string>;
  onAdd: (input: InboxSourceInput) => Promise<void>;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [which, setWhich] = useState<'My mailbox' | 'Shared mailbox'>('My mailbox');
  const [mine, setMine] = useState<string | null>(null);
  const [shared, setShared] = useState('');
  const [folders, setFolders] = useState<MailFolder[] | null>(null);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folderId, setFolderId] = useState('');
  const [rules, setRules] = useState<InboxRules>(DEFAULT_RULES);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);


  const mailbox = which === 'My mailbox' ? (mine ?? '') : shared.trim();
  const folder = folders?.find((f) => f.id === folderId);
  const input: InboxSourceInput = { mailbox, folderId, folder: folder?.path ?? '', rules };
  const problems = [...sourceProblems(input, sources), ...rulesProblems(rules, requisitions.map((r) => r.id))];

  const loadFolders = async (address: string) => {
    setFolders(null);
    setFolderId('');
    setError(null);
    if (!address) return;
    setLoadingFolders(true);
    try {
      setFolders(await data.listMailFolders(address));
    } catch (e) {
      setError(`Could not list the folders of ${address}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoadingFolders(false);
    }
  };
  // Your own folders load as soon as your address is known.
  useEffect(() => {
    let live = true;
    data
      .myMailbox()
      .then((address) => {
        if (!live) return;
        setMine(address);
        if (address) void loadFolders(address);
      })
      .catch(() => live && setMine(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const save = async () => {
    setTried(true);
    if (problems.length) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd(input);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>Watch a folder</DialogTitle>
          <DialogContent className={styles.form}>
            <Segmented
              label="Mailbox"
              options={['My mailbox', 'Shared mailbox'] as const}
              value={which}
              onChange={(w) => {
                setWhich(w);
                if (w === 'My mailbox' && mine) void loadFolders(mine);
                else {
                  setFolders(null);
                  setFolderId('');
                }
              }}
            />
            {which === 'My mailbox' ? (
              <Body1>{mine ? mine : 'Your user record has no email address; use Shared mailbox and type it.'}</Body1>
            ) : (
              <div className={styles.row}>
                <Field label="Shared mailbox address" className={styles.grow} hint="You need access to it in Outlook.">
                  <Input value={shared} placeholder="careers@contoso.com" onChange={(_, d) => setShared(d.value)} />
                </Field>
                <Button disabled={!shared.trim() || loadingFolders} onClick={() => void loadFolders(shared.trim())}>
                  Show folders
                </Button>
              </div>
            )}
            <Field label="Folder" required>
              {loadingFolders ? (
                <Spinner size="tiny" label="Loading folders" />
              ) : (
                <Select value={folderId} disabled={!folders} onChange={(_, d) => setFolderId(d.value)}>
                  <option value="">{folders ? 'Choose a folder' : 'Load the mailbox first'}</option>
                  {(folders ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.path}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <RulesEditor rules={rules} onChange={setRules} requisitions={requisitions} reqLabel={reqLabel} />
            <Caption1 className={styles.muted}>
              The intake flow reads with its own Outlook connection. A folder in someone else&apos;s mailbox is read only when that mailbox is shared with the
              intake account. Synthetic applications only in phase 1.
            </Caption1>
            {tried && problems.length > 0 && <Body1 role="alert">{problems.join(' ')}</Body1>}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={() => void save()}>
              Watch folder
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

function RulesDialog({
  source,
  requisitions,
  reqLabel,
  onSave,
  onCancel,
}: {
  source: InboxSource;
  requisitions: Requisition[];
  reqLabel: Record<string, string>;
  onSave: (rules: InboxRules) => Promise<void>;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [rules, setRules] = useState<InboxRules>(source.rules);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = rulesProblems(
    rules,
    requisitions.map((r) => r.id),
  );

  const save = async () => {
    setTried(true);
    if (problems.length) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(rules);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>Rules for {source.folder}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1 className={styles.muted}>{source.mailbox}</Body1>
            <RulesEditor rules={rules} onChange={setRules} requisitions={requisitions} reqLabel={reqLabel} />
            {tried && problems.length > 0 && <Body1 role="alert">{problems.join(' ')}</Body1>}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy} onClick={() => void save()}>
              Save rules
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}

/** An outcome as one select value: 'title', 'person', 'ignore' or 'req:<id>'. */
const outcomeValue = (o: RuleOutcome) => (o.then === 'requisition' ? `req:${o.requisitionId ?? ''}` : o.then);
const outcomeFrom = (value: string): RuleOutcome =>
  value.startsWith('req:') ? { then: 'requisition', requisitionId: value.slice(4) || null } : { then: value as RuleOutcome['then'] };

function OutcomeSelect({
  label,
  value,
  onChange,
  requisitions,
  reqLabel,
}: {
  label: string;
  value: RuleOutcome;
  onChange: (o: RuleOutcome) => void;
  requisitions: Requisition[];
  reqLabel: Record<string, string>;
}) {
  const styles = useStyles();
  const current = value.then === 'requisition' ? value.requisitionId : null;
  // A requisition that has closed since the rule was saved stays visible, so the person can see and replace it.
  const closed = current && !requisitions.some((r) => r.id === current) ? current : null;
  return (
    <Select className={styles.ruleThen} aria-label={label} value={outcomeValue(value)} onChange={(_, d) => onChange(outcomeFrom(d.value))}>
      <option value="title">Find the job title in the subject</option>
      <option value="person">Needs you</option>
      <option value="ignore">Ignore</option>
      {value.then === 'requisition' && !current && <option value="req:">Choose a requisition</option>}
      {closed && <option value={`req:${closed}`}>{reqLabel[closed] ?? 'A requisition'} (closed)</option>}
      {requisitions.map((r) => (
        <option key={r.id} value={`req:${r.id}`}>
          {r.code} {r.name}
        </option>
      ))}
    </Select>
  );
}

/**
 * The folder's rules, checked top to bottom by TA - Inbox intake: the first whose subject, sender or body contains
 * the text decides; every other email gets the last line. Ignored emails are never recorded.
 */
function RulesEditor({
  rules,
  onChange,
  requisitions,
  reqLabel,
}: {
  rules: InboxRules;
  onChange: (rules: InboxRules) => void;
  requisitions: Requisition[];
  reqLabel: Record<string, string>;
}) {
  const styles = useStyles();
  const setRule = (i: number, rule: InboxRule) => onChange({ ...rules, rules: rules.rules.map((r, j) => (j === i ? rule : r)) });
  const remove = (i: number) => onChange({ ...rules, rules: rules.rules.filter((_, j) => j !== i) });
  const moveUp = (i: number) => {
    const next = [...rules.rules];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onChange({ ...rules, rules: next });
  };
  return (
    <div className={styles.rules}>
      <Field
        label="Rules"
        hint="Checked top to bottom: the first that matches decides. Text is matched in any letter case. Ignored emails are never recorded."
      >
        <div className={styles.rules}>
          {rules.rules.map((r, i) => (
            <div key={i} className={styles.rule} role="group" aria-label={`Rule ${i + 1}`}>
              <Select
                className={styles.ruleField}
                aria-label={`Rule ${i + 1} looks in`}
                value={r.field}
                onChange={(_, d) => setRule(i, { ...r, field: d.value as RuleField })}
              >
                {RULE_FIELDS.map((f) => (
                  <option key={f} value={f}>
                    {fieldLabel(f)}
                  </option>
                ))}
              </Select>
              <Caption1>contains</Caption1>
              <Input
                className={styles.ruleText}
                aria-label={`Rule ${i + 1} text`}
                value={r.contains}
                placeholder={r.field === 'sender' ? 'linkedin.com' : 'New application'}
                onChange={(_, d) => setRule(i, { ...r, contains: d.value })}
              />
              <Caption1>→</Caption1>
              <OutcomeSelect
                label={`Rule ${i + 1} then`}
                value={r}
                onChange={(o) => setRule(i, { field: r.field, contains: r.contains, ...o })}
                requisitions={requisitions}
                reqLabel={reqLabel}
              />
              <Button size="small" appearance="subtle" icon={<ArrowUp16Regular />} aria-label={`Move rule ${i + 1} up`} disabled={i === 0} onClick={() => moveUp(i)} />
              <Button size="small" appearance="subtle" icon={<Delete16Regular />} aria-label={`Remove rule ${i + 1}`} onClick={() => remove(i)} />
            </div>
          ))}
          <div>
            <Button
              size="small"
              icon={<Add16Regular />}
              disabled={rules.rules.length >= MAX_RULES}
              onClick={() => onChange({ ...rules, rules: [...rules.rules, { field: 'subject', contains: '', then: 'title' }] })}
            >
              Add rule
            </Button>
          </div>
        </div>
      </Field>
      <div className={styles.rule}>
        <Body1>{rules.rules.length ? 'Every other email' : 'Every email'} →</Body1>
        <OutcomeSelect
          label="Every other email then"
          value={rules.otherwise}
          onChange={(o) => onChange({ ...rules, otherwise: o })}
          requisitions={requisitions}
          reqLabel={reqLabel}
        />
      </div>
    </div>
  );
}
