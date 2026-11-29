import { MessageBar, MessageBarBody, Spinner, makeStyles } from '@fluentui/react-components';
import { ShieldCheckmark24Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BiasPanel } from '../components/criteria/BiasPanel';
import { CriterionCard } from '../components/criteria/CriterionCard';
import { DecisionDialog, EditDialog } from '../components/criteria/Dialogs';
import { Callout, VersionHeader } from '../components/page/Page';
import { StartAiStep } from '../components/page/StartAiStep';
import { usePage } from '../components/page/styles';
import { Button as ActionButton } from '../components/ui/Button';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { BackLink } from '../components/ui/PageHead';
import type { CriteriaDecision, CriteriaVersionRow, CriterionDetail, CriterionEdit, TaOsData } from '../data/types';
import { coveredBy, protectedGroundWording } from '../domain/bias';
import { addCriterion, canDecide, canEdit, canReopen, decide, defaultLeaveOut, lockedAutomatically, ordered, reopen, saveCriterion } from '../domain/criteria';
import { formatWhen as formatTime, plural } from '../domain/format';
import { T } from '../tokens';

const useStyles = makeStyles({
  head: { display: 'flex', flexWrap: 'wrap', gap: '4px 12px', alignItems: 'baseline', justifyContent: 'space-between', padding: `18px ${T.space.cardPadding}` },
  foot: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', padding: `14px ${T.space.cardPadding}`, borderTop: `1px solid ${T.color.divider}` },
});

type Message = { intent: 'success' | 'error'; text: string };

export function CriteriaReview({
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
  const [versions, setVersions] = useState<CriteriaVersionRow[] | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<CriterionDetail[] | null>(null);
  // The JD the criteria came from, for the protected-ground wording check (fixed rules, not the AI).
  const [jd, setJd] = useState<{ id: string; text: string | null } | null>(null);
  const [leaveOut, setLeaveOut] = useState<Set<string>>(new Set());
  // The version and criteria the ticks were last set for: a reload of the same version keeps the person's ticks.
  const ticked = useRef<{ versionId: string; ids: Set<string> } | null>(null);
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
        // Saving an edit, changing a type or adding a criterion reloads this version. The ticks are not saved until
        // the lock, so they are kept here; only a criterion not seen before takes its default.
        const seen = ticked.current?.versionId === version.id ? ticked.current.ids : null;
        ticked.current = { versionId: version.id, ids: new Set(rows.map((r) => r.id)) };
        const defaults = defaultLeaveOut(rows);
        setLeaveOut((current) => {
          if (!canDecide(version.status)) return new Set();
          if (!seen) return defaults;
          return new Set(rows.filter((r) => (seen.has(r.id) ? current.has(r.id) : defaults.has(r.id))).map((r) => r.id));
        });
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
          {onBack && <BackLink to="Brief" onClick={onBack} />}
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
  const automatic = lockedAutomatically(version);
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

  // A locked version is never edited (ADR 0020): reopening gives the person the next version to change and lock.
  const onReopen = async () => {
    setBusy(true);
    try {
      const text = await reopen(data, { criteriaVersionId: version.id, rowVersion: version.rowVersion, actorId });
      setMessage({ intent: 'success', text: text || 'The criteria are reopened as the next version, ready to edit and lock.' });
      setVersionId(null);
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const onType = async (c: CriterionDetail, mustHave: boolean) => {
    setBusy(true);
    try {
      await saveCriterion(data, c, { text: c.text, mustHave, definition: c.definition ?? '', evidenceRule: c.evidenceRule ?? '' });
      setMessage({ intent: 'success', text: `Criterion ${c.ordinal} is now ${mustHave ? 'a must-have' : 'a nice-to-have'}.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        {onBack && <BackLink to="Brief" onClick={onBack} />}
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {open && criteria && (
          <NextStepBanner
            label="Step 2 · review and lock"
            title={`The AI extracted ${plural(criteria.length, 'criterion', 'criteria')} from the job description. Lock the ones screening should use.`}
            detail={`Once locked, the AI match, the recruiter screen and the interviews all use exactly this list. ${keeping} of ${criteria.length} criteria go into the lock${leftOutNames.length > 0 ? `; ${leftOutNames.length} left out` : ''}.${findings.length > 0 ? ` ${findings.length} JD lines use protected-ground wording; see below.` : ''}`}
          >
            <ActionButton
              onClick={() => {
                setDialogError(null);
                setDeciding('RequestChanges');
              }}
              disabled={busy}
            >
              Request changes
            </ActionButton>
            <ActionButton
              appearance="primary"
              onClick={() => {
                setDialogError(null);
                setDeciding('LockCriteria');
              }}
              disabled={busy || keeping === 0}
              aria-label="Lock criteria"
            >
              Lock {plural(keeping, 'criterion', 'criteria')}
            </ActionButton>
          </NextStepBanner>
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
          decided={version.lockedAt ? `Locked ${automatic ? 'automatically ' : ''}${formatTime(version.lockedAt)}` : null}
          promptVersion={version.promptVersion}
          model={version.model}
        />
        {canReopen(versions, version.id) && (
          <Callout
            tone="info"
            title={automatic ? 'These criteria were locked automatically' : 'These criteria are locked'}
            action={
              <ActionButton disabled={busy} onClick={() => void onReopen()}>
                Reopen criteria
              </ActionButton>
            }
          >
            {automatic ? 'No person reviewed them: the AI drafted them and anything it flagged was left out. ' : ''}A locked version is never edited. Reopen to get an editable copy as
            v{version.version + 1}, change what you need, and lock it yourself. Candidates already matched keep their results until matching runs again.
          </Callout>
        )}
        {version.status === 'Draft' && version.id === versions[0]?.id && (
          <Callout tone="info" title="Changes were requested on this version">
            Use Extract criteria on the Brief to draft a new version from the job description for the hiring manager to lock.
          </Callout>
        )}
        {!criteria ? (
          <Spinner label="Loading criteria" />
        ) : (
          <section className={page.card} aria-label="Criteria">
            <div className={styles.head}>
              <h2 className={page.h2}>Criteria</h2>
              <span className={page.muted}>{open ? 'Untick a criterion to leave it out. Each one needs an evidence rule a person could check.' : 'What the lock kept, and what it left out.'}</span>
            </div>
            {criteria.map((c) => (
              <CriterionCard
                key={c.id}
                criterion={c}
                editable={editable}
                deciding={open}
                leftOut={leaveOut.has(c.id)}
                busy={busy}
                onToggle={(include) =>
                  setLeaveOut((current) => {
                    const next = new Set(current);
                    if (include) next.delete(c.id);
                    else next.add(c.id);
                    return next;
                  })
                }
                onType={(mustHave) => void onType(c, mustHave)}
                onEdit={() => {
                  setDialogError(null);
                  setEditing(c);
                }}
              />
            ))}
            <div className={styles.foot}>
              {editable ? (
                <ActionButton
                  onClick={() => {
                    setDialogError(null);
                    setEditing('new');
                  }}
                >
                  Add a criterion
                </ActionButton>
              ) : (
                <span />
              )}
              <span className={page.muted}>Protected-ground wording is found by fixed rules, not the AI · Ontario Human Rights Code</span>
            </div>
          </section>
        )}
        {criteria && findings.length > 0 && <BiasPanel findings={findings} covered={(f) => coveredBy(f, flaggedQuotes)} />}
      </div>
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
