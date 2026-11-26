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
  Textarea,
  makeStyles,
  tokens,
  mergeClasses,
} from '@fluentui/react-components';
import { Add16Regular, DocumentText24Regular } from '@fluentui/react-icons';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BiasPanel } from '../components/criteria/BiasPanel';
import { OriginalJd } from '../components/jd/OriginalJd';
import { StartAiStep } from '../components/page/StartAiStep';
import { coveredBy, protectedGroundWording } from '../domain/bias';
import { Callout, SectionCard, VersionHeader } from '../components/page/Page';
import { Button as ActionButton } from '../components/ui/Button';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { BackLink } from '../components/ui/PageHead';
import { T } from '../tokens';
import { NewJdDialog } from '../components/requisition/RequisitionDialogs';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { Segmented } from '../components/ui/Parts';
import type { JdDecision, JdSource, JdVersionRow, TaOsData } from '../data/types';
import { formatWhen, plural } from '../domain/format';
import { canDecideJd, canEditJd, decideJd, inlineBold, inlineCompare, jdBlocks, jdEdits, originalLines, saveJdText } from '../domain/jd';

const useStyles = makeStyles({
  article: { padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '15px', lineHeight: '24px', color: C.text },
  h1: { fontSize: '24px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  h2: { fontSize: '17px', lineHeight: '24px', fontWeight: tokens.fontWeightBold, margin: '12px 0 0' },
  h3: { fontSize: '15px', lineHeight: '22px', fontWeight: tokens.fontWeightBold, margin: '8px 0 0' },
  p: { margin: 0 },
  ul: { margin: 0, paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '4px' },
  edits: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  edit: { display: 'grid', gridTemplateColumns: '110px 1fr', gap: tokens.spacingHorizontalM, alignItems: 'start', padding: '10px 0', borderTop: `1px solid ${C.divider}`, ':first-child': { borderTop: 'none' } },
  editText: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  struck: { textDecorationLine: 'line-through', color: C.notMet.text, backgroundColor: C.notMet.fill },
  addedText: { backgroundColor: C.met.fill, color: C.met.text },
  wholeRemoved: { margin: 0, textDecorationLine: 'line-through', color: C.muted, borderLeft: `3px solid ${C.notMet.border}`, paddingLeft: '10px' },
  wholeAdded: { margin: 0, borderLeft: `3px solid ${C.met.border}`, paddingLeft: '10px', backgroundColor: '#F6FBF8' },
  history: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px' },
  historyButton: { background: 'none', border: `1px solid ${C.border}`, borderRadius: '6px', padding: '6px 10px', font: 'inherit', cursor: 'pointer', ':hover': { backgroundColor: C.tint } },
  historyOn: { borderTopColor: C.link, borderRightColor: C.link, borderBottomColor: C.link, borderLeftColor: C.link, backgroundColor: C.tint },
  historyRow: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  original: { flex: '1 1 380px', minWidth: 0, padding: '24px 28px', backgroundColor: T.color.surfaceSubtle, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card, boxSizing: 'border-box' },
  rewrite: { flex: '1 1 380px', minWidth: 0 },
  colHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' },
  colTitle: { margin: 0, fontSize: T.type.sectionHeading, fontWeight: 700 },
  colNote: { fontSize: T.type.meta, color: C.muted, margin: '4px 0 14px' },
  lines: { listStyle: 'none', margin: 0, padding: 0 },
  line: { padding: '9px 0', borderTop: `1px solid ${T.color.divider}`, display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'baseline', justifyContent: 'space-between' },
  lineText: { flex: '1 1 240px' },
  lineOut: { textDecorationLine: 'line-through', color: C.muted },
  askLabel: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: C.muted },
  askRow: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', color: C.link, cursor: 'pointer', ':hover': { textDecoration: 'underline' } },
  barText: { display: 'flex', flexDirection: 'column', gap: '2px' },
});

type Message = { intent: 'success' | 'error'; text: string };

