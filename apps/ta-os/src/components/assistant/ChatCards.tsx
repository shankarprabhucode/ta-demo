import { Field, Input, makeStyles } from '@fluentui/react-components';
import { useEffect, useRef, useState } from 'react';
import type { HomeData, TaOsData } from '../../data/types';
import type { RequisitionDraft } from '../../domain/assistant';
import { progressOf } from '../../domain/progress';
import { requisitionProblems, toSource, type JdDraft } from '../../domain/requisitions';
import { T } from '../../tokens';
import { ProgressStrip } from '../page/ProgressStrip';
import { JdSourceField, PersonField } from '../requisition/RequisitionDialogs';
import { Button } from '../ui/Button';

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', backgroundColor: T.color.surface, border: `1px solid ${T.color.accentPanelBorder}`, borderRadius: T.radius.card },
  title: { fontWeight: 600 },
  pair: { display: 'grid', gridTemplateColumns: '88px minmax(0, 1fr)', gap: '10px' },
  // Fluent's Input has a minimum width of its own; in the narrow panel each one takes its column and no more.
  fit: { minWidth: 0, width: '100%', boxSizing: 'border-box' },
  problems: { margin: 0, paddingLeft: '18px', color: T.color.status.red.text, fontSize: T.type.meta },
  actions: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  muted: { fontSize: T.type.meta, color: T.color.muted },
});

const WATCH_MS = 10_000;
const WATCH_LIMIT_MS = 20 * 60_000;
// A requisition just created has nothing to show for a moment; it is read again for this long whatever it says.
const FRESH_MS = 2 * 60_000;

/**
 * A new requisition drafted in the chat (ADR 0019): what the person gave is filled in, the rest is theirs to add.
 * Nothing is created until they press Create; it is the same save, with the same checks, as the New requisition page.
 */
export function RequisitionDraftCard({
  data,
  actorId,
  draft,
  jdText,
  onCreated,
  onOpenForm,
}: {
  data: TaOsData;
  actorId: string | null;
  draft: RequisitionDraft;
  /** A job description pasted with the request, put into the draft. */
  jdText: string;
  onCreated: (reqId: string, title: string) => void;
  onOpenForm: () => void;
}) {
  const styles = useStyles();
  const [input, setInput] = useState({ name: draft.title, level: draft.grade, location: draft.location, hiringManagerId: actorId, recruiterId: actorId });
  const [jd, setJd] = useState<JdDraft>({ kind: 'text', text: jdText });
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const set = (patch: Partial<typeof input>) => setInput((i) => ({ ...i, ...patch }));

  useEffect(() => {
    let cancelled = false;
    data
      .listPeople()
      .then((p) => !cancelled && setPeople(p))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);

  const create = async () => {
    const found = requisitionProblems(input, jd);
    setProblems(found);
    if (found.length > 0) return;
    setBusy(true);
    try {
      const id = await data.createRequisition(input, toSource(jd), actorId);
      setCreated(true);
      onCreated(id, input.name.trim());
    } catch (e) {
      setProblems([e instanceof Error ? e.message : String(e)]);
    } finally {
      setBusy(false);
    }
  };

  if (created) return <div className={styles.muted}>Created from this draft.</div>;
  return (
    <div className={styles.card} role="group" aria-label="New requisition draft">
      <div className={styles.title}>New requisition</div>
      <Field label="Role title" required>
        <Input className={styles.fit} value={input.name} maxLength={200} onChange={(_, d) => set({ name: d.value })} />
      </Field>
      <div className={styles.pair}>
        <Field label="Grade">
          <Input className={styles.fit} input={{ style: { minWidth: 0, width: '100%' } }} value={input.level} maxLength={2} placeholder="B2" onChange={(_, d) => set({ level: d.value.toUpperCase() })} />
        </Field>
        <Field label="Location" required>
          <Input className={styles.fit} input={{ style: { minWidth: 0, width: '100%' } }} value={input.location} maxLength={100} placeholder="e.g. Toronto, Pune" onChange={(_, d) => set({ location: d.value })} />
        </Field>
      </div>
      <PersonField label="Hiring manager" people={people} value={input.hiringManagerId} onChange={(id) => set({ hiringManagerId: id })} />
      <PersonField label="Recruiter" people={people} value={input.recruiterId} onChange={(id) => set({ recruiterId: id })} />
      <JdSourceField value={jd} rows={5} onChange={setJd} />
      {problems.length > 0 && (
        <ul className={styles.problems} role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <Button compact appearance="primary" disabled={busy} onClick={() => void create()}>
          {busy ? 'Creating…' : 'Create requisition'}
        </Button>
        <Button compact disabled={busy} onClick={onOpenForm}>
          Open the full form
        </Button>
      </div>
      <div className={styles.muted}>After Create, the criteria and the market research start by themselves. A person still locks the criteria.</div>
    </div>
  );
}

/**
 * The chain on one requisition, followed in the chat: it reads the requisition again every few seconds while a step
 * is running, and stops when a draft waits for a person or a step needs a look.
 */
export function ChainProgress({ data, reqId, onOpen }: { data: TaOsData; reqId: string; onOpen: () => void }) {
  const styles = useStyles();
  const [home, setHome] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState(0);
  const started = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(reqId)
      .then((h) => !cancelled && setHome(h))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [data, reqId, reads]);

  const progress = home ? progressOf(home, new Date()) : null;
  const working = progress?.overall === 'processing';
  useEffect(() => {
    started.current ??= Date.now();
    const age = Date.now() - started.current;
    if ((!working && age > FRESH_MS) || age > WATCH_LIMIT_MS) return;
    const timer = setTimeout(() => setReads((n) => n + 1), WATCH_MS);
    return () => clearTimeout(timer);
  }, [working, home]);

  return (
    <div className={styles.card} role="group" aria-label="Requisition progress">
      {home && (
        <div className={styles.title}>
          {home.requisition.code} {home.requisition.name}
        </div>
      )}
      {progress && <ProgressStrip progress={progress} compact />}
      {!home && <div className={styles.muted}>{failed ? 'Its progress could not be read here. Open the requisition to follow it.' : 'Reading the requisition…'}</div>}
      <div className={styles.actions}>
        <Button compact onClick={onOpen}>
          {home ? `Open ${home.requisition.code}` : 'Open the requisition'}
        </Button>
      </div>
    </div>
  );
}
