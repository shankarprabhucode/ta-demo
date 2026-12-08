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
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import {
  ArrowClockwise16Regular,
  DataBarVertical24Regular,
  Globe20Regular,
  ShieldLock20Regular,
} from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import { formatDay, formatWhen as formatTime, plural } from '../domain/format';
import { figureLabel } from '../domain/brief';
import { Button as ActionButton } from '../components/ui/Button';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { BackLink } from '../components/ui/PageHead';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { SectionCard, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { BriefContent, BriefVersionRow, TaOsData } from '../data/types';
import { acknowledgeBrief, canAcknowledge, formatValue, SAMPLE_NOTE, isSampleResearch } from '../domain/market';

const useStyles = makeStyles({
  inputs: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap', padding: '12px 20px' },
  inputsIcon: { color: C.met.text, display: 'flex' },
  pre: { margin: 0, padding: '12px 20px', borderTop: `1px solid ${C.divider}`, whiteSpace: 'pre-wrap', fontFamily: 'Consolas, Menlo, monospace', fontSize: '12px', color: C.muted },
  groups: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '20px', alignItems: 'start' },
  findings: { listStyleType: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' },
  finding: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    padding: '12px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none', paddingTop: 0 },
  },
  head: { display: 'flex', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, alignItems: 'start' },
  source: { display: 'flex', alignItems: 'flex-start', gap: '4px', color: C.muted },
  sourceIcon: { flexShrink: 0, marginTop: '1px' },
  flags: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
  muted: { color: C.muted },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', color: C.link, cursor: 'pointer', marginLeft: 'auto', ':hover': { textDecoration: 'underline' } },
  fetchLine: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '8px 10px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '10px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  figure: { fontWeight: tokens.fontWeightSemibold, whiteSpace: 'nowrap' },
  quote: { display: 'block', color: C.muted, marginTop: '2px', maxWidth: '520px' },
  sourceLink: { color: C.link, ':hover': { textDecoration: 'underline' } },
  reasons: { margin: 0, paddingLeft: '18px', color: C.muted, fontSize: '13px' },
});

type Message = { intent: 'success' | 'error'; text: string };

