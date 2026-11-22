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
  Tab,
  TabList,
  Textarea,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add20Regular, Delete16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { C } from '../components/ui/colors';
import { WorkRow } from '../components/work/WorkRow';
import type { HomeData, InboxMessage, MyInterview, MyInterviewRow, TaOsData, TaskInput, TaskPriority, TaskRow } from '../data/types';
import { TASK_PRIORITIES } from '../data/types';
import { plural } from '../domain/format';
import { WORK_KINDS, myScope, pendingWithTeam, taskProblems, workLists, type WorkItem, type WorkKind, type WorkTarget } from '../domain/tasks';
import type { PendingTarget } from '../domain/home';
import { PendingRow } from '../components/work/PendingRow';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  headText: { flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: '4px' },
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  muted: { color: C.muted },
  tools: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  pair: { display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap', '> *': { flex: '1 1 200px' } },
});

/** My tasks' views: what is on the person, what waits on the rest of the hiring team, and what is done. */
export type TasksView = 'open' | 'pending' | 'done';

const EMPTY: TaskInput = { title: '', dueAt: null, priority: 'Normal', requisitionId: null, applicationId: null, notes: null };

/** A date input's value ("2026-11-21") for an ISO time, and back (end of that day, the viewer's time zone). */
const toDateInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fromDateInput = (value: string) => {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 17, 0, 0).toISOString();
};

/**
 * Tasks (ADR 0010): the person's own tasks and the work TA OS finds for them (decisions, scorecards, Inbox emails),
 * in one list. Only their own tasks can be ticked, edited or deleted; the rest close when the work is done. Done also
 * holds the person's submitted scorecards, so this page replaces the old My interviews.
 */