export function JdReview({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onChanged,
  onBack,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  /** Back to the Brief, where this step is opened from. */
  onBack?: () => void;
  /** Told after a change succeeds, so Overview's steps beside this page stay current. */
  onChanged?: () => void;
}) {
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
  useEffect(() => {
    if (message?.intent === 'success') onChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new success message appears
  }, [message]);
  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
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

  // The newest locked criteria: what the lock left out, and which protected-ground lines a flagged criterion covers.
  const [lock, setLock] = useState<{ version: number; leftOut: string[]; flaggedQuotes: (string | null)[]; out: { quote: string | null; tag: string }[] } | null>(null);
  // Ask for changes (design P): the note goes with the request; the AI then drafts a new version.
  const [ask, setAsk] = useState('');
  const askRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let cancelled = false;
    data
      .listCriteriaVersions(requisitionId)
      .then(async (versions) => {
        const locked = versions.find((v) => v.status === 'Locked');
        if (!locked) return !cancelled && setLock(null);
        const rows = await data.loadCriteria(locked.id);
        if (cancelled) return;
        setLock({
          version: locked.version,
          leftOut: rows.filter((r) => !r.includedInLock).map((r) => r.text),
          flaggedQuotes: rows.filter((r) => r.flag === 'Discriminatory').map((r) => r.sourceQuote),
          out: rows.filter((r) => !r.includedInLock).map((r) => ({ quote: r.sourceQuote, tag: r.flag === 'None' ? 'Left out' : r.flag })),
        });
      })
      .catch(() => !cancelled && setLock(null));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const jd = jds?.find((j) => j.id === jdId) ?? null;
  const findings = useMemo(() => protectedGroundWording(jd?.text ?? null), [jd]);
  const base = jd?.basedOnId ? (jds?.find((j) => j.id === jd.basedOnId) ?? null) : null;
  const comparison = useMemo(() => (jd && base ? inlineCompare(base.text, jd.text) : null), [jd, base]);
  const [view, setView] = useState<'Clean' | 'Compare'>('Clean');
  const edits = useMemo(() => jdEdits(jd?.changeSummary ?? null), [jd]);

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

  // Compare reads well against a pasted original; against text read from a PDF (a table cell per line) it does not,
  // so a rewrite of a PDF JD shows only its list of edits.
  const canCompare = !!base && !base.fileName;
  const showCompare = view === 'Compare' && comparison && canCompare;

  const needsChanges = findings.length > 0 || (lock?.leftOut.length ?? 0) > 0;
  // The original beside the rewrite: its lines, struck where the lock left a criterion out or the rewrite removed one.
  const removed = edits
    .filter((e): e is Extract<typeof e, { kind: 'removed' | 'rewritten' }> => e.kind === 'removed' || e.kind === 'rewritten')
    .map((e) => ({ quote: e.before, tag: e.kind === 'removed' ? 'Removed' : 'Rewritten' }));
  const sideBySide = jd.kind === 'Optimized' && !!base && !base.fileName && !!base.text.trim();
  const baseLines = sideBySide ? originalLines(base.text, [...(lock?.out ?? []), ...removed]) : [];

  const askForChanges = async () => {
    setBusy(true);
    try {
      await decideJd(data, { jd, decision: 'RequestChanges', comment: ask, actorId });
      // A new rewrite starts by itself; if it cannot (another AI step is running), Optimize JD on the Brief does it.
      const started = await data.requestAction(requisitionId, 'Optimize JD').then(
        () => true,
        () => false,
      );
      setAsk('');
      setMessage({
        intent: 'success',
        text: `Changes requested; JD v${jd.version} is back to Draft. ${started ? 'The AI is drafting a new version.' : 'Start a new draft with Optimize JD on the Brief.'} Your note is logged for people to read; the AI does not read it yet.`,
      });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const article = (
    <article className={page.card} aria-label={showCompare ? `Compare with v${base.version}` : `JD v${jd.version}`}>
      <div className={styles.article}>
        {jd.kind === 'Optimized' && (
          <div className={styles.colHead}>
            <span className={styles.askLabel}>Optimized · v{jd.version}</span>
            <span>
              {canCompare && <Segmented label="View" options={['Clean', 'Compare'] as const} value={view} onChange={setView} />}
            </span>
          </div>
        )}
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
        ) : jd.kind === 'Original' ? (
          <OriginalJd data={data} jd={jd} />
        ) : (
          <>
            {jdBlocks(jd.text).map((b, i) => (
              <Block key={i} block={b} />
            ))}
          </>
        )}
        {canEditJd(jd) && (
          <div>
            <ActionButton
              onClick={() => {
                setDialogError(null);
                setEditing(jd.text);
              }}
            >
              Edit the text myself
            </ActionButton>
          </div>
        )}
      </div>
    </article>
  );

  return (
    <div className={page.root}>
      <div className={page.page}>
        {onBack && <BackLink to="Brief" onClick={onBack} />}
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {newJd}
        {open && (
          <NextStepBanner
            label="Step 1 · waiting for your approval"
            title={`The AI optimized your job description. Approving v${jd.version} makes it the posting text.`}
            detail={`${jd.promptVersion ? `Drafted by ${jd.promptVersion} · ` : ''}${plural(edits.length, 'edit')} · everything else is as in your original. The criteria stay locked.`}
          >
            <ActionButton disabled={busy} onClick={() => askRef.current?.focus()}>
              Ask for changes
            </ActionButton>
            <ActionButton
              appearance="primary"
              disabled={busy}
              onClick={() => {
                setDialogError(null);
                setDeciding('Approve');
              }}
            >
              Approve v{jd.version}
            </ActionButton>
          </NextStepBanner>
        )}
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
          actions={addButton}
        />
        {jd.kind === 'Optimized' && jd.status === 'Draft' && jd.id === jds[0]?.id && (
          <Callout tone="info" title="Changes were requested on this rewrite">Edit it here, or run Optimize JD on the Brief to draft a new version.</Callout>
        )}
        {jd.kind === 'Original' ? (
          <StartAiStep
            data={data}
            requisitionId={requisitionId}
            action={lock ? 'Optimize JD' : 'Extract criteria'}
            tone={needsChanges ? 'warning' : 'info'}
            title={
              findings.length > 0
                ? `${plural(findings.length, 'line needs', 'lines need')} changing before this JD is posted`
                : needsChanges
                  ? 'This JD needs changes before it is posted'
                  : lock
                    ? 'Rewrite this JD for the locked criteria'
                    : 'The original job description'
            }
            text={[
              lock && lock.leftOut.length > 0 ? `${plural(lock.leftOut.length, 'criterion was', 'criteria were')} left out of the criteria v${lock.version} lock but ${lock.leftOut.length === 1 ? 'is' : 'are'} still in this JD.` : null,
              lock
                ? 'Optimize JD proposes a version without them, keeping everything else word for word. You review each edit and approve it.'
                : needsChanges
                  ? 'Lock the criteria first. Optimize JD then proposes a version without these lines.'
                  : 'Once the criteria are locked, Optimize JD proposes a rewrite that states exactly the locked criteria.',
            ]
              .filter(Boolean)
              .join(' ')}
            onDone={reload}
          />
        ) : findings.length > 0 ? (
          <Callout title="This rewrite still has protected-ground wording">{plural(findings.length, 'line', 'lines')} below. Edit it or request changes before approving.</Callout>
        ) : null}
        {sideBySide ? (
          <div className={styles.columns}>
            <section className={styles.original} aria-label={`Your original, v${base.version}`}>
              <div className={styles.colHead}>
                <h2 className={styles.colTitle}>Your original · v{base.version}</h2>
                <Chip kind="neutral">Intake</Chip>
              </div>
              <div className={styles.colNote}>The lines as you pasted them. Struck lines were left out; rewritten ones are marked.</div>
              <ul className={styles.lines}>
                {baseLines.map((l, i) => (
                  <li key={i} className={styles.line}>
                    <span className={mergeClasses(styles.lineText, l.tag && l.tag !== 'Rewritten' ? styles.lineOut : undefined)}>{l.text}</span>
                    {l.tag && (
                      <Chip kind={l.tag === 'Discriminatory' ? 'notMet' : l.tag === 'Removed' || l.tag === 'Left out' ? 'neutral' : 'partly'} size="small">
                        {l.tag}
                      </Chip>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <div className={styles.rewrite}>{article}</div>
          </div>
        ) : (
          article
        )}
        {findings.length > 0 && <BiasPanel findings={findings} covered={(f) => jd.kind === 'Original' && !!lock && coveredBy(f, lock.flaggedQuotes)} />}
        {jd.kind === 'Optimized' && (
          <SectionCard
            title="What changed, and why"
            aside={<Caption1 className={styles.muted}>{edits.length === 0 ? 'No edits listed' : plural(edits.length, 'edit')} · everything else is as in the original</Caption1>}
          >
            {edits.length === 0 ? (
              <Body1 className={styles.muted}>The rewrite lists no edits: it is the original, reformatted.</Body1>
            ) : (
              <ol className={styles.edits} aria-label="Edits">
                {edits.map((e, i) =>
                  e.kind === 'note' ? (
                    <li key={i} className={styles.edit}>
                      <Chip kind={e.tag === 'Compliance' ? 'compliance' : e.tag === 'Scope' ? 'scope' : 'clarity'} size="small">
                        {e.tag}
                      </Chip>
                      <Body1>{e.text}</Body1>
                    </li>
                  ) : (
                    <li key={i} className={styles.edit}>
                      <Chip kind={e.kind === 'removed' ? 'notMet' : 'partly'} size="small">
                        {e.kind === 'removed' ? 'Removed' : 'Rewritten'}
                      </Chip>
                      <div className={styles.editText}>
                        <Body1>
                          <span className={styles.struck}>{e.before}</span>
                          {e.kind === 'rewritten' && (
                            <>
                              {' → '}
                              <span className={styles.addedText}>{e.after}</span>
                            </>
                          )}
                        </Body1>
                        {e.reason && <Caption1 className={styles.muted}>{e.reason}</Caption1>}
                      </div>
                    </li>
                  ),
                )}
              </ol>
            )}
            {open && (
              <div className={styles.askRow}>
                <Field label={<span className={styles.askLabel}>Ask for changes</span>} hint="Your note is logged with your name for people to read. The AI drafts the next version from the criteria; it does not read the note yet." style={{ width: '100%' }}>
                  <Textarea ref={askRef} value={ask} rows={3} resize="vertical" maxLength={2000} placeholder="Say what should change, e.g. keep the on-call line as I wrote it." onChange={(_, d) => setAsk(d.value)} />
                </Field>
                <ActionButton disabled={busy || !ask.trim()} onClick={() => void askForChanges()}>
                  Ask for changes and draft a new version
                </ActionButton>
              </div>
            )}
          </SectionCard>
        )}
      </div>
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