export function MarketBrief({
  data,
  requisitionId,
  requisitionCode,
  actorId,
  reloadKey,
  onChanged,
  onBack,
}: {
  data: TaOsData;
  requisitionId: string;
  requisitionCode: string | null;
  actorId: string | null;
  reloadKey: number;
  /** Told after a change succeeds. */
  onChanged?: () => void;
  /** Back to the Brief, where this step is opened from. */
  onBack?: () => void;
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
  useEffect(() => {
    if (message?.intent === 'success') onChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a new success message appears
  }, [message]);
  const [loads, setLoads] = useState(0);
  const [showInputs, setShowInputs] = useState(false);
  const [showDropped, setShowDropped] = useState(false);
  const [askingTeams, setAskingTeams] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [now] = useState(() => Date.now());

  // Refetch is Fetch market data (ADR 0008): a Copilot Studio workflow asks the GTAOS assistant to search the web and
  // saves its answer; Build market brief then checks every figure and writes the new brief version. Asking the
  // assistant in Teams does the same, and is the way when the workflow is not set up.
  const ask = `Fetch market data for ${requisitionCode ?? 'this requisition'}`;
  const refetch = async () => {
    setFetching(true);
    setMessage(null);
    try {
      await data.requestAction(requisitionId, 'Fetch market data');
      setMessage({
        intent: 'success',
        text: 'Market research started. The new brief appears here in a few minutes, once every figure is checked against its source.',
      });
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setFetching(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ask);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const refetchButton = (label: string) => (
    <span className={styles.fetchLine}>
      <Button appearance="secondary" icon={<ArrowClockwise16Regular />} disabled={fetching} onClick={() => void refetch()}>
        {label}
      </Button>
      <button type="button" className={styles.link} onClick={() => (setAskingTeams((v) => !v), setCopied(false))}>
        Or ask in Teams
      </button>
    </span>
  );
  const teamsPanel = askingTeams && (
    <MessageBar intent="info">
      <MessageBarBody>
        <Text weight="semibold">Or ask the GTAOS assistant in Teams:</Text> <code>{ask}</code>{' '}
        <Button size="small" appearance="transparent" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <div>
          It searches the web and saves what it finds. GTAOS then checks every figure against its source, and the new brief version appears here in
          a few minutes.
        </div>
      </MessageBarBody>
    </MessageBar>
  );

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

  if (!briefs) return <Spinner className={page.root} label="Loading market brief" />;
  if (!brief) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          {onBack && <BackLink to="Brief" onClick={onBack} />}
          {message && (
            <MessageBar intent={message.intent}>
              <MessageBarBody>{message.text}</MessageBarBody>
            </MessageBar>
          )}
          <Body1>
            No market research yet. The GTAOS assistant in Teams searches the web for this role&apos;s pay, demand and skills; GTAOS checks each figure
            against its source and writes a brief from them. Best once the criteria are proposed or locked, so the skills are known.
          </Body1>
          <div>{refetchButton('Fetch market data')}</div>
          {teamsPanel}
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
      setMessage({ intent: 'success', text: `Market research v${brief.version} acknowledged.` });
      setLoads((n) => n + 1);
    } catch (e) {
      setConfirming(false);
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  // A figure older than 90 days is marked: refetch before relying on it.
  const stale = (asOf: string | null) => !!asOf && now - new Date(asOf).getTime() > 90 * 24 * 3600 * 1000;
  const staleCount = content?.dataPoints.filter((d) => stale(d.asOf)).length ?? 0;
  const levels = [...new Set((content?.findings ?? []).map((f) => f.confidence).filter(Boolean))];
  // Sample research (ADR 0023): figures a prompt wrote where the assistant cannot search the web. Said wherever they show.
  const sample = isSampleResearch(content?.fetch?.source);

  return (
    <div className={page.root}>
      <div className={page.page}>
        {onBack && <BackLink to="Brief" onClick={onBack} />}
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {sample && (
          <MessageBar intent="warning">
            <MessageBarBody>
              <Text weight="semibold">{SAMPLE_NOTE}.</Text> The figures below were written by AI for a demonstration where live web research is not available. Their sources
              are placeholders. Do not use them for a pay decision.
            </MessageBarBody>
          </MessageBar>
        )}
        {open && (
          <NextStepBanner
            label="Step 3 · read and acknowledge"
            title={sample ? 'The AI wrote sample market figures for this role. They are not real, and decide nothing about candidates.' : 'The AI researched the market for this role. It is advisory and decides nothing about candidates.'}
            detail={
              content?.fetch
                ? `${sample ? 'Written' : 'Fetched'} ${formatTime(content.fetch.fetchedAt)}${content.fetch.source ? (sample ? ` · ${content.fetch.source}` : ` by the ${content.fetch.source}`) : ''} · ${plural(content.fetch.kept ?? content.dataPoints.length, 'figure')} kept · every figure checked against its source text.`
                : 'Acknowledging records that you have read it, with your name.'
            }
          >
            {refetchButton('Refetch')}
            <ActionButton appearance="primary" disabled={busy} onClick={() => setConfirming(true)}>
              Acknowledge
            </ActionButton>
          </NextStepBanner>
        )}
        <VersionHeader
          icon={<DataBarVertical24Regular />}
          title="Market research"
          label="Market research version"
          value={`Market research v${brief.version}`}
          selected={brief.id}
          options={briefs.map((b) => ({ id: b.id, text: `Market research v${b.version}`, detail: `Market research v${b.version} (${b.status ?? 'no status'})` }))}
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
            <MessageBarBody>This research is still a draft. Refetch to build a new version.</MessageBarBody>
          </MessageBar>
        )}
        <section className={page.card} aria-label="What was sent">
          <div className={styles.inputs}>
            <span className={styles.inputsIcon} aria-hidden>
              <ShieldLock20Regular />
            </span>
            <Body1>
              <Text weight="semibold">Inputs:</Text> role, location and must-have skill names only; no candidate or employee data.{' '}
              {sample
                ? `${SAMPLE_NOTE}: written by AI from the inputs alone; each figure below was checked against that sample text only.`
                : brief.fetchId
                  ? 'Live web research by the GTAOS assistant; every figure below was checked against the source text it came from.'
                  : 'Built from the synthetic market dataset, before live web research.'}{' '}
              Advisory: it decides nothing about candidates.
            </Body1>
            <button type="button" className={styles.link} aria-expanded={showInputs} onClick={() => setShowInputs((v) => !v)}>
              {showInputs ? 'Hide inputs' : 'View inputs'}
            </button>
          </div>
          {showInputs && <pre className={styles.pre}>{prettyInputs(brief.querySummary)}</pre>}
        </section>
        {content && (
          <SectionCard title={`All figures · ${content.dataPoints.length}`} icon={<Globe20Regular />} aside={open ? <Caption1 className={styles.muted}>“In postings” is the share of job postings that mention the skill.</Caption1> : refetchButton('Refetch')}>
            {teamsPanel}
            {content.fetch ? (
              <div className={styles.fetchLine}>
                <Body1>
                  <Text weight="semibold">Fetched {formatTime(content.fetch.fetchedAt)}</Text>
                  {content.fetch.source ? ` from ${content.fetch.source}` : ''} · {content.fetch.kept ?? 0} figures kept
                  {content.fetch.dropped ? `, ${content.fetch.dropped} dropped` : ''}
                </Body1>
                {!!content.fetch.dropped && content.fetch.droppedReasons && (
                  <button type="button" className={styles.link} aria-expanded={showDropped} onClick={() => setShowDropped((v) => !v)}>
                    {showDropped ? 'Hide why' : 'Why dropped'}
                  </button>
                )}
              </div>
            ) : (
              <Caption1 className={styles.muted}>This brief is from the synthetic market dataset. Refetch to build one from live web data.</Caption1>
            )}
            {showDropped && content.fetch?.droppedReasons && (
              <ul className={styles.reasons} aria-label="Dropped figures">
                {content.fetch.droppedReasons.split('\n').map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {content.dataPoints.length > 0 && (
              <div className={styles.scroll}>
                <table className={styles.table} aria-label="Figures">
                  <thead>
                    <tr>
                      {['Figure', 'Value', 'For', 'Source', 'As of'].map((h) => (
                        <th key={h} className={styles.th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {content.dataPoints.map((d) => (
                      <tr key={d.id} aria-label={d.metric ? figureLabel(d.metric) : d.name}>
                        <td className={styles.td}>{d.metric ? figureLabel(d.metric) : d.name}</td>
                        <td className={mergeClasses(styles.td, styles.figure)}>{formatValue(d)}</td>
                        <td className={styles.td}>{[d.skill, d.location].filter(Boolean).join(' · ') || '—'}</td>
                        <td className={styles.td}>
                          {d.sourceUrl ? (
                            <a className={styles.sourceLink} href={d.sourceUrl} target="_blank" rel="noreferrer noopener">
                              {d.sourceName ?? d.sourceUrl}
                            </a>
                          ) : (
                            (d.sourceName ?? 'Market dataset')
                          )}
                          {d.quote && <Caption1 className={styles.quote}>&ldquo;{d.quote}&rdquo;</Caption1>}
                        </td>
                        <td className={mergeClasses(styles.td, styles.figure)}>
                          {d.asOf ? (
                            <Chip kind={stale(d.asOf) ? 'partly' : 'neutral'} size="small" title={stale(d.asOf) ? 'More than 90 days old' : undefined}>
                              {formatDay(d.asOf)}
                              {stale(d.asOf) ? ' · old' : ''}
                            </Chip>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        )}
        {!content ? (
          <Spinner label="Loading the figures" />
        ) : (
          <section className={page.card} aria-label="Confidence">
            <div className={styles.inputs}>
              <Body1>
                <Text weight="semibold">Confidence:</Text>{' '}
                {levels.length === 0 ? 'not stated for this research.' : levels.length === 1 ? `all findings ${String(levels[0]).toLowerCase()}.` : `findings range across ${levels.map((l) => String(l).toLowerCase()).join(', ')}.`}{' '}
                {staleCount > 0
                  ? `${plural(staleCount, 'figure is', 'figures are')} more than 90 days old and marked “old”; refetch before relying on ${staleCount === 1 ? 'it' : 'them'} for an offer.`
                  : 'No figure is more than 90 days old.'}{' '}
                Figures and sources only: what they suggest is for people to judge.
              </Body1>
            </div>
          </section>
        )}
      </div>
      {confirming && (
        <Dialog open onOpenChange={(_, d) => !d.open && setConfirming(false)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Acknowledge market research v{brief.version}</DialogTitle>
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

/** The stored query, pretty-printed when it is JSON; shown only behind "View inputs". */
function prettyInputs(query: string | null): string {
  if (!query) return 'No query recorded on this brief.';
  try {
    return JSON.stringify(JSON.parse(query), null, 2);
  } catch {
    return query;
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
