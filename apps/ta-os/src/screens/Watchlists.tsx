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
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import type { TaOsData, WatchlistEntryRow, WatchlistName } from '../data/types';
import { WATCHLISTS } from '../data/types';
import { Button as AppButton } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { NextStepBanner } from '../components/ui/NextStepBanner';
import { formatDay, plural } from '../domain/format';
import { LIST_LABEL, needsWatchlistReview } from '../domain/pipeline';
import { T } from '../tokens';
import { WATCHLIST_FIELDS, readWatchlist, splitRows, type ColumnMapping, type ParsedWatchlist, type WatchlistField } from '../domain/watchlist';
import { readWorkbook, type Sheet } from '../domain/xlsx';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' },
  headText: { flex: '1 1 420px' },
  h2: { margin: 0, fontSize: '20px', lineHeight: '26px', fontWeight: 700 },
  h3: { margin: 0, fontSize: T.type.sectionHeading, fontWeight: 700 },
  sub: { color: T.color.muted, margin: '4px 0 0' },
  muted: { color: C.muted },
  lists: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' },
  listName: { fontWeight: 600 },
  count: { fontSize: T.type.stat, lineHeight: '36px', fontWeight: 700 },
  listFoot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' },
  note: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
  entriesHead: { display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between', padding: `18px ${T.space.cardPadding}` },
  tools: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  scroll: { overflowX: 'auto' },
  table: { width: '100%', minWidth: '860px', borderCollapse: 'collapse', fontSize: '14px' },
  th: { textAlign: 'left', padding: '10px 12px', borderTop: `1px solid ${T.color.divider}`, color: C.muted, fontWeight: 600, fontSize: T.type.label, ':first-child': { paddingLeft: T.space.cardPadding } },
  td: { padding: '12px', borderTop: `1px solid ${T.color.divider}`, verticalAlign: 'top', ':first-child': { paddingLeft: T.space.cardPadding } },
  empty: { color: T.color.muted, padding: `0 ${T.space.cardPadding} 18px`, margin: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  paste: { minHeight: '110px', fontFamily: 'monospace' },
  mapping: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px 14px', border: 'none', margin: 0, padding: 0 },
  legend: { fontWeight: 600, padding: 0, marginBottom: '2px' },
});

const SHOWN = 200;

/**
 * The TA team's employer and university watchlists (ADR 0012). Each list is replaced from its Excel sheet (uploaded, pasted, or
 * saved as CSV); every candidate is then checked again by the kernel. The lists are reference data, written here.
 */
