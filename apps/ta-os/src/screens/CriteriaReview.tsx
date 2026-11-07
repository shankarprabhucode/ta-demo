import {
  Body1,
  Button,
  MessageBar,
  MessageBarBody,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { LockClosed16Regular, ShieldCheckmark24Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { CriterionCard } from '../components/criteria/CriterionCard';
import { DecisionDialog, EditDialog } from '../components/criteria/Dialogs';
import { JdPanel } from '../components/criteria/JdPanel';
import { formatWhen as formatTime } from '../domain/format';
import { DecisionBar, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { CriteriaDecision, CriteriaVersionRow, CriterionDetail, CriterionEdit, TaOsData } from '../data/types';
import { canDecide, canEdit, decide, defaultLeaveOut, findSource, jdSegments, ordered, saveCriterion } from '../domain/criteria';

const useStyles = makeStyles({
  layout: { display: 'grid', gridTemplateColumns: 'minmax(380px, 3fr) minmax(300px, 2fr)', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

type Message = { intent: 'success' | 'error'; text: string };

export function CriteriaReview({
  data,
  requisitionId,
  actorId,
  reloadKey,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
}) {
  const styles = useStyles();
  const page = usePage();
  const [versions, setVersions] = useState<CriteriaVersionRow[] | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<CriterionDetail[] | null>(null);
  const [jd, setJd] = useState<string | null>(null);
  const [leaveOut, setLeaveOut] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CriterionDetail | null>(null);
  const [deciding, setDeciding] = useState<CriteriaDecision | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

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
    if (!version) return;
    let cancelled = false;
    Promise.all([data.loadCriteria(version.id), version.jdVersionId ? data.loadJdText(version.jdVersionId) : Promise.resolve(null)])
      .then(([rows, text]) => {
        if (cancelled) return;
        setCriteria(ordered(rows));
        setJd(text);
        setLeaveOut(canDecide(version.status) ? defaultLeaveOut(rows) : new Set());
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, version]);

  const segments = useMemo(() => (jd !== null && criteria ? jdSegments(jd, criteria) : null), [jd, criteria]);

  if (!versions) return <Spinner className={page.root} label="Loading criteria" />;
  if (!version) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <Body1>No criteria yet. Use Extract criteria on Home to propose them from the job description.</Body1>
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
      await saveCriterion(data, editing, edit);
      setEditing(null);
      setMessage({ intent: 'success', text: `Criterion ${editing.ordinal} saved.` });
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
      {!criteria ? (
        <Spinner label="Loading criteria" />
      ) : (
        <div className={styles.layout}>
          <div className={styles.list}>
            {criteria.map((c) => (
              <CriterionCard
                key={c.id}
                criterion={c}
                selected={c.id === selectedId}
                editable={editable}
                deciding={open}
                leftOut={leaveOut.has(c.id)}
                sourceFound={jd !== null && findSource(jd, c.sourceQuote) !== null}
                onSelect={() => setSelectedId(c.id)}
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
          </div>
          <JdPanel
            title="Job description"
            segments={segments}
            selectedId={selectedId}
            onSelect={setSelectedId}
            leftOut={new Set((criteria ?? []).filter((c) => (open ? leaveOut.has(c.id) : !c.includedInLock)).map((c) => c.id))}
            ordinals={Object.fromEntries((criteria ?? []).map((c) => [c.id, c.ordinal]))}
          />
        </div>
      )}
      </div>
      {open && criteria && (
        <DecisionBar
          text={
            <>
              {keeping} of {criteria.length} criteria go into the lock
              {leftOutNames.length > 0 ? `; ${leftOutNames.length} left out` : ''}.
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
      {editing && <EditDialog criterion={editing} busy={busy} error={dialogError} onSave={(e) => void onSave(e)} onCancel={() => setEditing(null)} />}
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
