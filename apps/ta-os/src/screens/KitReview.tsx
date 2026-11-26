import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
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
  MessageBar,
  MessageBarBody,
  Spinner,
  Subtitle2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, Briefcase24Regular, ChatHelp20Regular, PersonQuestionMark20Regular, ShieldCheckmark16Regular } from '@fluentui/react-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatWhen as formatTime } from '../domain/format';
import { DecisionBar, SectionCard, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { StatusBanner } from '../components/ui/Parts';
import { KitDecisionDialog, KitEditDialog, QuestionCard } from '../components/kit/KitParts';
import { StartAiStep } from '../components/page/StartAiStep';
import type { InterviewLevel, InterviewRow, KitContent, KitDecision, KitQuestionEdit, KitQuestionRow, KitVersionRow, TaOsData, HomeData } from '../data/types';
import { LevelsPanel } from '../components/kit/LevelsPanel';
import { addKitQuestion, canDecideKit, canEditKit, decideKit, probeGroups, questionGroups, removeKitQuestion, saveKitQuestion } from '../domain/kit';

const useStyles = makeStyles({
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  criterion: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, paddingTop: tokens.spacingVerticalM, borderTop: `1px solid ${tokens.colorNeutralStroke3}`, ':first-of-type': { borderTop: 'none', paddingTop: 0 } },
  groupHead: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center' },
  add: { alignSelf: 'flex-start' },
  probes: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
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
  const page = usePage();
  const [kits, setKits] = useState<KitVersionRow[] | null>(null);
  const [kitId, setKitId] = useState<string | null>(null);
  const [content, setContent] = useState<KitContent | null>(null);
  // A question being edited, or the criterion a new one is being added on.
  const [editing, setEditing] = useState<KitQuestionRow | { criterionId: string; criterion: string } | null>(null);
  const [deleting, setDeleting] = useState<{ question: KitQuestionRow; label: string } | null>(null);
  const [deciding, setDeciding] = useState<KitDecision | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
  const [cards, setCards] = useState<HomeData['cards']>([]);
  const [levels, setLevels] = useState<InterviewLevel[]>([]);
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    // The interview levels are the requisition's, not a kit version's: planned and edited on any version.
    Promise.all([data.listLevels(requisitionId), data.listInterviews(requisitionId)])
      .then(([l, v]) => {
        if (cancelled) return;
        setLevels(l);
        setInterviews(v);
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    // Scorecards still pending on an older kit, for the version warning.
    data
      .loadHome(requisitionId)
      .then((h) => !cancelled && setCards(h.cards))
      .catch(() => undefined);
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

  if (!kits) return <Spinner className={page.root} label="Loading interview kit" />;
  if (!kit) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <LevelsPanel data={data} requisitionId={requisitionId} levels={levels} interviews={interviews} onChanged={reload} />
          <StartAiStep
            data={data}
            requisitionId={requisitionId}
            action="Build interview kit"
            title="Interview questions (optional)"
            text="Interviews do not need these: an interviewer recommends Move ahead, Hold or Reject and writes feedback. If you want them, the AI drafts questions with a rating guide for each locked criterion, and probes for each candidate's evidence gaps; the recruiter edits and publishes them, and interviewers see them as guidance."
            onDone={reload}
          />
        </div>
      </div>
    );
  }

  const newest = kits.filter((k) => k.status === 'Published').sort((a, b) => b.version - a.version)[0] ?? null;
  const onOlder = newest ? cards.filter((c) => !c.submitted && c.kitVersion !== null && c.kitVersion < newest.version) : [];
  const editable = canEditKit(kit.status);
  const open = canDecideKit(kit.status);

  const onSave = async (edit: KitQuestionEdit) => {
    if (!editing) return;
    setBusy(true);
    setDialogError(null);
    try {
      if ('id' in editing) {
        await saveKitQuestion(data, editing, edit);
        setMessage({ intent: 'success', text: 'Question saved.' });
      } else {
        await addKitQuestion(data, requisitionId, kit, content!, editing.criterionId, edit);
        setMessage({ intent: 'success', text: `Question added on “${editing.criterion}”.` });
      }
      setEditing(null);
      setLoads((n) => n + 1);
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    setDialogError(null);
    try {
      await removeKitQuestion(data, kit, deleting.question);
      setMessage({ intent: 'success', text: `${deleting.question.kind === 'Probe' ? 'Probe' : 'Question'} deleted.` });
      setDeleting(null);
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
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        <LevelsPanel
          data={data}
          requisitionId={requisitionId}
          levels={levels}
          interviews={interviews}
          onChanged={(text) => {
            setMessage({ intent: 'success', text });
            setLoads((n) => n + 1);
          }}
        />
        <VersionHeader
          icon={<Briefcase24Regular />}
          title="Interview questions (optional)"
          label="Interview kit version"
          value={`Interview kit v${kit.version}`}
          selected={kit.id}
          options={kits.map((k) => ({ id: k.id, text: `Interview kit v${k.version}`, detail: `Interview kit v${k.version} (${k.status ?? 'no status'})` }))}
          onSelect={setKitId}
          status={kit.status}
          open={open}
          decided={kit.publishedAt ? `Published ${formatTime(kit.publishedAt)}${kit.publishedBy ? ` by ${kit.publishedBy}` : ''}` : null}
          promptVersion={kit.promptVersion}
          model={kit.model}
          actions={
            <Button appearance="outline" icon={<ShieldCheckmark16Regular />} onClick={onOpenCriteria}>
              Built from the locked criteria
            </Button>
          }
        />
        {newest && onOlder.length > 0 && (
          <StatusBanner tone="waiting" lead={`${onOlder.length} pending ${onOlder.length === 1 ? 'scorecard is' : 'scorecards are'} on an older kit.`}>
            Kit v{newest.version} is published, but {onOlder.length === 1 ? 'one interviewer is' : 'some interviewers are'} still on v
            {Math.min(...onOlder.map((c) => c.kitVersion!))}. Ratings will compare two rubrics; the Ratings tab flags each one.
          </StatusBanner>
        )}
        {kit.status === 'Draft' && kit.id === kits[0]?.id && (
          <MessageBar intent="info">
            <MessageBarBody>
              Changes were requested on this kit. Use Build interview kit on Overview to make a new version to review and publish.
            </MessageBarBody>
          </MessageBar>
        )}
        {!content ? (
          <Spinner label="Loading questions" />
        ) : (
          <>
            <SectionCard title="Questions" icon={<ChatHelp20Regular />} aside={<Caption1 className={page.muted}>By criterion, each with a four-level rubric</Caption1>}>
              {groups.length === 0 && <Body1 className={page.muted}>No questions in this kit.</Body1>}
              {groups.map((g) => (
                <div key={g.criterionId ?? 'other'} className={styles.criterion}>
                  <div className={styles.groupHead}>
                    <Subtitle2>{g.criterion}</Subtitle2>
                    {g.criterionId && (
                      <Badge appearance="tint" color={g.mustHave ? 'brand' : 'informative'} size="small">
                        {g.mustHave ? 'Must have' : 'Nice to have'}
                      </Badge>
                    )}
                  </div>
                  {g.questions.map((question, i) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      label={`Question ${i + 1} on ${g.criterion}`}
                      level={levels.length ? (levels.find((l) => l.id === question.levelId)?.name ?? null) : undefined}
                      editable={editable}
                      onEdit={() => {
                        setDialogError(null);
                        setEditing(question);
                      }}
                      onDelete={() => {
                        setDialogError(null);
                        setDeleting({ question, label: `Question ${i + 1} on ${g.criterion}` });
                      }}
                    />
                  ))}
                  {editable && g.criterionId && (
                    <Button
                      className={styles.add}
                      size="small"
                      icon={<Add16Regular />}
                      aria-label={`Add question on ${g.criterion}`}
                      onClick={() => {
                        setDialogError(null);
                        setEditing({ criterionId: g.criterionId!, criterion: g.criterion });
                      }}
                    >
                      Add question
                    </Button>
                  )}
                </div>
              ))}
            </SectionCard>
            <SectionCard title="Probes per candidate" label="Probes" icon={<PersonQuestionMark20Regular />}>
              <Caption1 className={page.muted}>Follow-up questions for the evidence gaps screening found. Open a candidate to see them.</Caption1>
              {probes.length === 0 ? (
                <Body1 className={page.muted}>No probes in this kit.</Body1>
              ) : (
                <Accordion multiple collapsible>
                  {probes.map((p) => (
                    <AccordionItem key={p.applicationId} value={p.applicationId}>
                      <AccordionHeader>
                        {p.code} · {p.probes.length} {p.probes.length === 1 ? 'probe' : 'probes'}
                      </AccordionHeader>
                      <AccordionPanel className={styles.probes}>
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
                            onDelete={() => {
                              setDialogError(null);
                              setDeleting({ question: probe, label: `Probe ${i + 1} for ${p.code}` });
                            }}
                          />
                        ))}
                      </AccordionPanel>
                    </AccordionItem>
                  ))}
                </Accordion>
              )}
            </SectionCard>
          </>
        )}
      </div>
      {open && (
        <DecisionBar text="The recruiter fills in the kit: edit the questions and rubrics, assign each question to a level, then publish so interviewers can use it.">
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
        </DecisionBar>
      )}
      {editing && (
        <KitEditDialog
          question={'id' in editing ? editing : null}
          criterion={'id' in editing ? undefined : editing.criterion}
          levels={[...levels].sort((a, b) => a.ordinal - b.ordinal)}
          busy={busy}
          error={dialogError}
          onSave={(e) => void onSave(e)}
          onCancel={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Dialog open onOpenChange={(_, d) => !d.open && setDeleting(null)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Delete {deleting.question.kind === 'Probe' ? 'probe' : 'question'}?</DialogTitle>
              <DialogContent>
                <Body1>
                  {deleting.label}: “{deleting.question.text}” and its rubric are removed from interview kit v{kit.version}. Interviewers will not see it once
                  the kit is published.
                </Body1>
                {dialogError && <Body1 role="alert">{dialogError}</Body1>}
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setDeleting(null)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void onDelete()}>
                  Delete
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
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
