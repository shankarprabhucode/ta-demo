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
  Database16Regular,
  Globe20Regular,
  Diamond20Regular,
  Lightbulb20Regular,
  Money20Regular,
  PeopleCommunity20Regular,
  ShieldLock20Regular,
} from '@fluentui/react-icons';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { formatDay, formatWhen as formatTime } from '../domain/format';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { DecisionBar, SectionCard, VersionHeader } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import type { BriefContent, BriefVersionRow, TaOsData } from '../data/types';
import { acknowledgeBrief, canAcknowledge, findingGroups, formatValue, numberMismatch } from '../domain/market';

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

const CATEGORY_ICON: Record<string, ReactElement> = {
  Availability: <PeopleCommunity20Regular />,
  Pay: <Money20Regular />,
  'Scarce skills': <Diamond20Regular />,
};

const CONFIDENCE: Record<string, 'met' | 'partly' | 'notMet'> = { High: 'met', Medium: 'partly', Low: 'notMet' };

type Message = { intent: 'success' | 'error'; text: string };

export function MarketBrief({
  data,
  requisitionId,
  requisitionCode,
  actorId,
  reloadKey,
  onChanged,
}: {
  data: TaOsData;
  requisitionId: string;
  requisitionCode: string | null;
  actorId: string | null;
  reloadKey: number;
  /** Told after a change succeeds, so Overview's steps beside this page stay current. */
  onChanged?: () => void;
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

  // Refetch is Fetch market data (ADR 0008): a Copilot Studio workflow asks the TA OS assistant to search the web and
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
        text: 'Asked the TA OS assistant to research the web. The new brief appears here in a few minutes, once every figure is checked against its source.',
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
        <Text weight="semibold">Or ask the TA OS assistant in Teams:</Text> <code>{ask}</code>{' '}
        <Button size="small" appearance="transparent" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <div>
          It searches the web and saves what it finds. TA OS then checks every figure against its source, and the new brief version appears here in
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

  const groups = useMemo(() => (content ? findingGroups(content) : []), [content]);
  const confidences = new Set(content?.findings.map((f) => f.confidence).filter(Boolean));
  const sameConfidence = confidences.size === 1 ? [...confidences][0] : null;

  if (!briefs) return <Spinner className={page.root} label="Loading market brief" />;
  if (!brief) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          {message && (
            <MessageBar intent={message.intent}>
              <MessageBarBody>{message.text}</MessageBarBody>
            </MessageBar>
          )}
          <Body1>
            No market brief yet. The TA OS assistant in Teams searches the web for this role&apos;s pay, demand and skills; TA OS checks each figure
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
            <MessageBarBody>This brief is still a draft. Use Build market brief on Overview to propose a new version.</MessageBarBody>
          </MessageBar>
        )}
        <section className={page.card} aria-label="What was sent">
          <div className={styles.inputs}>
            <span className={styles.inputsIcon} aria-hidden>
              <ShieldLock20Regular />
            </span>
            <Body1>
              <Text weight="semibold">Inputs:</Text> role, level, location and must-have skill names only; no candidate or employee data.{' '}
              {brief.fetchId
                ? 'Live web research by the TA OS assistant; every figure below was checked against the source text it came from.'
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
          <SectionCard title="Market data" icon={<Globe20Regular />} aside={refetchButton('Refetch')}>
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
                      {['Figure', 'Value', 'For', 'Source', 'Date'].map((h) => (
                        <th key={h} className={styles.th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {content.dataPoints.map((d) => (
                      <tr key={d.id} aria-label={d.metric ?? d.name}>
                        <td className={styles.td}>{d.metric ?? d.name}</td>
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
                        <td className={mergeClasses(styles.td, styles.figure)}>{d.asOf ? formatDay(d.asOf) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        )}
        {!content ? (
          <Spinner label="Loading findings" />
        ) : groups.length === 0 ? (
          <Body1 className={page.muted}>No findings in this brief.</Body1>
        ) : (
          <div className={styles.groups}>
            {groups.map((g) => (
              <SectionCard
                key={g.category}
                title={g.category}
                icon={CATEGORY_ICON[g.category] ?? <Lightbulb20Regular />}
                aside={sameConfidence && g === groups[0] ? <Caption1 className={styles.muted}>All findings: {sameConfidence} confidence</Caption1> : undefined}
              >
                <ul className={styles.findings}>
                  {g.findings.map((f) => {
                    const mismatch = numberMismatch(f, f.source);
                    return (
                      <li key={f.id} className={styles.finding}>
                        <div className={styles.head}>
                          <Body1>{f.text}</Body1>
                          {f.confidence && !sameConfidence && (
                            <Chip kind={CONFIDENCE[f.confidence] ?? 'neutral'} size="small">
                              {f.confidence} confidence
                            </Chip>
                          )}
                        </div>
                        {mismatch && (
                          <span className={styles.flags}>
                            <Chip kind="partly" size="small">
                              Sentence says {mismatch.stated}; the source says {mismatch.source}
                            </Chip>
                          </span>
                        )}
                        {f.source ? (
                          <Caption1 className={styles.source}>
                            <Database16Regular className={styles.sourceIcon} aria-hidden />
                            <span>
                              {f.source.sourceUrl ? (
                                <a className={styles.sourceLink} href={f.source.sourceUrl} target="_blank" rel="noreferrer noopener">
                                  {f.source.sourceName ?? f.source.sourceUrl}
                                </a>
                              ) : (
                                (f.source.sourceName ?? 'Market dataset')
                              )}{' '}
                              · {f.source.metric}: {formatValue(f.source)}
                              {f.source.asOf ? ` · as of ${formatDay(f.source.asOf)}` : ''}
                            </span>
                          </Caption1>
                        ) : (
                          <Chip kind="partly" size="small">
                            The cited data point was not found{f.citation ? ` (${f.citation})` : ''}; treat this finding with care
                          </Chip>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </SectionCard>
            ))}
          </div>
        )}
      </div>
      {open && (
        <DecisionBar label="Brief decision" text="Acknowledging records that you have read this brief, with your name. It stays advisory and decides nothing about candidates.">
          <Button appearance="primary" disabled={busy} onClick={() => setConfirming(true)}>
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
