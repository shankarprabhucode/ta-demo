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
  Field,
  MessageBar,
  MessageBarBody,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import {
  Checkmark16Regular,
  DataBarVertical24Regular,
  Database16Regular,
  Diamond20Regular,
  Lightbulb20Regular,
  Money20Regular,
  PeopleCommunity20Regular,
  ShieldLock20Regular,
  Warning16Regular,
} from '@fluentui/react-icons';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { formatTime } from '../components/home/format';
import { DecisionBar, SectionCard, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { BriefContent, BriefVersionRow, TaOsData } from '../data/types';
import { acknowledgeBrief, canAcknowledge, findingGroups, formatValue } from '../domain/market';

const useStyles = makeStyles({
  query: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'flex-start', padding: tokens.spacingHorizontalL },
  queryIcon: {
    flexShrink: 0,
    width: '36px',
    height: '36px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorPaletteGreenBackground1,
    color: tokens.colorPaletteGreenForeground1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
  },
  queryText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  groups: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  findings: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  finding: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalM} 0`,
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
    ':first-child': { borderTop: 'none', paddingTop: 0 },
  },
  head: { display: 'flex', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, alignItems: 'start' },
  source: { display: 'flex', alignItems: 'flex-start', gap: tokens.spacingHorizontalXS, color: tokens.colorNeutralForeground2 },
  sourceIcon: { flexShrink: 0, marginTop: '1px', color: tokens.colorNeutralForeground3 },
  warn: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXXS, color: tokens.colorPaletteMarigoldForeground2 },
});

const CATEGORY_ICON: Record<string, ReactElement> = {
  Availability: <PeopleCommunity20Regular />,
  Pay: <Money20Regular />,
  'Scarce skills': <Diamond20Regular />,
};

const CONFIDENCE_COLOR = { High: 'success', Medium: 'warning', Low: 'danger' } as const;

type Message = { intent: 'success' | 'error'; text: string };

export function MarketBrief({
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
  const [briefs, setBriefs] = useState<BriefVersionRow[] | null>(null);
  const [briefId, setBriefId] = useState<string | null>(null);
  const [content, setContent] = useState<BriefContent | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .listBriefs(requisitionId)
      .then((rows) => {
        if (cancelled) return;
        setBriefs(rows);
        setBriefId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  const brief = briefs?.find((b) => b.id === briefId) ?? null;

  useEffect(() => {
    if (!brief) return;
    let cancelled = false;
    data
      .loadBrief(brief)
      .then((c) => !cancelled && setContent(c))
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, brief]);

  const groups = useMemo(() => (content ? findingGroups(content) : []), [content]);

  if (!briefs) return <Spinner className={page.root} label="Loading market brief" />;
  if (!brief) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <Body1>No market brief yet. Use Build market brief on Home once the criteria are proposed or locked.</Body1>
        </div>
      </div>
    );
  }

  const open = canAcknowledge(brief.status);

  const onAcknowledge = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await acknowledgeBrief(data, { briefId: brief.id, rowVersion: brief.rowVersion, comment, actorId });
      setConfirming(false);
      setMessage({ intent: 'success', text: `Market brief v${brief.version} acknowledged.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setConfirming(false);
      setMessage({ intent: 'error', text: errorText(e) });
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
          icon={<DataBarVertical24Regular />}
          title="Market brief"
          label="Market brief version"
          value={`Market brief v${brief.version}`}
          selected={brief.id}
          options={briefs.map((b) => ({ id: b.id, text: `Market brief v${b.version}`, detail: `Market brief v${b.version} (${b.status ?? 'no status'})` }))}
          onSelect={setBriefId}
          status={brief.status}
          open={open}
          decided={
            brief.acknowledgedAt ? `Acknowledged ${formatTime(brief.acknowledgedAt)}${brief.acknowledgedBy ? ` by ${brief.acknowledgedBy}` : ''}` : null
          }
          promptVersion={brief.promptVersion}
          model={brief.model}
        />
        {brief.status === 'Draft' && brief.id === briefs[0]?.id && (
          <MessageBar intent="info">
            <MessageBarBody>This brief is still a draft. Use Build market brief on Home to propose a new version.</MessageBarBody>
          </MessageBar>
        )}
        <section className={mergeClasses(page.card, styles.query)} aria-label="What was sent">
          <span className={styles.queryIcon} aria-hidden>
            <ShieldLock20Regular />
          </span>
          <div className={styles.queryText}>
            <Text weight="semibold">What was sent</Text>
            <Body1>{brief.querySummary || 'No query recorded on this brief.'}</Body1>
            <Caption1 className={page.muted}>
              Role, level, location and criterion names only. No candidate or employee data. Grounded on the synthetic market dataset
              (phase 1). Advisory: it informs pay and sourcing conversations and decides nothing about candidates.
            </Caption1>
          </div>
        </section>
        {!content ? (
          <Spinner label="Loading findings" />
        ) : groups.length === 0 ? (
          <Body1 className={page.muted}>No findings in this brief.</Body1>
        ) : (
          <div className={styles.groups}>
            {groups.map((g) => (
              <SectionCard key={g.category} title={g.category} icon={CATEGORY_ICON[g.category] ?? <Lightbulb20Regular />}>
                <ul className={styles.findings}>
                  {g.findings.map((f) => (
                    <li key={f.id} className={styles.finding}>
                      <div className={styles.head}>
                        <Body1>{f.text}</Body1>
                        {f.confidence && (
                          <Badge appearance="tint" color={CONFIDENCE_COLOR[f.confidence]}>
                            {f.confidence} confidence
                          </Badge>
                        )}
                      </div>
                      {f.source ? (
                        <Caption1 className={styles.source}>
                          <Database16Regular className={styles.sourceIcon} aria-hidden />
                          <span>
                            Source: {f.source.sourceName ?? 'Market dataset'} · {f.source.name} · {f.source.metric}: {formatValue(f.source)}
                            {f.source.asOf ? ` · as of ${f.source.asOf}` : ''}
                          </span>
                        </Caption1>
                      ) : (
                        <Caption1 className={styles.warn}>
                          <Warning16Regular aria-hidden /> The cited data point was not found; treat this finding with care.
                        </Caption1>
                      )}
                      {f.citation && <Caption1 className={page.muted}>Citation: {f.citation}</Caption1>}
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ))}
          </div>
        )}
      </div>
      {open && (
        <DecisionBar text="Read the findings and their sources, then acknowledge the brief.">
          <Button appearance="primary" icon={<Checkmark16Regular />} disabled={busy} onClick={() => setConfirming(true)}>
            Acknowledge
          </Button>
        </DecisionBar>
      )}
      {confirming && (
        <Dialog open onOpenChange={(_, d) => !d.open && setConfirming(false)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Acknowledge market brief v{brief.version}</DialogTitle>
              <DialogContent>
                <Body1>Records that you have read this brief. It stays advisory.</Body1>
                <Field label="Comment">
                  <Textarea value={comment} maxLength={2000} onChange={(_, d) => setComment(d.value)} />
                </Field>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void onAcknowledge()}>
                  Acknowledge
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
