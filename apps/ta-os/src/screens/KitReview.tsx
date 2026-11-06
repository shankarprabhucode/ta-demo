import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Badge,
  Body1,
  Button,
  Caption1,
  Dropdown,
  MessageBar,
  MessageBarBody,
  Option,
  Spinner,
  Subtitle1,
  Subtitle2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import { KitDecisionDialog, KitEditDialog, QuestionCard } from '../components/kit/KitParts';
import type { KitContent, KitDecision, KitQuestionEdit, KitQuestionRow, KitVersionRow, TaOsData } from '../data/types';
import { canDecideKit, canEditKit, decideKit, probeGroups, questionGroups, saveKitQuestion } from '../domain/kit';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  muted: { color: tokens.colorNeutralForeground3 },
  page: { maxWidth: '1100px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  groupHead: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center' },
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

export function KitReview({
  data,
  requisitionId,
  actorId,
  reloadKey,
  onOpenCriteria,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  onOpenCriteria: () => void;
}) {
  const styles = useStyles();
  const [kits, setKits] = useState<KitVersionRow[] | null>(null);
  const [kitId, setKitId] = useState<string | null>(null);
  const [content, setContent] = useState<KitContent | null>(null);
  const [editing, setEditing] = useState<KitQuestionRow | null>(null);
  const [deciding, setDeciding] = useState<KitDecision | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .listKits(requisitionId)
      .then((rows) => {
        if (cancelled) return;
        setKits(rows);
        setKitId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const kit = kits?.find((k) => k.id === kitId) ?? null;

  useEffect(() => {
    if (!kit) return;
    let cancelled = false;
    data
      .loadKit(requisitionId, kit)
      .then((c) => !cancelled && setContent(c))
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, kit]);

  const groups = useMemo(() => (content ? questionGroups(content) : []), [content]);
  const probes = useMemo(() => (content ? probeGroups(content) : []), [content]);

  if (!kits) return <Spinner className={styles.root} label="Loading interview kit" />;
  if (!kit) {
    return (
      <div className={styles.root}>
        <Body1>No interview kit yet. Use Build interview kit on Home once candidates are in Interview.</Body1>
      </div>
    );
  }

  const editable = canEditKit(kit.status);
  const open = canDecideKit(kit.status);

  const onSave = async (edit: KitQuestionEdit) => {
    if (!editing) return;
    setBusy(true);
    setDialogError(null);
    try {
      await saveKitQuestion(data, editing, edit);
      setEditing(null);
      setMessage({ intent: 'success', text: 'Question saved.' });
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
      await decideKit(data, { kitId: kit.id, rowVersion: kit.rowVersion, decision: deciding, comment, actorId });
      setMessage({
        intent: 'success',
        text: deciding === 'Publish' ? `Interview kit v${kit.version} published.` : `Changes requested; interview kit v${kit.version} is back to Draft.`,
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
          aria-label="Interview kit version"
          value={`Interview kit v${kit.version}`}
          selectedOptions={[kit.id]}
          onOptionSelect={(_, d) => d.optionValue && setKitId(d.optionValue)}
        >
          {kits.map((k) => (
            <Option key={k.id} value={k.id} text={`Interview kit v${k.version}`}>
              {`Interview kit v${k.version} (${k.status ?? 'no status'})`}
            </Option>
          ))}
        </Dropdown>
        <Badge appearance="filled" color={open ? 'warning' : 'informative'}>
          {kit.status ?? 'No status'}
        </Badge>
        <Caption1 className={styles.muted}>
          {kit.publishedAt
            ? `Published ${formatTime(kit.publishedAt)}${kit.publishedBy ? ` by ${kit.publishedBy}` : ''} · `
            : ''}
          {[kit.promptVersion, kit.model].filter(Boolean).join(' · ')}
        </Caption1>
        <Button appearance="transparent" size="small" onClick={onOpenCriteria}>
          Built from the locked criteria
        </Button>
      </div>
      {kit.status === 'Draft' && kit.id === kits[0]?.id && (
        <MessageBar intent="info">
          <MessageBarBody>
            Changes were requested on this kit. Use Build interview kit on Home to make a new version to review and publish.
          </MessageBarBody>
        </MessageBar>
      )}
      {!content ? (
        <Spinner label="Loading questions" />
      ) : (
        <div className={styles.page}>
          <section aria-label="Questions" className={styles.group}>
            <Subtitle1>Questions</Subtitle1>
            {groups.length === 0 && <Body1 className={styles.muted}>No questions in this kit.</Body1>}
            {groups.map((g) => (
              <div key={g.criterionId ?? 'other'} className={styles.group}>
                <div className={styles.groupHead}>
                  <Subtitle2>{g.criterion}</Subtitle2>
                  {g.criterionId && (
                    <Badge appearance="tint" color={g.mustHave ? 'brand' : 'subtle'} size="small">
                      {g.mustHave ? 'Must have' : 'Nice to have'}
                    </Badge>
                  )}
                </div>
                {g.questions.map((question, i) => (
                  <QuestionCard
                    key={question.id}
                    question={question}
                    label={`Question ${i + 1} on ${g.criterion}`}
                    editable={editable}
                    onEdit={() => {
                      setDialogError(null);
                      setEditing(question);
                    }}
                  />
                ))}
              </div>
            ))}
          </section>
          <section aria-label="Probes" className={styles.group}>
            <Subtitle1>Probes per candidate</Subtitle1>
            <Caption1 className={styles.muted}>Follow-up questions for the evidence gaps screening found. Open a candidate to see them.</Caption1>
            {probes.length === 0 ? (
              <Body1 className={styles.muted}>No probes in this kit.</Body1>
            ) : (
              <Accordion multiple collapsible>
                {probes.map((p) => (
                  <AccordionItem key={p.candidateId} value={p.candidateId}>
                    <AccordionHeader>
                      {p.code} · {p.probes.length} {p.probes.length === 1 ? 'probe' : 'probes'}
                    </AccordionHeader>
                    <AccordionPanel className={styles.group}>
                      {p.probes.map((probe, i) => (
                        <QuestionCard
                          key={probe.id}
                          question={probe}
                          label={`Probe ${i + 1} for ${p.code}`}
                          note={`${probe.criterion}${probe.gapReason ? `: ${probe.gapReason}` : ''}`}
                          editable={editable}
                          onEdit={() => {
                            setDialogError(null);
                            setEditing(probe);
                          }}
                        />
                      ))}
                    </AccordionPanel>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </section>
        </div>
      )}
      {open && (
        <div className={styles.footer}>
          <Body1>Review the questions and rubrics, then publish so interviewers can use them.</Body1>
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
              setDeciding('Publish');
            }}
          >
            Publish kit
          </Button>
        </div>
      )}
      {editing && <KitEditDialog question={editing} busy={busy} error={dialogError} onSave={(e) => void onSave(e)} onCancel={() => setEditing(null)} />}
      {deciding && (
        <KitDecisionDialog
          decision={deciding}
          version={kit.version}
          busy={busy}
          error={dialogError}
          onConfirm={(c) => void onDecide(c)}
          onCancel={() => setDeciding(null)}
        />
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
