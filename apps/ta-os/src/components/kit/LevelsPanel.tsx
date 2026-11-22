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
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, ArrowDown16Regular, ArrowUp16Regular, Delete16Regular, Edit16Regular, Layer20Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { InterviewLevel, InterviewLevelInput, InterviewRow, TaOsData } from '../../data/types';
import { moveLevel } from '../../domain/interviews';
import { plural } from '../../domain/format';
import { SectionCard } from '../page/Page';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '28px 1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'center',
    padding: '10px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
  },
  n: { fontWeight: tokens.fontWeightSemibold, color: C.muted, textAlign: 'center' },
  text: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  tools: { display: 'inline-flex', gap: '2px' },
  muted: { color: C.muted },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
});

const SUGGESTED: InterviewLevelInput[] = [
  { name: 'L1 Technical', lengthMinutes: 60, focus: 'The must-have skills in depth' },
  { name: 'L2 Hiring manager', lengthMinutes: 45, focus: 'The role, the team and how they work' },
];

/**
 * The interview levels the recruiter plans for the requisition (ADR 0011): in order, each with its length and focus.
 * A level with interviews stays; the kit's questions are assigned to levels on their edit dialog.
 */
export function LevelsPanel({
  data,
  requisitionId,
  levels,
  interviews,
  onChanged,
}: {
  data: TaOsData;
  requisitionId: string;
  levels: InterviewLevel[];
  interviews: InterviewRow[];
  onChanged: (message: string) => void;
}) {
  const styles = useStyles();
  const [editing, setEditing] = useState<InterviewLevel | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sorted = [...levels].sort((a, b) => a.ordinal - b.ordinal);
  const used = (id: string) => interviews.filter((v) => v.levelId === id && v.status !== 'Cancelled').length;

  const run = async (work: () => Promise<void>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setEditing(null);
      onChanged(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard
      title="Interview levels"
      icon={<Layer20Regular />}
      aside={
        <Button size="small" icon={<Add16Regular />} disabled={busy} onClick={() => (setError(null), setEditing('new'))}>
          Add level
        </Button>
      }
    >
      <Caption1 className={styles.muted}>
        The rounds each shortlisted candidate goes through, in order. Assign each question below to a level; interviews are scheduled per level on the
        candidate's Interviews tab.
      </Caption1>
      {error && !editing && <Body1 role="alert">{error}</Body1>}
      {sorted.length === 0 ? (
        <div className={styles.actions}>
          <Body1 className={styles.muted}>No levels yet.</Body1>
          <Button
            appearance="primary"
            size="small"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                for (const l of SUGGESTED) await data.addLevel(requisitionId, l);
              }, 'Levels L1 and L2 added. Rename or remove them as you need.')
            }
          >
            Add L1 Technical and L2 Hiring manager
          </Button>
        </div>
      ) : (
        <ol className={styles.list} aria-label="Interview levels">
          {sorted.map((l, i) => (
            <li key={l.id} className={styles.row} aria-label={l.name}>
              <span className={styles.n}>{i + 1}</span>
              <div className={styles.text}>
                <Text weight="semibold">{l.name}</Text>
                <Caption1 className={styles.muted}>
                  {[l.lengthMinutes ? `${l.lengthMinutes} min` : null, l.focus, used(l.id) ? plural(used(l.id), 'interview') : null].filter(Boolean).join(' · ') ||
                    'No length or focus yet'}
                </Caption1>
              </div>
              <span className={styles.tools}>
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<ArrowUp16Regular />}
                  aria-label={`Move ${l.name} up`}
                  disabled={busy || i === 0}
                  onClick={() => void run(() => data.reorderLevels(moveLevel(sorted, l.id, -1)), `${l.name} moved up.`)}
                />
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<ArrowDown16Regular />}
                  aria-label={`Move ${l.name} down`}
                  disabled={busy || i === sorted.length - 1}
                  onClick={() => void run(() => data.reorderLevels(moveLevel(sorted, l.id, 1)), `${l.name} moved down.`)}
                />
                <Button size="small" appearance="subtle" icon={<Edit16Regular />} aria-label={`Edit ${l.name}`} disabled={busy} onClick={() => (setError(null), setEditing(l))} />
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<Delete16Regular />}
                  aria-label={`Remove ${l.name}`}
                  disabled={busy || used(l.id) > 0}
                  title={used(l.id) > 0 ? 'A level with interviews stays' : undefined}
                  onClick={() => void run(() => data.deleteLevel(l.id), `${l.name} removed.`)}
                />
              </span>
            </li>
          ))}
        </ol>
      )}
      {editing && (
        <LevelDialog
          level={editing === 'new' ? null : editing}
          busy={busy}
          error={error}
          onSave={(input) =>
            void run(
              () => (editing === 'new' ? data.addLevel(requisitionId, input) : data.updateLevel(editing.id, input)),
              editing === 'new' ? `${input.name.trim()} added.` : `${input.name.trim()} saved.`,
            )
          }
          onCancel={() => setEditing(null)}
        />
      )}
    </SectionCard>
  );
}

function LevelDialog({
  level,
  busy,
  error,
  onSave,
  onCancel,
}: {
  level: InterviewLevel | null;
  busy: boolean;
  error: string | null;
  onSave: (input: InterviewLevelInput) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const [name, setName] = useState(level?.name ?? '');
  const [length, setLength] = useState(level?.lengthMinutes ? String(level.lengthMinutes) : '');
  const [focus, setFocus] = useState(level?.focus ?? '');
  const [missing, setMissing] = useState(false);
  const minutes = length.trim() ? Number(length) : null;
  const badLength = minutes !== null && (!Number.isInteger(minutes) || minutes <= 0 || minutes > 480);
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{level ? `Edit ${level.name}` : 'Add interview level'}</DialogTitle>
          <DialogContent className={styles.form}>
            <Field label="Name" required hint="As people say it: L1 Technical, L2 Hiring manager, HR" validationMessage={missing ? 'Enter a name first.' : undefined}>
              <Input value={name} maxLength={100} onChange={(_, d) => (setName(d.value), setMissing(false))} />
            </Field>
            <Field label="Length in minutes" validationMessage={badLength ? 'A whole number of minutes, up to 480.' : undefined}>
              <Input type="number" value={length} onChange={(_, d) => setLength(d.value)} />
            </Field>
            <Field label="Focus" hint="What this level is for, in a sentence">
              <Input value={focus} maxLength={500} onChange={(_, d) => setFocus(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={busy || badLength}
              onClick={() => (name.trim() ? onSave({ name, lengthMinutes: minutes, focus: focus.trim() || null }) : setMissing(true))}
            >
              {level ? 'Save' : 'Add level'}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
