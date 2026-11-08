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
  Dropdown,
  Field,
  Option,
  Spinner,
  Text,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { TEAM_ROLES, type HomeData, type TaOsData, type TeamRole } from '../../data/types';
import { addBlocker, teamLines } from '../../domain/team';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  surface: { maxWidth: '680px' },
  frame: { border: `1px solid ${C.border}`, borderRadius: '8px', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    backgroundColor: '#FAFAFA',
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '6px 12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'middle', whiteSpace: 'nowrap' },
  // A thicker rule where the role changes, so each role reads as a group.
  groupStart: { borderTop: `1px solid ${C.border}` },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: '4px' },
  addTitle: { marginTop: tokens.spacingVerticalS },
  // Fluent's Dropdown has a min-width of its own; without minWidth 0 the Role dropdown runs over the button.
  add: { display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr) auto', gap: tokens.spacingHorizontalS, alignItems: 'end', '@media (max-width: 560px)': { gridTemplateColumns: 'minmax(0, 1fr)' } },
  dropdown: { minWidth: 0, width: '100%' },
  muted: { color: C.muted },
  hidden: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' },
});

/**
 * The requisition's hiring team (ADR 0006): the primary hiring manager and recruiter, who get its cards and reminders,
 * and everyone else on it. Each change saves at once. Roles are labels, not permissions.
 */
export function HiringTeamDialog({
  data,
  requisitionId,
  people,
  onChanged,
  onClose,
}: {
  data: TaOsData;
  requisitionId: string;
  people: { id: string; name: string }[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [home, setHome] = useState<HomeData | null>(null);
  const [loads, setLoads] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<TeamRole>('Recruiter');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((h) => !cancelled && setHome(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, loads]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setLoads((n) => n + 1);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const lines = home ? teamLines(home) : [];
  // Names for anyone the requisition mentions that the people list has not (the list is the environment's users).
  const withPeople: HomeData | null = home && { ...home, users: { ...Object.fromEntries(people.map((p) => [p.id, p.name])), ...home.users } };
  const add = () => {
    const blocker = withPeople ? addBlocker(withPeople, userId, role) : null;
    if (blocker) {
      setError(blocker);
      return;
    }
    void act(async () => {
      await data.addTeamMember(requisitionId, userId!, role);
      setUserId(null);
    });
  };

  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onClose()}>
      <DialogSurface className={styles.surface}>
        <DialogBody>
          <DialogTitle>Hiring team</DialogTitle>
          <DialogContent className={styles.form}>
            <Body1>
              Decision cards and reminders go to the primary hiring manager and recruiter. Everyone else here sees the same work in TA OS and can act on it
              for their role.
            </Body1>
            {!home && !error ? (
              <Spinner size="small" label="Loading the team" />
            ) : (
              <div className={styles.frame}>
                <table className={styles.table} aria-label="Team members">
                  <thead>
                    <tr>
                      <th className={styles.th}>Role</th>
                      <th className={styles.th}>Person</th>
                      <th className={styles.th}>Cards and reminders</th>
                      <th className={styles.th}>
                        <span className={styles.hidden}>Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, i) => {
                      const first = i === 0 || lines[i - 1]!.role !== l.role;
                      return (
                        <tr key={`${l.role}:${l.userId}`} aria-label={`${l.name}, ${l.role}${l.primary ? ', primary' : ''}`}>
                          <td className={mergeClasses(styles.td, first && i > 0 && styles.groupStart)}>
                            {first ? <Text weight="semibold">{l.role}</Text> : null}
                          </td>
                          <td className={mergeClasses(styles.td, first && i > 0 && styles.groupStart)}>{l.name}</td>
                          <td className={mergeClasses(styles.td, first && i > 0 && styles.groupStart)}>
                            {l.primary ? (
                              <Chip kind="human" size="small">
                                Primary
                              </Chip>
                            ) : (
                              <Caption1 className={styles.muted}>{l.role === 'Coordinator' ? 'None' : 'In TA OS only'}</Caption1>
                            )}
                          </td>
                          <td className={mergeClasses(styles.td, first && i > 0 && styles.groupStart)}>
                            {!l.primary && l.memberId && (
                              <div className={styles.actions}>
                                {l.role !== 'Coordinator' && (
                                  <Button size="small" appearance="subtle" disabled={busy} onClick={() => void act(() => data.makePrimary(requisitionId, l.memberId!))}>
                                    Make primary
                                  </Button>
                                )}
                                <Button size="small" appearance="subtle" disabled={busy} onClick={() => void act(() => data.removeTeamMember(l.memberId!))}>
                                  Remove
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Text weight="semibold" className={styles.addTitle}>
              Add someone
            </Text>
            <div className={styles.add}>
              <Field label="Person">
                <Dropdown
                  className={styles.dropdown}
                  aria-label="Person"
                  placeholder="Choose a person"
                  value={people.find((p) => p.id === userId)?.name ?? ''}
                  selectedOptions={userId ? [userId] : []}
                  onOptionSelect={(_, d) => setUserId(d.optionValue ?? null)}
                >
                  {people.map((p) => (
                    <Option key={p.id} value={p.id}>
                      {p.name}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
              <Field label="Role">
                <Dropdown className={styles.dropdown} aria-label="Role" value={role} selectedOptions={[role]} onOptionSelect={(_, d) => d.optionValue && setRole(d.optionValue as TeamRole)}>
                  {TEAM_ROLES.map((r) => (
                    <Option key={r} value={r}>
                      {r}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
              <Button appearance="secondary" disabled={busy || !home} onClick={add}>
                Add to team
              </Button>
            </div>
            <Caption1 className={styles.muted}>Change the primary people with Make primary, or in Edit details. Roles are labels, not permissions.</Caption1>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={onClose}>
              Done
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