export function Watchlists({ data, reloadKey, onReview }: { data: TaOsData; reloadKey: number; /** Opens a candidate's watchlist match for review. */ onReview: (reqId: string, applicationId: string) => void }) {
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

  // Candidates on open requisitions whose match still waits for a person; a check that cannot be read shows none.
  const [waiting, setWaiting] = useState<{ reqId: string; applicationId: string; code: string }[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then(async (homes) => {
        const decidedOn = (h: (typeof homes)[number]) => new Set(h.log.filter((l) => l.kind === 'Outcome' && l.applicationId).map((l) => l.applicationId));
        const rows = homes
          .filter((h) => h.requisition.status !== 'Closed')
          .flatMap((h) => h.applications.filter((a) => a.candidateId && !decidedOn(h).has(a.id)).map((a) => ({ reqId: h.requisition.id, applicationId: a.id, code: a.code, candidateId: a.candidateId! })));
        const people = [...new Map(rows.map((r) => [r.candidateId, r])).values()];
        const flags = await Promise.all(people.map((r) => data.readWatchlistFlag(r.candidateId).catch(() => null)));
        if (!cancelled) setWaiting(people.filter((_, i) => needsWatchlistReview(flags[i])).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })));
      })
      .catch(() => undefined);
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
            <h2 className={styles.h2}>Watchlists</h2>
            <p className={styles.sub}>
              Employers and universities the TA team does not accept. Every resume is checked when it is read. A hit is flagged on the candidate with the
              resume line, and a person clears or confirms it. Nobody is rejected by the check.
            </p>
          </div>
          <AppButton disabled={rechecking || !entries} onClick={() => void recheck()}>
            {rechecking ? 'Checking…' : 'Check all candidates again'}
          </AppButton>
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
                  <Card key={list} padded label={LIST_LABEL[list]}>
                    <div className={styles.listName}>{LIST_LABEL[list]}</div>
                    <div className={styles.count}>{n}</div>
                    <div className={styles.listFoot}>
                      <span className={styles.muted}>{n ? (n === 1 ? 'entry' : 'entries') : 'empty'}</span>
                      <AppButton compact aria-label={`${n ? 'Replace list' : 'Load list'}: ${LIST_LABEL[list]}`} onClick={() => setReplacing(list)}>
                        {n ? 'Replace list' : 'Load list'}
                      </AppButton>
                    </div>
                  </Card>
                );
              })}
            </div>
            <p className={styles.note}>To load a list, upload the Excel workbook or a CSV, or paste the sheet.</p>
            <Card label="Entries">
              <div className={styles.entriesHead}>
                <h3 className={styles.h3}>Entries · {shown.length}</h3>
                <div className={styles.tools}>
                  <Input aria-label="Search entries" value={search} placeholder="Name, alias, city" onChange={(_, d) => setSearch(d.value)} />
                  <Select aria-label="List" value={only} onChange={(_, d) => setOnly(d.value as WatchlistName | 'all')}>
                    <option value="all">All lists</option>
                    {WATCHLISTS.map((l) => (
                      <option key={l} value={l}>
                        {LIST_LABEL[l]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              {shown.length === 0 ? (
                <p className={styles.empty}>{entries.length ? 'No entry matches the search.' : 'No watchlist loaded yet.'}</p>
              ) : (
                <div className={styles.scroll}>
                  <table className={styles.table} aria-label="Watchlist entries">
                    <thead>
                      <tr>
                        {['Name', 'Also known as', 'List', 'Level', 'Do not hire', 'Place', 'Listed'].map((h) => (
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
                          <td className={styles.td}>{e.aliases || '—'}</td>
                          <td className={styles.td}>{e.list}</td>
                          <td className={styles.td}>{e.colour ? <Chip kind={/^red$/i.test(e.colour) ? 'notMet' : /^amber$/i.test(e.colour) ? 'partly' : 'neutral'} size="small">{e.colour}</Chip> : '—'}</td>
                          <td className={styles.td}>{e.dnh ? <Chip kind={/^(yes|y)$/i.test(e.dnh) ? 'notMet' : 'neutral'} size="small">{/^(yes|y)$/i.test(e.dnh) ? 'Yes' : /^(no|n)$/i.test(e.dnh) ? 'No' : e.dnh}</Chip> : '—'}</td>
                          <td className={styles.td}>{[e.city, e.state].filter(Boolean).join(', ') || e.address || '—'}</td>
                          <td className={styles.td}>{e.listedAt ? formatDay(e.listedAt) || e.listedAt : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {shown.length > SHOWN && <p className={styles.empty}>Showing {SHOWN} of {shown.length}: search to narrow the list.</p>}
                </div>
              )}
            </Card>
            {waiting && waiting.length > 0 && (
              <NextStepBanner
                tone="warning"
                label="Waiting for review"
                title={`${plural(waiting.length, 'candidate has', 'candidates have')} a watchlist match waiting for review: ${waiting.map((w) => w.code).join(', ')}`}
                detail="A match is only a flag: a person clears or confirms it."
              >
                <AppButton appearance="primary" onClick={() => onReview(waiting[0]!.reqId, waiting[0]!.applicationId)}>
                  Review matches
                </AppButton>
              </NextStepBanner>
            )}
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
            setNotice(`${LIST_LABEL[list]} replaced: ${plural(parsed.entries.length, 'entry', 'entries')}. Checking every candidate again…`);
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
  // An uploaded workbook: its sheets and the one being read. A pasted sheet or a CSV is `text`.
  const [book, setBook] = useState<{ file: string; sheets: Sheet[]; at: number } | null>(null);
  // The columns as the person set them; null while the ones found from the header stand.
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [chosen, setChosen] = useState<WatchlistName | null>(list);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rows = useMemo(() => (book ? book.sheets[book.at]!.rows : text.trim() ? splitRows(text) : null), [book, text]);
  const parsed = useMemo(() => (rows ? readWatchlist(rows, mapping ?? undefined) : null), [rows, mapping]);
  const target = chosen ?? parsed?.guess ?? null;
  const replaced = target ? current.filter((e) => e.list === target).length : 0;

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setMapping(null);
    try {
      if (/\.xls$/i.test(file.name)) throw new Error('The older .xls format is not read. In Excel, save the workbook as .xlsx and upload that.');
      if (/\.xlsx$/i.test(file.name)) {
        const sheets = readWorkbook(new Uint8Array(await file.arrayBuffer()));
        // Open on the first sheet that holds entries, so a cover or notes sheet is not what the person sees first.
        const at = Math.max(0, sheets.findIndex((s) => readWatchlist(s.rows).entries.length > 0));
        setBook({ file: file.name, sheets, at });
        setText('');
      } else {
        setBook(null);
        setText(await file.text());
      }
    } catch (e) {
      setBook(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const mapField = (field: WatchlistField, value: string) => {
    const next: ColumnMapping = { ...(parsed?.mapping ?? {}) };
    if (value === '') delete next[field];
    else next[field] = Number(value);
    setMapping(next);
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
          <DialogTitle>{target ? `Replace the list: ${LIST_LABEL[target]}` : 'Load a watchlist'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>Upload the Excel workbook, or a CSV. You can also copy the sheet in Excel (header row included) and paste it. The rows replace every entry on that list.</Body1>
            <Field label="List">
              <Select value={target ?? ''} onChange={(_, d) => setChosen((d.value || null) as WatchlistName | null)}>
                <option value="">Choose the list</option>
                {WATCHLISTS.map((l) => (
                  <option key={l} value={l}>
                    {LIST_LABEL[l]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="File" hint="Excel (.xlsx) or CSV. It is read in your browser.">
              <input type="file" accept=".xlsx,.xls,.csv,.txt,.tsv" aria-label="Upload an Excel or CSV file" onChange={(e) => void readFile(e.target.files?.[0])} />
            </Field>
            {book && book.sheets.length > 1 && (
              <Field label="Sheet in the workbook">
                <Select
                  value={String(book.at)}
                  onChange={(_, d) => {
                    setBook({ ...book, at: Number(d.value) });
                    setMapping(null);
                  }}
                >
                  {book.sheets.map((s, i) => (
                    <option key={i} value={String(i)}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {!book && (
              <Field label="Or paste the sheet">
                <Textarea
                  className={styles.paste}
                  value={text}
                  placeholder="Paste the sheet here"
                  onChange={(_, d) => {
                    setText(d.value);
                    setMapping(null);
                  }}
                />
              </Field>
            )}
            {parsed && parsed.header.length > 0 && (
              <fieldset className={styles.mapping}>
                <legend className={styles.legend}>Columns</legend>
                {WATCHLIST_FIELDS.map(([field, label]) => (
                  <Field key={field} label={label} required={field === 'name'}>
                    <Select value={parsed.mapping[field] === undefined ? '' : String(parsed.mapping[field])} onChange={(_, d) => mapField(field, d.value)}>
                      <option value="">Not in this sheet</option>
                      {parsed.header.map((h, i) => (
                        <option key={i} value={String(i)}>
                          {columnLetter(i)} · {h || '(no heading)'}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </fieldset>
            )}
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
                First: {parsed.entries.slice(0, 3).map((e) => [e.name, e.city, e.state].filter(Boolean).join(', ')).join('; ')}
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

/** 0 -> A, 26 -> AA: the column as Excel names it. */
function columnLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}
