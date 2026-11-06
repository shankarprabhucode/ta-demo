import {
  Badge,
  Body1,
  Button,
  Caption1,
  Dropdown,
  MessageBar,
  MessageBarBody,
  Option,
  Spinner,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { CriterionCard } from '../components/criteria/CriterionCard';
import { DecisionDialog, EditDialog } from '../components/criteria/Dialogs';
import { JdPanel } from '../components/criteria/JdPanel';
import { formatTime } from '../components/home/format';
import type { CriteriaDecision, CriteriaVersionRow, CriterionDetail, CriterionEdit, TaOsData } from '../data/types';
import { canDecide, canEdit, decide, defaultLeaveOut, findSource, jdSegments, ordered, saveCriterion } from '../domain/criteria';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
  layout: { display: 'grid', gridTemplateColumns: 'minmax(360px, 3fr) minmax(280px, 2fr)', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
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

  if (!versions) return <Spinner className={styles.root} label="Loading criteria" />;
  if (!version) {
    return (
      <div className={styles.root}>
        <Body1>No criteria yet. Use Extract criteria on Home to propose them from the job description.</Body1>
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
    <div className={styles.root}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.bar}>
        <Dropdown
          aria-label="Criteria version"
          value={`Criteria v${version.version}`}
          selectedOptions={[version.id]}
          onOptionSelect={(_, d) => d.optionValue && setVersionId(d.optionValue)}
        >
          {versions.map((v) => (
            <Option key={v.id} value={v.id} text={`Criteria v${v.version}`}>
              {`Criteria v${v.version} (${v.status ?? 'no status'})`}
            </Option>
          ))}
        </Dropdown>
        <Badge appearance="filled" color={open ? 'warning' : 'informative'}>
          {version.status ?? 'No status'}
        </Badge>
        <Caption1 className={styles.muted}>
          {version.lockedAt ? `Locked ${formatTime(version.lockedAt)} · ` : ''}
          {[version.promptVersion, version.model].filter(Boolean).join(' · ')}
        </Caption1>
      </div>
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
          <JdPanel title="Job description" segments={segments} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
      )}
      {open && criteria && (
        <div className={styles.footer}>
          <Body1>
            {keeping} of {criteria.length} criteria go into the lock
            {leftOutNames.length > 0 ? `; ${leftOutNames.length} left out` : ''}.
          </Body1>
          <span className={styles.spacer} />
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
            onClick={() => {
              setDialogError(null);
              setDeciding('LockCriteria');
            }}
            disabled={busy || keeping === 0}
          >
            Lock criteria
          </Button>
        </div>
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
