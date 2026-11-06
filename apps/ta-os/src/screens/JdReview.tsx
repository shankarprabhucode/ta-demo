import {
  Badge,
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Dropdown,
  Field,
  MessageBar,
  MessageBarBody,
  Option,
  Spinner,
  Subtitle2,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import type { JdDecision, JdVersionRow, TaOsData } from '../data/types';
import { canDecideJd, canEditJd, compareJds, decideJd, parseChangeSummary, saveJdText, type CompareLine } from '../domain/jd';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
  notes: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: tokens.spacingHorizontalL },
  list: { margin: 0, paddingLeft: tokens.spacingHorizontalXL },
  columns: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: tokens.spacingHorizontalL },
  column: {
    maxHeight: '60vh',
    overflowY: 'auto',
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground2,
    borderRadius: tokens.borderRadiusLarge,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
  },
  para: { margin: 0, padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`, whiteSpace: 'pre-wrap' },
  added: { backgroundColor: tokens.colorPaletteGreenBackground1, borderLeft: `3px solid ${tokens.colorPaletteGreenBorderActive}` },
  removed: {
    backgroundColor: tokens.colorPaletteRedBackground1,
    borderLeft: `3px solid ${tokens.colorPaletteRedBorderActive}`,
    textDecorationLine: 'line-through',
  },
  footer: {
    position: 'sticky',
    bottom: 0,
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    flexWrap: 'wrap',
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground1,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  spacer: { flex: 1 },
});

type Message = { intent: 'success' | 'error'; text: string };

export function JdReview({ data, requisitionId, actorId, reloadKey }: { data: TaOsData; requisitionId: string; actorId: string | null; reloadKey: number }) {
  const styles = useStyles();
  const [jds, setJds] = useState<JdVersionRow[] | null>(null);
  const [jdId, setJdId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<JdDecision | null>(null);
  const [comment, setComment] = useState('');
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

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
  const comparison = useMemo(() => (jd && base ? compareJds(base.text, jd.text) : null), [jd, base]);
  const summary = useMemo(() => parseChangeSummary(jd?.changeSummary ?? null), [jd]);

  if (!jds) return <Spinner className={styles.root} label="Loading job descriptions" />;
  if (!jd) {
    return (
      <div className={styles.root}>
        <Body1>No job description yet. Add one to the requisition from Teams (New requisition) or the back office.</Body1>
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

  const column = (title: string, lines: CompareLine[] | null, text: string) => (
    <section className={styles.column} aria-label={title}>
      <Subtitle2>{title}</Subtitle2>
      {(lines ?? text.split(/\r?\n/).filter((l) => l.trim()).map((t): CompareLine => ({ text: t, change: 'same' }))).map((l, i) => (
        <p key={i} className={mergeClasses(styles.para, l.change === 'added' && styles.added, l.change === 'removed' && styles.removed)}>
          {l.text}
        </p>
      ))}
    </section>
  );

  return (
    <div className={styles.root}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.bar}>
        <Dropdown
          aria-label="JD version"
          value={`JD v${jd.version} ${jd.kind.toLowerCase()}`}
          selectedOptions={[jd.id]}
          onOptionSelect={(_, d) => d.optionValue && setJdId(d.optionValue)}
        >
          {jds.map((j) => (
            <Option key={j.id} value={j.id} text={`JD v${j.version} ${j.kind.toLowerCase()}`}>
              {`JD v${j.version} ${j.kind.toLowerCase()} (${j.status ?? 'no status'})`}
            </Option>
          ))}
        </Dropdown>
        <Badge appearance="filled" color={open ? 'warning' : 'informative'}>
          {jd.status ?? 'No status'}
        </Badge>
        <Caption1 className={styles.muted}>
          {jd.approvedAt ? `Approved ${formatTime(jd.approvedAt)}${jd.approvedBy ? ` by ${jd.approvedBy}` : ''} · ` : ''}
          {[jd.promptVersion, jd.model].filter(Boolean).join(' · ')}
        </Caption1>
        {canEditJd(jd) && (
          <Button
            size="small"
            onClick={() => {
              setDialogError(null);
              setEditing(jd.text);
            }}
          >
            Edit rewrite
          </Button>
        )}
      </div>
      {jd.kind === 'Optimized' && jd.status === 'Draft' && jd.id === jds[0]?.id && (
        <MessageBar intent="info">
          <MessageBarBody>Changes were requested on this rewrite. Edit it here, or use Optimize JD on Home to propose a new version.</MessageBarBody>
        </MessageBar>
      )}
      {jd.kind === 'Original' && (
        <Caption1 className={styles.muted}>
          The original job description. Once the criteria are locked, Optimize JD on Home proposes a rewrite that states exactly the locked
          criteria.
        </Caption1>
      )}
      {jd.kind === 'Optimized' && (summary.changes.length > 0 || summary.compliance.length > 0) && (
        <div className={styles.notes}>
          <section aria-label="Changes">
            <Subtitle2>Changes</Subtitle2>
            <ul className={styles.list}>
              {summary.changes.map((c, i) => (
                <li key={i}>
                  <Body1>{c}</Body1>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Compliance notes">
            <Subtitle2>Compliance notes</Subtitle2>
            <ul className={styles.list}>
              {summary.compliance.map((c, i) => (
                <li key={i}>
                  <Body1>{c}</Body1>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {jd.kind === 'Optimized' && base && comparison ? (
        <div className={styles.columns}>
          {column(`Original (v${base.version})`, comparison.left, base.text)}
          {column(`Rewrite (v${jd.version})`, comparison.right, jd.text)}
        </div>
      ) : (
        <div className={styles.columns}>{column(`JD v${jd.version}`, null, jd.text)}</div>
      )}
      {open && (
        <div className={styles.footer}>
          <Body1>Approving makes this rewrite the job description in use.</Body1>
          <span className={styles.spacer} />
          <Button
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
            Approve JD
          </Button>
        </div>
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

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
