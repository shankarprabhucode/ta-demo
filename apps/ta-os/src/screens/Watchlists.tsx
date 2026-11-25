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
  Input,
  MessageBar,
  MessageBarBody,
  Select,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowSync16Regular, ArrowUpload16Regular, ShieldError20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import type { TaOsData, WatchlistEntryRow, WatchlistName } from '../data/types';
import { WATCHLISTS } from '../data/types';
import { plural } from '../domain/format';
import { parseWatchlist, type ParsedWatchlist } from '../domain/watchlist';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  headText: { flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: '4px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  muted: { color: C.muted },
  lists: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' },
  count: { fontSize: '28px', lineHeight: '36px', fontWeight: tokens.fontWeightBold },
  tools: { display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap', alignItems: 'flex-end' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '8px', borderBottom: `1px solid ${C.divider}`, color: C.muted, fontWeight: tokens.fontWeightSemibold, fontSize: '12px' },
  td: { padding: '8px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  paste: { minHeight: '160px', fontFamily: 'monospace' },
});

const SHOWN = 200;

/**
 * The TA team's employer and university watchlists (ADR 0012). Each list is replaced from its Excel sheet (pasted, or
 * saved as CSV); every candidate is then checked again by the kernel. The lists are reference data, written here.
 */
export function Watchlists({ data, reloadKey }: { data: TaOsData; reloadKey: number }) {
  const styles = useStyles();
  const page = usePage();
  const [entries, setEntries] = useState<WatchlistEntryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const [replacing, setReplacing] = useState<WatchlistName | 'pick' | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [search, setSearch] = useState('');
  const [only, setOnly] = useState<WatchlistName | 'all'>('all');

  useEffect(() => {
    let cancelled = false;
    data
      .listWatchlistEntries()
      .then((rows) => !cancelled && setEntries(rows))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, reloadKey, loads]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (entries ?? [])
      .filter((e) => only === 'all' || e.list === only)
      .filter((e) => !q || `${e.name} ${e.aliases ?? ''} ${e.city ?? ''} ${e.state ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.list.localeCompare(b.list) || a.name.localeCompare(b.name));
  }, [entries, search, only]);

  const recheck = async () => {
    setRechecking(true);
    setError(null);
    try {
      const n = await data.recheckWatchlist();
      setNotice(`${plural(n, 'candidate')} checked again against the watchlists.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRechecking(false);
    }
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.header}>
          <div className={styles.headText}>
            <h1 className={styles.h1}>Watchlists</h1>
            <Body1 className={styles.muted}>
              Employers and universities the TA team does not accept. Every resume is checked against them when it is read; a hit is flagged on the
              candidate with the resume line, and a person clears or confirms it. Nobody is rejected by the check.
            </Body1>
          </div>
          <Button icon={<ArrowSync16Regular />} disabled={rechecking || !entries} onClick={() => void recheck()}>
            {rechecking ? 'Checking…' : 'Check all candidates again'}
          </Button>
        </div>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {notice && (
          <MessageBar intent="success">
            <MessageBarBody>{notice}</MessageBarBody>
          </MessageBar>
        )}
        {!entries && !error && <Spinner label="Loading the watchlists" />}
        {entries && (
          <>
            <div className={styles.lists}>
              {WATCHLISTS.map((list) => {
                const n = entries.filter((e) => e.list === list).length;
                return (
                  <SectionCard
                    key={list}
                    title={`${list} watchlist`}
                    icon={<ShieldError20Regular />}
                    aside={
                      <Button size="small" icon={<ArrowUpload16Regular />} onClick={() => setReplacing(list)}>
                        {n ? 'Replace' : 'Load'}
                      </Button>
                    }
                  >
                    <span className={styles.count}>{n}</span>
                    <Caption1 className={styles.muted}>{n ? plural(n, 'entry', 'entries') : 'Empty: paste the sheet from Excel or upload it as CSV.'}</Caption1>
                  </SectionCard>
                );
              })}
            </div>
            <SectionCard title="Entries">
              <div className={styles.tools}>
                <Field label="Search">
                  <Input value={search} placeholder="Name, alias, city" onChange={(_, d) => setSearch(d.value)} />
                </Field>
                <Field label="List">
                  <Select value={only} onChange={(_, d) => setOnly(d.value as WatchlistName | 'all')}>
                    <option value="all">All lists</option>
                    {WATCHLISTS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              {shown.length === 0 ? (
                <Body1 className={styles.muted}>{entries.length ? 'No entry matches the search.' : 'No watchlist loaded yet.'}</Body1>
              ) : (
                <>
                  <table className={styles.table} aria-label="Watchlist entries">
                    <thead>
                      <tr>
                        {['Name', 'Also known as', 'List', 'Colour', 'DNH', 'Place', 'Listed'].map((h) => (
                          <th key={h} className={styles.th} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.slice(0, SHOWN).map((e) => (
                        <tr key={e.id}>
                          <td className={styles.td}>
                            <Text weight="semibold">{e.name}</Text>
                          </td>
                          <td className={styles.td}>{e.aliases ?? ''}</td>
                          <td className={styles.td}>{e.list}</td>
                          <td className={styles.td}>{e.colour ?? ''}</td>
                          <td className={styles.td}>{e.dnh ? <Chip kind={/^(yes|y)$/i.test(e.dnh) ? 'compliance' : 'neutral'} size="small">{e.dnh}</Chip> : ''}</td>
                          <td className={styles.td}>{[e.city, e.state].filter(Boolean).join(', ') || e.address || ''}</td>
                          <td className={styles.td}>{e.listedAt ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {shown.length > SHOWN && <Caption1 className={styles.muted}>Showing {SHOWN} of {shown.length}: search to narrow the list.</Caption1>}
                </>
              )}
            </SectionCard>
          </>
        )}
      </div>
      {replacing && (
        <ReplaceDialog
          list={replacing === 'pick' ? null : replacing}
          current={entries ?? []}
          onCancel={() => setReplacing(null)}
          onSave={async (list, parsed, onProgress) => {
            await data.replaceWatchlist(list, parsed.entries, onProgress);
            setReplacing(null);
            setLoads((n) => n + 1);
            setNotice(`${list} watchlist replaced: ${plural(parsed.entries.length, 'entry', 'entries')}. Checking every candidate again…`);
            await recheck();
          }}
        />
      )}
    </div>
  );
}

function ReplaceDialog({
  list,
  current,
  onCancel,
  onSave,
}: {
  list: WatchlistName | null;
  current: WatchlistEntryRow[];
  onCancel: () => void;
  onSave: (list: WatchlistName, parsed: ParsedWatchlist, onProgress: (done: number, total: number) => void) => Promise<void>;
}) {
  const styles = useStyles();
  const [text, setText] = useState('');
  const [chosen, setChosen] = useState<WatchlistName | null>(list);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => (text.trim() ? parseWatchlist(text) : null), [text]);
  const target = chosen ?? parsed?.guess ?? null;
  const replaced = target ? current.filter((e) => e.list === target).length : 0;

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) {
      setError('Excel files are not read directly: in Excel, select the sheet, copy it and paste it here, or save it as CSV and upload that.');
      return;
    }
    setError(null);
    setText(await file.text());
  };

  const save = async () => {
    if (!parsed || !target || parsed.problem) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(target, parsed, (done, total) => setProgress(`Saved ${done} of ${total}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && !busy && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{target ? `Replace the ${target} watchlist` : 'Load a watchlist'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              In Excel, select the whole sheet (header row included), copy, and paste it below. Or save the sheet as CSV and upload it. The rows replace every
              entry on that list.
            </Body1>
            <Field label="List">
              <Select value={target ?? ''} onChange={(_, d) => setChosen((d.value || null) as WatchlistName | null)}>
                <option value="">Choose the list</option>
                {WATCHLISTS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Sheet">
              <Textarea className={styles.paste} value={text} placeholder="Paste the sheet here" onChange={(_, d) => setText(d.value)} />
            </Field>
            <input type="file" accept=".csv,.txt,.tsv" aria-label="Upload a CSV file" onChange={(e) => void readFile(e.target.files?.[0])} />
            {parsed && (
              <Body1 role="status">
                {parsed.problem ??
                  `${plural(parsed.entries.length, 'entry', 'entries')} read${parsed.skipped ? `, ${plural(parsed.skipped, 'row')} without a name set aside` : ''}${
                    target && replaced ? `; replaces the ${replaced} on the list now` : ''
                  }.`}
              </Body1>
            )}
            {parsed && !parsed.problem && (
              <Caption1 className={styles.muted}>
                First: {parsed.entries.slice(0, 3).map((e) => e.name).join('; ')}
                {parsed.entries.length > 3 ? '…' : ''}
              </Caption1>
            )}
            {progress && <Caption1>{progress}</Caption1>}
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !parsed || !!parsed.problem || !target} onClick={() => void save()}>
              {busy ? 'Saving…' : 'Replace the list'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
