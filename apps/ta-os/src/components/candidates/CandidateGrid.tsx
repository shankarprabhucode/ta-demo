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
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Text,
  Textarea,
  Tooltip,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Add16Regular, ChevronDown16Regular, Sparkle16Regular } from '@fluentui/react-icons';
import { useState } from 'react';
import type { QueueAction, VideoInterview } from '../../data/types';
import { ACTION_LABELS } from '../../domain/board';
import { interviewSummary, type CandidateRow } from '../../domain/candidateGrid';
import { timeInQueue } from '../../domain/candidates';
import { formatDay } from '../../domain/format';
import { Chip, QueueChip } from '../ui/Chip';
import { C } from '../ui/colors';
import { VideoChip } from '../video/VideoInterviewSection';

const useStyles = makeStyles({
  scroll: { overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: '14px' },
  th: {
    textAlign: 'left',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: tokens.fontWeightSemibold,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
    color: C.muted,
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  },
  td: { padding: '12px', borderBottom: `1px solid ${C.divider}`, verticalAlign: 'top' },
  selected: { backgroundColor: C.selectedRow },
  cell: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '6px', minWidth: 0 },
  open: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontWeight: tokens.fontWeightSemibold,
    color: C.link,
    cursor: 'pointer',
    ':hover': { textDecoration: 'underline' },
  },
  person: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  muted: { color: C.muted },
  quiet: { color: '#767676' },
});

/** One candidate's actions, carried out by the page (which owns the dialogs, the data and the messages). */
export interface CandidateGridActions {
  open: (applicationId: string, tab?: 'screening' | 'ratings' | 'video') => void;
  runMatching: () => void;
  move: (row: CandidateRow, action: QueueAction) => void;
  assignRecruiter: (row: CandidateRow, recruiterId: string | null) => void;
  addInterviewer: (row: CandidateRow) => void;
}

/**
 * The requisition's candidates, one row each: screening, stage, recruiter, interviewers and their kits, video and
 * outcome, each with the action that moves it on. The row's next step is the highlighted button; the first row with
 * one carries the page's primary.
 */
