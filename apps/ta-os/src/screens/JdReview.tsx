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
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import {
  ArrowSwap20Regular,
  CheckmarkCircle16Regular,
  DocumentText20Regular,
  DocumentText24Regular,
  Edit16Regular,
  ShieldCheckmark20Regular,
} from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import { DecisionBar, SectionCard, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { JdDecision, JdVersionRow, TaOsData } from '../data/types';
import { canDecideJd, canEditJd, compareJds, decideJd, parseChangeSummary, saveJdText, type CompareLine } from '../domain/jd';

const useStyles = makeStyles({
  notes: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: tokens.spacingHorizontalL },
  list: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  point: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-start' },
  pointIcon: { color: tokens.colorBrandForeground1, flexShrink: 0, marginTop: '2px' },
  columns: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  text: { maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  para: { margin: 0, padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalM}`, whiteSpace: 'pre-wrap', borderRadius: tokens.borderRadiusMedium, lineHeight: tokens.lineHeightBase400 },
  added: { backgroundColor: tokens.colorPaletteGreenBackground1, boxShadow: `inset 3px 0 0 ${tokens.colorPaletteGreenBorderActive}` },
  removed: {
    backgroundColor: tokens.colorPaletteRedBackground1,
    boxShadow: `inset 3px 0 0 ${tokens.colorPaletteRedBorderActive}`,
    textDecorationLine: 'line-through',
    color: tokens.colorNeutralForeground3,
  },
  legend: { display: 'flex', gap: tokens.spacingHorizontalM },
  key: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
  swatch: { width: '10px', height: '10px', borderRadius: '2px' },
  addedKey: { backgroundColor: tokens.colorPaletteGreenBorderActive },
  removedKey: { backgroundColor: tokens.colorPaletteRedBorderActive },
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

  if (!jds) return <Spinner className={page.root} label="Loading job descriptions" />;
  if (!jd) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <Body1>No job description yet. Add one to the requisition from Teams (New requisition) or the back office.</Body1>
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

  const column = (title: string, lines: CompareLine[] | null, text: string, legend = false) => (
    <SectionCard title={title} icon={<DocumentText20Regular />} aside={legend ? <Legend /> : undefined}>
      <div className={styles.text}>
        {(lines ?? text.split(/\r?\n/).filter((l) => l.trim()).map((t): CompareLine => ({ text: t, change: 'same' }))).map((l, i) => (
          <p key={i} className={mergeClasses(styles.para, l.change === 'added' && styles.added, l.change === 'removed' && styles.removed)}>
            {l.text}
          </p>
        ))}
      </div>
    </SectionCard>
  );
  const points = (items: string[]) => (
    <ul className={styles.list}>
      {items.map((c, i) => (
        <li key={i} className={styles.point}>
          <CheckmarkCircle16Regular className={styles.pointIcon} aria-hidden />
          <Body1>{c}</Body1>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={page.root}>
      <div className={page.page}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <VersionHeader
        icon={<DocumentText24Regular />}
        title="Job description"
        label="JD version"
        value={`JD v${jd.version} ${jd.kind.toLowerCase()}`}
        selected={jd.id}
        options={jds.map((j) => ({ id: j.id, text: `JD v${j.version} ${j.kind.toLowerCase()}`, detail: `JD v${j.version} ${j.kind.toLowerCase()} (${j.status ?? 'no status'})` }))}
        onSelect={setJdId}
        status={jd.status}
        open={open}
        decided={jd.approvedAt ? `Approved ${formatTime(jd.approvedAt)}${jd.approvedBy ? ` by ${jd.approvedBy}` : ''}` : null}
        promptVersion={jd.promptVersion}
        model={jd.model}
        actions={
          canEditJd(jd) && (
            <Button
              appearance="outline"
              icon={<Edit16Regular />}
              onClick={() => {
                setDialogError(null);
                setEditing(jd.text);
              }}
            >
              Edit rewrite
            </Button>
          )
        }
      />
      {jd.kind === 'Optimized' && jd.status === 'Draft' && jd.id === jds[0]?.id && (
        <MessageBar intent="info">
          <MessageBarBody>Changes were requested on this rewrite. Edit it here, or use Optimize JD on Home to propose a new version.</MessageBarBody>
        </MessageBar>
      )}
      {jd.kind === 'Original' && (
        <MessageBar intent="info">
          <MessageBarBody>
            The original job description. Once the criteria are locked, Optimize JD on Home proposes a rewrite that states exactly the locked
            criteria.
          </MessageBarBody>
        </MessageBar>
      )}
      {jd.kind === 'Optimized' && (summary.changes.length > 0 || summary.compliance.length > 0) && (
        <div className={styles.notes}>
          <SectionCard title="Changes" icon={<ArrowSwap20Regular />}>
            {points(summary.changes)}
          </SectionCard>
          <SectionCard title="Compliance notes" icon={<ShieldCheckmark20Regular />}>
            {points(summary.compliance)}
          </SectionCard>
        </div>
      )}
      {jd.kind === 'Optimized' && base && comparison ? (
        <div className={styles.columns}>
          {column(`Original (v${base.version})`, comparison.left, base.text, true)}
          {column(`Rewrite (v${jd.version})`, comparison.right, jd.text, true)}
        </div>
      ) : (
        <div className={styles.columns}>{column(`JD v${jd.version}`, null, jd.text)}</div>
      )}
      </div>
      {open && (
        <DecisionBar text="Approving makes this rewrite the job description in use.">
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

function Legend() {
  const styles = useStyles();
  const page = usePage();
  return (
    <span className={styles.legend}>
      <Caption1 className={mergeClasses(page.muted, styles.key)}>
        <span className={mergeClasses(styles.swatch, styles.addedKey)} />
        Added
      </Caption1>
      <Caption1 className={mergeClasses(page.muted, styles.key)}>
        <span className={mergeClasses(styles.swatch, styles.removedKey)} />
        Removed
      </Caption1>
    </span>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