export function Tasks({
  data,
  actorId,
  reloadKey,
  view = 'open',
  onOpen,
  onOpenRequisition,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  /** The view it opens on: My day's tiles and cards choose one. */
  view?: TasksView;
  onOpen: (target: WorkTarget) => void;
  onOpenRequisition: (reqId: string, target: PendingTarget) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [homes, setHomes] = useState<HomeData[] | null>(null);
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [scorecards, setScorecards] = useState<MyInterview[]>([]);
  const [interviews, setInterviews] = useState<MyInterviewRow[]>([]);
  const [tab, setTab] = useState<TasksView>(view);
  const [reqFilter, setReqFilter] = useState('');
  const [kindFilter, setKindFilter] = useState<WorkKind | ''>('');
  const [editing, setEditing] = useState<{ id: string | null; input: TaskInput } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    Promise.all([
      data.loadAllRequisitions(),
      data.listInboxMessages().catch(() => []),
      data.listTasks(actorId),
      data.listAllMyScorecards(actorId).catch(() => []),
      data.listMyInterviews(actorId).catch(() => []),
    ])
      .then(([h, m, t, s, v]) => {
        if (cancelled) return;
        setHomes(h);
        setMessages(m);
        setTasks(t);
        setScorecards(s);
        setInterviews(v);
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, actorId, reloadKey, loads]);

  const now = useMemo(() => new Date(), [loads]); // eslint-disable-line react-hooks/exhaustive-deps
  const lists = useMemo(
    () => (homes ? workLists({ homes, messages, tasks, viewerId: actorId, now, scorecards, interviews }) : null),
    [homes, messages, tasks, actorId, now, scorecards, interviews],
  );

  const run = async (work: () => Promise<void>) => {
    setError(null);
    try {
      await work();
      setLoads((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = (item: WorkItem) => {
    if (item.open.kind !== 'task') return;
    const id = item.open.taskId;
    void run(() => data.setTaskStatus(id, item.done ? 'Open' : 'Done'));
  };
  const open = (target: WorkTarget) => {
    if (target.kind !== 'task') return onOpen(target);
    const t = tasks.find((x) => x.id === target.taskId);
    if (t)
      setEditing({
        id: t.id,
        input: { title: t.title, dueAt: t.dueAt, priority: t.priority, requisitionId: t.requisitionId, applicationId: t.applicationId, notes: t.notes },
      });
  };

  if (!actorId || !homes || !lists) {
    return (
      <div className={page.root}>
        {error ? (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        ) : (
          <Spinner label="Loading your tasks" />
        )}
      </div>
    );
  }

  const keep = (items: WorkItem[]) => items.filter((i) => (!reqFilter || i.reqId === reqFilter) && (!kindFilter || i.kind === kindFilter));
  const groups: [string, WorkItem[]][] = [
    ['Overdue', keep(lists.overdue)],
    ['Today', keep(lists.today)],
    ['Upcoming', keep(lists.upcoming)],
    ['No due date', keep(lists.someday)],
  ];
  const openCount = groups.reduce((n, [, items]) => n + items.length, 0);
  const openReqs = homes.filter((h) => h.requisition.status !== 'Closed');
  const pending = pendingWithTeam(homes, actorId, now).filter((g) => !reqFilter || g.reqId === reqFilter);
  const pendingCount = pending.reduce((n, g) => n + g.decisions.length, 0);
  const { scoped } = myScope(homes, actorId);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div className={styles.header}>
          <div className={styles.headText}>
            <h1 className={styles.h1}>My tasks</h1>
            <Body1 className={styles.muted}>
              Your decisions, scorecards, application emails and personal tasks, and what is pending with the rest of the hiring team. Decisions, scorecards and
              emails close by themselves when the work is done.
            </Body1>
          </div>
          <Button appearance="primary" icon={<Add20Regular />} onClick={() => setEditing({ id: null, input: { ...EMPTY } })}>
            New task
          </Button>
        </div>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        <div className={styles.tools}>
          <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(d.value as TasksView)} aria-label="Task views">
            <Tab value="open">My tasks ({openCount})</Tab>
            <Tab value="pending">Pending with hiring team ({pendingCount})</Tab>
            <Tab value="done">Done ({keep(lists.done).length})</Tab>
          </TabList>
          {tab !== 'pending' && (
            <Field label="Type" orientation="horizontal">
              <Select value={kindFilter} onChange={(_, d) => setKindFilter(d.value as WorkKind | '')} aria-label="Filter by type">
                <option value="">All</option>
                {WORK_KINDS.map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Requisition" orientation="horizontal">
            <Select value={reqFilter} onChange={(_, d) => setReqFilter(d.value)} aria-label="Filter by requisition">
              <option value="">All</option>
              {openReqs.map((h) => (
                <option key={h.requisition.id} value={h.requisition.id}>
                  {h.requisition.code} {h.requisition.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {tab === 'open' &&
          groups.map(([title, items]) => (
            <SectionCard key={title} title={title} aside={<Caption1 className={styles.muted}>{plural(items.length, 'item')}</Caption1>}>
              {items.length === 0 ? (
                <Body1 className={styles.muted}>{title === 'Overdue' ? 'Nothing is overdue.' : 'Nothing here.'}</Body1>
              ) : (
                <ul className={styles.list} aria-label={title}>
                  {items.map((i) => (
                    <WorkRow key={i.id} item={i} onOpen={open} onToggle={toggle} />
                  ))}
                </ul>
              )}
            </SectionCard>
          ))}
        {tab === 'pending' && (
          <SectionCard
            title="Pending with hiring team"
            aside={<Caption1 className={styles.muted}>{scoped ? 'On your requisitions' : 'On every open requisition'} · grouped by requisition</Caption1>}
          >
            {pending.length === 0 ? (
              <Body1 className={styles.muted}>Nothing pending with the hiring team.</Body1>
            ) : (
              <ul className={styles.list} aria-label="Pending with hiring team">
                {pending.map((g) => (
                  <PendingRow key={g.reqId} group={g} actorId={actorId} onOpen={onOpenRequisition} />
                ))}
              </ul>
            )}
          </SectionCard>
        )}
        {tab === 'done' && (
          <SectionCard title="Done" aside={<Caption1 className={styles.muted}>Tasks you completed and scorecards you submitted</Caption1>}>
            {keep(lists.done).length === 0 ? (
              <Body1 className={styles.muted}>Nothing done yet.</Body1>
            ) : (
              <ul className={styles.list} aria-label="Done">
                {keep(lists.done).map((i) => (
                  <WorkRow key={i.id} item={i} onOpen={open} onToggle={toggle} />
                ))}
              </ul>
            )}
          </SectionCard>
        )}
      </div>
      {editing && (
        <TaskDialog
          initial={editing.input}
          isNew={!editing.id}
          homes={openReqs}
          onCancel={() => setEditing(null)}
          onSave={(input) =>
            void run(async () => {
              if (editing.id) await data.updateTask(editing.id, input);
              else await data.createTask(actorId, input);
              setEditing(null);
            })
          }
          onDelete={
            editing.id
              ? () =>
                  void run(async () => {
                    await data.deleteTask(editing.id!);
                    setEditing(null);
                  })
              : undefined
          }
        />
      )}
    </div>
  );
}

function TaskDialog({
  initial,
  isNew,
  homes,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: TaskInput;
  isNew: boolean;
  homes: HomeData[];
  onSave: (input: TaskInput) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const styles = useStyles();
  const [input, setInput] = useState<TaskInput>(initial);
  const [tried, setTried] = useState(false);
  const problems = taskProblems(input.title, input.requisitionId, input.applicationId);
  const candidates = homes.find((h) => h.requisition.id === input.requisitionId)?.applications ?? [];
  const set = (change: Partial<TaskInput>) => setInput((i) => ({ ...i, ...change }));
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{isNew ? 'New task' : 'Edit task'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Field label="Task" required validationMessage={tried && problems[0] ? problems[0] : undefined}>
              <Input value={input.title} onChange={(_, d) => set({ title: d.value })} maxLength={300} />
            </Field>
            <div className={styles.pair}>
              <Field label="Due">
                <Input type="date" value={toDateInput(input.dueAt)} onChange={(_, d) => set({ dueAt: fromDateInput(d.value) })} />
              </Field>
              <Field label="Priority">
                <Select value={input.priority} onChange={(_, d) => set({ priority: d.value as TaskPriority })}>
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className={styles.pair}>
              <Field label="Requisition">
                <Select value={input.requisitionId ?? ''} onChange={(_, d) => set({ requisitionId: d.value || null, applicationId: null })}>
                  <option value="">None (a personal task)</option>
                  {homes.map((h) => (
                    <option key={h.requisition.id} value={h.requisition.id}>
                      {h.requisition.code} {h.requisition.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Candidate">
                <Select value={input.applicationId ?? ''} disabled={!input.requisitionId} onChange={(_, d) => set({ applicationId: d.value || null })}>
                  <option value="">None</option>
                  {candidates.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Notes">
              <Textarea value={input.notes ?? ''} onChange={(_, d) => set({ notes: d.value || null })} maxLength={4000} resize="vertical" />
            </Field>
          </DialogContent>
          <DialogActions>
            {onDelete && (
              <Button appearance="subtle" icon={<Delete16Regular />} onClick={onDelete}>
                Delete
              </Button>
            )}
            <Button appearance="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              onClick={() => {
                setTried(true);
                if (problems.length === 0) onSave({ ...input, title: input.title.trim() });
              }}
            >
              {isNew ? 'Add task' : 'Save'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
