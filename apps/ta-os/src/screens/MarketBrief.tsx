import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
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
  Subtitle1,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Warning16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import type { BriefContent, BriefVersionRow, TaOsData } from '../data/types';
import { acknowledgeBrief, canAcknowledge, findingGroups, formatValue } from '../domain/market';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  page: { maxWidth: '1000px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  query: {
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground2,
    borderLeft: `3px solid ${tokens.colorBrandStroke1}`,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
  },
  group: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  finding: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  head: { display: 'flex', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, alignItems: 'start' },
  source: { color: tokens.colorNeutralForeground2 },
  warn: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXXS, color: tokens.colorPaletteMarigoldForeground2 },
  muted: { color: tokens.colorNeutralForeground3 },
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

  if (!briefs) return <Spinner className={styles.root} label="Loading market brief" />;
  if (!brief) {
    return (
      <div className={styles.root}>
        <Body1>No market brief yet. Use Build market brief on Home once the criteria are proposed or locked.</Body1>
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
    <div className={styles.root}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.bar}>
        <Dropdown
          aria-label="Market brief version"
          value={`Market brief v${brief.version}`}
          selectedOptions={[brief.id]}
          onOptionSelect={(_, d) => d.optionValue && setBriefId(d.optionValue)}
        >
          {briefs.map((b) => (
            <Option key={b.id} value={b.id} text={`Market brief v${b.version}`}>
              {`Market brief v${b.version} (${b.status ?? 'no status'})`}
            </Option>
          ))}
        </Dropdown>
        <Badge appearance="filled" color={open ? 'warning' : 'informative'}>
          {brief.status ?? 'No status'}
        </Badge>
        <Caption1 className={styles.muted}>
          {brief.acknowledgedAt
            ? `Acknowledged ${formatTime(brief.acknowledgedAt)}${brief.acknowledgedBy ? ` by ${brief.acknowledgedBy}` : ''} · `
            : ''}
          {[brief.promptVersion, brief.model].filter(Boolean).join(' · ')}
        </Caption1>
      </div>
      {brief.status === 'Draft' && brief.id === briefs[0]?.id && (
        <MessageBar intent="info">
          <MessageBarBody>This brief is still a draft. Use Build market brief on Home to propose a new version.</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.page}>
        <section className={styles.query} aria-label="What was sent">
          <Text weight="semibold">What was sent</Text>
          <Body1>{brief.querySummary || 'No query recorded on this brief.'}</Body1>
          <Caption1 className={styles.muted}>
            Role, level, location and criterion names only. No candidate or employee data. Grounded on the synthetic market dataset
            (phase 1). Advisory: it informs pay and sourcing conversations and decides nothing about candidates.
          </Caption1>
        </section>
        {!content ? (
          <Spinner label="Loading findings" />
        ) : groups.length === 0 ? (
          <Body1 className={styles.muted}>No findings in this brief.</Body1>
        ) : (
          groups.map((g) => (
            <section key={g.category} className={styles.group} aria-label={g.category}>
              <Subtitle1>{g.category}</Subtitle1>
              {g.findings.map((f) => (
                <Card key={f.id} size="small" className={styles.finding}>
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
                      Source: {f.source.sourceName ?? 'Market dataset'} · {f.source.name} · {f.source.metric}: {formatValue(f.source)}
                      {f.source.asOf ? ` · as of ${f.source.asOf}` : ''}
                    </Caption1>
                  ) : (
                    <Caption1 className={styles.warn}>
                      <Warning16Regular aria-hidden /> The cited data point was not found; treat this finding with care.
                    </Caption1>
                  )}
                  {f.citation && <Caption1 className={styles.muted}>Citation: {f.citation}</Caption1>}
                </Card>
              ))}
            </section>
          ))
        )}
      </div>
      {open && (
        <div className={styles.footer}>
          <Body1>Read the findings and their sources, then acknowledge the brief.</Body1>
          <span className={styles.spacer} />
          <Button appearance="primary" disabled={busy} onClick={() => setConfirming(true)}>
            Acknowledge
          </Button>
        </div>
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