export function CandidateGrid({
  rows,
  selectedId,
  recruiters,
  videos,
  matching,
  busy,
  now,
  actions,
}: {
  rows: CandidateRow[];
  selectedId: string | null;
  recruiters: { id: string; name: string }[];
  videos: Record<string, VideoInterview>;
  /** Run matching: null when it can run, else why not ("Running…" while it runs). */
  matching: string | null;
  busy: boolean;
  now: Date;
  actions: CandidateGridActions;
}) {
  const styles = useStyles();
  const primaryRow = rows.find((r) => r.next !== null && !(r.next === 'run matching' && matching))?.line.id ?? null;
  const look = (row: CandidateRow, step: CandidateRow['next']) => (row.next === step ? (row.line.id === primaryRow ? 'primary' : 'secondary') : 'subtle');

  return (
    <div className={styles.scroll}>
      <table className={styles.table} aria-label="Candidates">
        <thead>
          <tr>
            {['Candidate', 'Screening', 'Stage', 'Recruiter', 'Interviewers & kit', 'Video', 'Outcome'].map((h) => (
              <th key={h} className={styles.th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const l = row.line;
            const video = videos[l.id];
            return (
              <tr key={l.id} className={mergeClasses(selectedId === l.id && styles.selected)} aria-label={l.code}>
                <td className={styles.td}>
                  <button type="button" className={styles.open} onClick={() => actions.open(l.id)}>
                    {l.code}
                  </button>
                </td>

                <td className={styles.td}>
                  {row.screening.matched ? (
                    <div className={styles.cell}>
                      <Caption1 className={styles.muted}>AI matched</Caption1>
                      <Button size="small" appearance="transparent" onClick={() => actions.open(l.id, 'screening')}>
                        View evidence
                      </Button>
                    </div>
                  ) : (
                    <div className={styles.cell}>
                      <Caption1 className={styles.muted}>Not matched yet</Caption1>
                      <Tooltip content={matching ?? 'Matches every candidate not matched yet against the locked criteria'} relationship="description">
                        <Button
                          size="small"
                          icon={<Sparkle16Regular />}
                          appearance={matching ? 'secondary' : look(row, 'run matching')}
                          disabled={busy || !!matching}
                          onClick={actions.runMatching}
                        >
                          {matching === 'Running…' ? 'Running…' : 'Run matching'}
                        </Button>
                      </Tooltip>
                    </div>
                  )}
                </td>

                <td className={styles.td}>
                  <div className={styles.cell}>
                    <QueueChip queue={l.queue} size="small" />
                    <Caption1 className={styles.muted}>{timeInQueue(l.since, now) ?? ''}</Caption1>
                    {row.moves.length > 0 && (
                      <Menu>
                        <MenuTrigger disableButtonEnhancement>
                          <Button size="small" appearance={look(row, 'move')} disabled={busy} icon={<ChevronDown16Regular />} iconPosition="after">
                            Move
                          </Button>
                        </MenuTrigger>
                        <MenuPopover>
                          <MenuList>
                            {row.moves.map((m) => (
                              <MenuItem key={m} onClick={() => actions.move(row, m)}>
                                {ACTION_LABELS[m]}
                              </MenuItem>
                            ))}
                          </MenuList>
                        </MenuPopover>
                      </Menu>
                    )}
                  </div>
                </td>

                <td className={styles.td}>
                  <div className={styles.cell}>
                    {row.recruiter ? <Text>{row.recruiter.name}</Text> : <Caption1 className={styles.muted}>Not assigned</Caption1>}
                    {recruiters.length > 0 && (
                      <Menu>
                        <MenuTrigger disableButtonEnhancement>
                          <Button
                            size="small"
                            appearance={row.recruiter ? 'transparent' : look(row, 'assign recruiter')}
                            disabled={busy}
                            icon={<ChevronDown16Regular />}
                            iconPosition="after"
                            aria-label={`${row.recruiter ? 'Change' : 'Assign'} recruiter for ${l.code}`}
                          >
                            {row.recruiter ? 'Change' : 'Assign'}
                          </Button>
                        </MenuTrigger>
                        <MenuPopover>
                          <MenuList>
                            {recruiters.map((r) => (
                              <MenuItem key={r.id} disabled={r.id === row.recruiter?.id} onClick={() => actions.assignRecruiter(row, r.id)}>
                                {r.name}
                              </MenuItem>
                            ))}
                            {row.recruiter && <MenuItem onClick={() => actions.assignRecruiter(row, null)}>Unassign</MenuItem>}
                          </MenuList>
                        </MenuPopover>
                      </Menu>
                    )}
                  </div>
                </td>

                <td className={styles.td}>
                  <div className={styles.cell}>
                    {row.interviewers.length === 0 && <Caption1 className={styles.muted}>None yet</Caption1>}
                    {row.interviewers.map((i) => (
                      <span key={i.scorecardId} className={styles.person}>
                        <Text>{i.name}</Text>
                        <Chip kind={i.state === 'submitted' ? 'met' : i.state === 'overdue' ? 'overdue' : 'neutral'} size="small">
                          {i.text}
                        </Chip>
                      </span>
                    ))}
                    {interviewSummary(row) && <Caption1 className={styles.muted}>{interviewSummary(row)}</Caption1>}
                    {row.addInterviewer === null ? (
                      <Button size="small" appearance={look(row, 'add interviewer')} icon={<Add16Regular />} disabled={busy} onClick={() => actions.addInterviewer(row)}>
                        Add interviewer
                      </Button>
                    ) : (
                      !row.line.outcome && <Caption1 className={styles.quiet}>{row.addInterviewer}</Caption1>
                    )}
                  </div>
                </td>

                <td className={styles.td}>
                  {video ? (
                    <div className={styles.cell}>
                      <VideoChip status={video.status} size="small" />
                      <Button size="small" appearance="transparent" onClick={() => actions.open(l.id, 'video')}>
                        View
                      </Button>
                    </div>
                  ) : (
                    <Caption1 className={styles.muted}>—</Caption1>
                  )}
                </td>

                <td className={styles.td}>
                  {l.outcome ? (
                    <div className={styles.cell}>
                      <Chip kind="human" size="small">
                        {l.outcome.action}
                      </Chip>
                      <Caption1 className={styles.muted}>{[l.outcome.by, formatDay(l.outcome.at)].filter(Boolean).join(' · ')}</Caption1>
                    </div>
                  ) : row.outcome === 'ready' ? (
                    <Button size="small" appearance={look(row, 'record outcome')} disabled={busy} onClick={() => actions.open(l.id, 'ratings')}>
                      Record outcome
                    </Button>
                  ) : (
                    <Caption1 className={styles.muted}>{row.interviewers.length ? 'After every scorecard' : 'None yet'}</Caption1>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A queue move from the grid, with the reason the activity log keeps (as on the candidate's own page). */
export function MoveDialog({
  code,
  action,
  busy,
  error,
  onMove,
  onCancel,
}: {
  code: string;
  action: QueueAction;
  busy: boolean;
  error: string | null;
  onMove: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(_, d) => !d.open && onCancel()}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>
            {ACTION_LABELS[action]}: {code}
          </DialogTitle>
          <DialogContent>
            <Field label="Reason" required hint="Kept in the activity log with your name.">
              <Textarea value={reason} maxLength={2000} rows={3} onChange={(_, d) => setReason(d.value)} />
            </Field>
            {error && <Body1 role="alert">{error}</Body1>}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            <Button appearance="primary" disabled={busy || !reason.trim()} onClick={() => onMove(reason.trim())}>
              {ACTION_LABELS[action]}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
