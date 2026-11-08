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
  MessageBar,
  MessageBarBody,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, DocumentText24Regular, Edit16Regular } from '@fluentui/react-icons';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DecisionBar, SectionCard, VersionHeader } from '../components/page/Page';
import { NewJdDialog } from '../components/requisition/RequisitionDialogs';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import type { JdDecision, JdSource, JdVersionRow, TaOsData } from '../data/types';
import { formatDay, formatWhen } from '../domain/format';
import { canDecideJd, canEditJd, decideJd, inlineBold, inlineCompare, jdBlocks, parseChangeSummary, saveJdText } from '../domain/jd';

const useStyles = makeStyles({
  layout: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 360px', gap: '20px', alignItems: 'start', '@media (max-width: 1100px)': { gridTemplateColumns: 'minmax(0, 1fr)' } },
  article: { padding: '32px 40px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '15px', lineHeight: '24px', color: C.text },
  h1: { fontSize: '24px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  h2: { fontSize: '17px', lineHeight: '24px', fontWeight: tokens.fontWeightBold, margin: '12px 0 0' },
  h3: { fontSize: '15px', lineHeight: '22px', fontWeight: tokens.fontWeightBold, margin: '8px 0 0' },
  p: { margin: 0 },
  ul: { margin: 0, paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '4px' },
  removedBox: { border: `1px dashed ${C.notMet.border}`, borderRadius: '8px', padding: '12px 16px', backgroundColor: '#FFFBFB', display: 'flex', flexDirection: 'column', gap: '6px' },
  struck: { textDecorationLine: 'line-through', color: C.notMet.text, backgroundColor: C.notMet.fill },
  addedText: { backgroundColor: C.met.fill, color: C.met.text },
  wholeRemoved: { margin: 0, textDecorationLine: 'line-through', color: C.muted, borderLeft: `3px solid ${C.notMet.border}`, paddingLeft: '10px' },
  wholeAdded: { margin: 0, borderLeft: `3px solid ${C.met.border}`, paddingLeft: '10px', backgroundColor: '#F6FBF8' },
  aside: { position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: '16px' },
  list: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' },
  change: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' },
  history: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '8px' },
  historyRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', color: C.link, cursor: 'pointer', ':hover': { textDecoration: 'underline' } },
  barText: { display: 'flex', flexDirection: 'column', gap: '2px' },
});

type Message = { intent: 'success' | 'error'; text: string };

export function JdReview({ data, requisitionId, actorId, reloadKey }: { data: TaOsData; requisitionId: string; actorId: string | null; reloadKey: number }) {
  const styles = useStyles();
  const page = usePage();
  const [jds, setJds] = useState<JdVersionRow[] | null>(null);
  const [jdId, setJdId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<JdDecision | null>(null);
  const [comment, setComment] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    data
      .listJds(requisitionId)
      .then((rows) => {
        if (cancelled) return;
        setJds(rows);
        setJdId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const jd = jds?.find((j) => j.id === jdId) ?? null;
  const base = jd?.basedOnId ? (jds?.find((j) => j.id === jd.basedOnId) ?? null) : null;
  const comparison = useMemo(() => (jd && base ? inlineCompare(base.text, jd.text) : null), [jd, base]);
  const [view, setView] = useState<'Clean' | 'Compare'>('Clean');
  const summary = useMemo(() => parseChangeSummary(jd?.changeSummary ?? null), [jd]);

  const addVersion = async (source: JdSource) => {
    setBusy(true);
    setDialogError(null);
    try {
      await data.addJdVersion(requisitionId, source);
      setAdding(false);
      setJdId(null); // show the new version, which lists first
      setMessage({
        intent: 'success',
        text:
          source.kind === 'file'
            ? `New JD version added from ${source.file.name}. Text recognition reads it, then Extract criteria numbers it and proposes criteria; refresh in a few minutes.`
            : 'New JD version added. Extract criteria numbers it and proposes criteria from it; refresh in a minute to see both.',
      });
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const newJd = adding && <NewJdDialog busy={busy} error={dialogError} onSave={(t) => void addVersion(t)} onCancel={() => setAdding(false)} />;
  const addButton = (
    <Button
      appearance="secondary"
      icon={<Add16Regular />}
      onClick={() => {
        setDialogError(null);
        setAdding(true);
      }}
    >
      New JD version
    </Button>
  );

  if (!jds) return <Spinner className={page.root} label="Loading job descriptions" />;
  if (!jd) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          {message && (
            <MessageBar intent={message.intent}>
              <MessageBarBody>{message.text}</MessageBarBody>
            </MessageBar>
          )}
          <Body1>No job description yet. Add one; Extract criteria then proposes criteria from it.</Body1>
          <div>{addButton}</div>
          {newJd}
        </div>
      </div>
    );
  }

  const open = canDecideJd(jd);

  const save = async () => {
    if (editing === null) return;
    setBusy(true);
    setDialogError(null);
    try {
      await saveJdText(data, jd, editing);
      setEditing(null);
      setMessage({ intent: 'success', text: `JD v${jd.version} saved.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const decide = async () => {
    if (!deciding) return;
    setBusy(true);
    setDialogError(null);
    try {
      await decideJd(data, { jd, decision: deciding, comment, actorId });
      setMessage({
        intent: 'success',
        text: deciding === 'Approve' ? `JD v${jd.version} approved; it is now the JD in use.` : `Changes requested; JD v${jd.version} is back to Draft.`,
      });
      setDeciding(null);
      setComment('');
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const removed = comparison?.filter((p) => p.kind === 'removed').map((p) => (p as { text: string }).text) ?? [];
  const changes = [
    ...summary.compliance.map((t) => ({ tag: 'Compliance' as const, text: t })),
    ...summary.changes.map((t) => ({ tag: /scope|criteri|nice to have|removed/i.test(t) ? ('Scope' as const) : ('Clarity' as const), text: t })),
  ];
  const showCompare = view === 'Compare' && comparison && base;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {newJd}
        <VersionHeader
          icon={<DocumentText24Regular />}
          title="Job description"
          label="JD version"
          value={versionText(jd)}
          selected={jd.id}
          options={jds.map((j) => ({ id: j.id, text: versionText(j), detail: `${versionText(j)} (${j.status ?? 'no status'})` }))}
          onSelect={(id) => {
            setJdId(id);
            setView('Clean');
          }}
          status={jd.status}
          open={open}
          decided={jd.approvedAt ? `Approved ${formatWhen(jd.approvedAt)}${jd.approvedBy ? ` by ${jd.approvedBy}` : ''}` : null}
          promptVersion={jd.kind === 'Optimized' ? jd.promptVersion : null}
          model={jd.model}
          actions={
            <>
              {base && <Segmented label="View" options={['Clean', 'Compare'] as const} value={view} onChange={setView} />}
              {addButton}
              {canEditJd(jd) && (
                <Button
                  appearance="secondary"
                  icon={<Edit16Regular />}
                  onClick={() => {
                    setDialogError(null);
                    setEditing(jd.text);
                  }}
                >
                  Edit rewrite
                </Button>
              )}
            </>
          }
        />
        {jd.kind === 'Optimized' && jd.status === 'Draft' && jd.id === jds[0]?.id && (
          <MessageBar intent="info">
            <MessageBarBody>Changes were requested on this rewrite. Edit it here, or run Optimize JD on Overview to propose a new version.</MessageBarBody>
          </MessageBar>
        )}
        {jd.kind === 'Original' && (
          <MessageBar intent="info">
            <MessageBarBody>The original job description. Once the criteria are locked, Optimize JD on Overview proposes a rewrite that states exactly the locked criteria.</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.layout}>
          <article className={page.card} aria-label={showCompare ? `Compare with v${base.version}` : `JD v${jd.version}`}>
            <div className={styles.article}>
              {showCompare ? (
                <>
                  <Caption1 className={styles.muted}>
                    Compared with v{base.version}: <span className={styles.struck}>removed</span> · <span className={styles.addedText}>added</span>
                  </Caption1>
                  {comparison.map((p, i) =>
                    p.kind === 'same' ? (
                      <p key={i} className={styles.p}>
                        {p.text}
                      </p>
                    ) : p.kind === 'changed' ? (
                      <p key={i} className={styles.p}>
                        {p.words.map((w, k) => (
                          <span key={k} className={w.change === 'removed' ? styles.struck : w.change === 'added' ? styles.addedText : undefined}>
                            {w.text}
                          </span>
                        ))}
                      </p>
                    ) : (
                      <p key={i} className={p.kind === 'removed' ? styles.wholeRemoved : styles.wholeAdded}>
                        {p.text}
                      </p>
                    ),
                  )}
                </>
              ) : unread(jd) ? (
                <Body1 role="status">
                  Reading {jd.fileName}. Its text appears here when text recognition has read it, and Extract criteria then proposes criteria. If nothing
                  shows after a few minutes, see the last run on Overview.
                </Body1>
              ) : (
                <>
                  {jdBlocks(jd.text).map((b, i) => (
                    <Block key={i} block={b} />
                  ))}
                  {removed.length > 0 && (
                    <div className={styles.removedBox} role="note" aria-label={`Removed from v${base!.version}`}>
                      <Text weight="semibold">Removed from v{base!.version}</Text>
                      {removed.map((t, i) => (
                        <Body1 key={i}>“{t}”</Body1>
                      ))}
                      <span>
                        <button type="button" className={styles.link} onClick={() => setView('Compare')}>
                          Compare with v{base!.version}
                        </button>
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          </article>
          <aside className={styles.aside} aria-label="About this version">
            {jd.kind === 'Optimized' && changes.length > 0 && (
              <SectionCard title="What changed and why" aside={<Caption1 className={styles.muted}>{changes.length} edits · one list</Caption1>}>
                <ol className={styles.list}>
                  {changes.map((c, i) => (
                    <li key={i} className={styles.change}>
                      <Chip kind={c.tag === 'Compliance' ? 'compliance' : c.tag === 'Scope' ? 'scope' : 'clarity'} size="small">
                        {c.tag}
                      </Chip>
                      <Body1>{c.text}</Body1>
                    </li>
                  ))}
                </ol>
              </SectionCard>
            )}
            <SectionCard title="History">
              <ol className={styles.history}>
                {jds.map((j) => (
                  <li key={j.id} className={styles.historyRow}>
                    {j.kind === 'Optimized' ? <Chip kind="aiDraft" size="small">AI draft</Chip> : <Chip kind="neutral" size="small">Intake</Chip>}
                    <Text weight={j.id === jd.id ? 'semibold' : 'regular'}>{j.version ? `v${j.version}` : 'New'}</Text>
                    {j.status === 'Approved' ? <Chip kind="human" size="small">Approved</Chip> : <Caption1 className={styles.muted}>{j.status ?? 'No status'}</Caption1>}
                    {j.approvedAt && <Caption1 className={styles.muted}>{formatDay(j.approvedAt)}</Caption1>}
                  </li>
                ))}
              </ol>
            </SectionCard>
          </aside>
        </div>
      </div>
      {open && (
        <DecisionBar
          label="JD decision"
          text={
            <span>
              <Text weight="semibold">Approving v{jd.version}</Text> makes it the posting text and records your name in the activity log. The criteria stay locked.
            </span>
          }
        >
          <Button
            appearance="secondary"
            disabled={busy}
            onClick={() => {
              setDialogError(null);
              setDeciding('RequestChanges');
            }}
          >
            Request changes
          </Button>
          <Button
            appearance="primary"
            disabled={busy}
            onClick={() => {
              setDialogError(null);
              setDeciding('Approve');
            }}
          >
            Approve JD v{jd.version}
          </Button>
        </DecisionBar>
      )}
      {editing !== null && (
        <Dialog open onOpenChange={(_, d) => !d.open && setEditing(null)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Edit JD v{jd.version}</DialogTitle>
              <DialogContent>
                <Field label="Job description" validationMessage={dialogError} validationState={dialogError ? 'error' : 'none'}>
                  <Textarea value={editing} resize="vertical" rows={18} maxLength={100000} onChange={(_, d) => setEditing(d.value)} />
                </Field>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void save()}>
                  Save
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      {deciding && (
        <Dialog open onOpenChange={(_, d) => !d.open && setDeciding(null)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{deciding === 'Approve' ? `Approve JD v${jd.version}` : `Request changes to JD v${jd.version}`}</DialogTitle>
              <DialogContent>
                <Body1>
                  {deciding === 'Approve'
                    ? 'It becomes the job description in use for this requisition; the one approved before is superseded.'
                    : 'The rewrite goes back to Draft. Say what should change.'}
                </Body1>
                <Field
                  label="Comment"
                  required={deciding === 'RequestChanges'}
                  validationMessage={dialogError}
                  validationState={dialogError ? 'error' : 'none'}
                >
                  <Textarea value={comment} maxLength={2000} onChange={(_, d) => setComment(d.value)} />
                </Field>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setDeciding(null)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void decide()}>
                  {deciding === 'Approve' ? 'Approve JD' : 'Request changes'}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </div>
  );
}

/** An uploaded JD whose file text recognition has not read yet. */
const unread = (j: JdVersionRow) => !!j.fileName && !j.text.trim();

function versionText(j: JdVersionRow): string {
  // Until TA - Auto extract criteria numbers it, a new version has no number.
  if (!j.version) return unread(j) ? 'New — reading file' : 'New — being numbered';
  return j.kind === 'Original' ? `v${j.version} — original intake` : `v${j.version} — optimized`;
}

function Block({ block }: { block: ReturnType<typeof jdBlocks>[number] }) {
  const styles = useStyles();
  const inline = (t: string): ReactNode =>
    inlineBold(t).map((x, i) => (x.bold ? <strong key={i}>{x.text}</strong> : <Fragment key={i}>{x.text}</Fragment>));
  if (block.kind === 'ul')
    return (
      <ul className={styles.ul}>
        {block.items.map((t, i) => (
          <li key={i}>{inline(t)}</li>
        ))}
      </ul>
    );
  const Tag = block.kind;
  return <Tag className={styles[block.kind]}>{inline(block.text)}</Tag>;
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
