import {
  Button,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, LockClosed16Regular, ShieldCheckmark24Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BiasPanel } from '../components/criteria/BiasPanel';
import { StartAiStep } from '../components/page/StartAiStep';
import { CriterionCard } from '../components/criteria/CriterionCard';
import { coveredBy, protectedGroundWording } from '../domain/bias';
import { DecisionDialog, EditDialog } from '../components/criteria/Dialogs';
import { formatWhen as formatTime } from '../domain/format';
import { DecisionBar, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { CriteriaDecision, CriteriaVersionRow, CriterionDetail, CriterionEdit, TaOsData } from '../data/types';
import { addCriterion, canDecide, canEdit, decide, defaultLeaveOut, ordered, saveCriterion } from '../domain/criteria';

const useStyles = makeStyles({
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  add: { alignSelf: 'flex-start' },
});

type Message = { intent: 'success' | 'error'; text: string };

export function CriteriaReview({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onChanged,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  /** Told after a change succeeds, so Overview's steps beside this page stay current. */
  onChanged?: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [versions, setVersions] = useState<CriteriaVersionRow[] | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<CriterionDetail[] | null>(null);
  // The JD the criteria came from, for the protected-ground wording check (fixed rules, not the AI).
  const [jd, setJd] = useState<{ id: string; text: string | null } | null>(null);
  const [leaveOut, setLeaveOut] = useState<Set<string>>(new Set());
  // A criterion being edited, or 'new' while one is added.
  const [editing, setEditing] = useState<CriterionDetail | 'new' | null>(null);
  const [deciding, setDeciding] = useState<CriteriaDecision | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    if (message?.intent === 'success') onChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new success message appears
  }, [message]);
  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => setLoads((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    data
      .listCriteriaVersions(requisitionId)
      .then((rows) => {
        if (cancelled) return;
        setVersions(rows);
        setVersionId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const version = versions?.find((v) => v.id === versionId) ?? null;

  useEffect(() => {
    const id = version?.jdVersionId;
    if (!id) return;
    let cancelled = false;
    data
      .loadJdText(id)
      .then((text) => !cancelled && setJd({ id, text }))
      .catch(() => !cancelled && setJd({ id, text: null }));
    return () => {
      cancelled = true;
    };
  }, [data, version?.jdVersionId]);
  const findings = useMemo(() => (jd && jd.id === version?.jdVersionId ? protectedGroundWording(jd.text) : []), [jd, version?.jdVersionId]);
  const flaggedQuotes = (criteria ?? []).filter((c) => c.flag === 'Discriminatory').map((c) => c.sourceQuote);

  useEffect(() => {
    if (!version) return;
    let cancelled = false;
    data
      .loadCriteria(version.id)
      .then((rows) => {
        if (cancelled) return;
        setCriteria(ordered(rows));
        setLeaveOut(canDecide(version.status) ? defaultLeaveOut(rows) : new Set());
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, version]);


  if (!versions) return <Spinner className={page.root} label="Loading criteria" />;
  if (!version) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <StartAiStep
            data={data}
            requisitionId={requisitionId}
            action="Extract criteria"
            title="No criteria yet"
            text="The AI reads the job description and drafts testable must-have and nice-to-have criteria, and flags any that are vague, inflated or discriminatory. The hiring manager reviews and locks them."
            onDone={reload}
          />
        </div>
      </div>
    );
  }

  const editable = canEdit(version.status);
  const open = canDecide(version.status);
  const leftOutNames = (criteria ?? []).filter((c) => leaveOut.has(c.id)).map((c) => `${c.ordinal}. ${c.text}`);
  const keeping = (criteria?.length ?? 0) - leftOutNames.length;

  const onSave = async (edit: CriterionEdit) => {
    if (!editing) return;
    setBusy(true);
    setDialogError(null);
    try {
      if (editing === 'new') {
        const ordinal = await addCriterion(data, requisitionId, version, criteria ?? [], edit);
        setMessage({ intent: 'success', text: `Criterion ${ordinal} added. It goes into the lock unless you switch it off.` });
      } else {
        await saveCriterion(data, editing, edit);
        setMessage({ intent: 'success', text: `Criterion ${editing.ordinal} saved.` });
      }
      setEditing(null);
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const onDecide = async (comment: string) => {
    if (!deciding) return;
    setBusy(true);
    setDialogError(null);
    try {
      await decide(data, { criteriaVersionId: version.id, rowVersion: version.rowVersion, decision: deciding, leaveOut, comment, actorId });
      setMessage({
        intent: 'success',
        text: deciding === 'LockCriteria' ? `Criteria v${version.version} locked.` : `Changes requested; criteria v${version.version} is back to Draft.`,
      });
      setDeciding(null);
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <VersionHeader
        icon={<ShieldCheckmark24Regular />}
        title="Criteria"
        label="Criteria version"
        value={`Criteria v${version.version}`}
        selected={version.id}
        options={versions.map((v) => ({ id: v.id, text: `Criteria v${v.version}`, detail: `Criteria v${v.version} (${v.status ?? 'no status'})` }))}
        onSelect={setVersionId}
        status={version.status}
        open={open}
        decided={version.lockedAt ? `Locked ${formatTime(version.lockedAt)}` : null}
        promptVersion={version.promptVersion}
        model={version.model}
      />
      {version.status === 'Draft' && version.id === versions[0]?.id && (
        <MessageBar intent="info">
          <MessageBarBody>
            Changes were requested on this version. Use Extract criteria on Home to propose a new version from the job description for the
            hiring manager to lock.
          </MessageBarBody>
        </MessageBar>
      )}
      {criteria && findings.length > 0 && <BiasPanel findings={findings} covered={(f) => coveredBy(f, flaggedQuotes)} />}
      {!criteria ? (
        <Spinner label="Loading criteria" />
      ) : (
        <div className={styles.list}>
          {criteria.map((c) => (
            <CriterionCard
              key={c.id}
              criterion={c}
              editable={editable}
              deciding={open}
              leftOut={leaveOut.has(c.id)}
              onToggle={(include) =>
                setLeaveOut((current) => {
                  const next = new Set(current);
                  if (include) next.delete(c.id);
                  else next.add(c.id);
                  return next;
                })
              }
              onEdit={() => {
                setDialogError(null);
                setEditing(c);
              }}
            />
          ))}
          {editable && (
            <Button
              className={styles.add}
              icon={<Add16Regular />}
              onClick={() => {
                setDialogError(null);
                setEditing('new');
              }}
            >
              Add criterion
            </Button>
          )}
        </div>
      )}
      </div>
      {open && criteria && (
        <DecisionBar
          text={
            <>
              {keeping} of {criteria.length} criteria go into the lock
              {leftOutNames.length > 0 ? `; ${leftOutNames.length} left out` : ''}.
              {findings.length > 0 ? ` ${findings.length} JD lines use protected-ground wording; see above.` : ''}
            </>
          }
        >
          <Button
            onClick={() => {
              setDialogError(null);
              setDeciding('RequestChanges');
            }}
            disabled={busy}
          >
            Request changes
          </Button>
          <Button
            appearance="primary"
            icon={<LockClosed16Regular />}
            onClick={() => {
              setDialogError(null);
              setDeciding('LockCriteria');
            }}
            disabled={busy || keeping === 0}
          >
            Lock criteria
          </Button>
        </DecisionBar>
      )}
      {editing && <EditDialog criterion={editing === 'new' ? null : editing} busy={busy} error={dialogError} onSave={(e) => void onSave(e)} onCancel={() => setEditing(null)} />}
      {deciding && (
        <DecisionDialog
          decision={deciding}
          version={version.version}
          keeping={keeping}
          leavingOut={leftOutNames}
          busy={busy}
          error={dialogError}
          onConfirm={(comment) => void onDecide(comment)}
          onCancel={() => setDeciding(null)}
        />
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
