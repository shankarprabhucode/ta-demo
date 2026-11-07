import {
  Badge,
  Body1,
  MessageBar,
  MessageBarBody,
  Spinner,
  Subtitle2,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { CandidateCard } from '../components/CandidateCard';
import { EvidencePanel } from '../components/EvidencePanel';
import { HoldDialog } from '../components/HoldDialog';
import type { CandidateAction, TaOsData } from '../data/types';
import { ACTION_LABELS, BOARD_COLUMNS, buildBoard, moveCandidate, type Board, type BoardCandidate } from '../domain/board';

const useStyles = makeStyles({
  root: { display: 'flex', flex: 1, minHeight: 0, backgroundColor: tokens.colorNeutralBackground2 },
  main: { flex: 1, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0, padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalXL}` },
  columns: { display: 'flex', gap: tokens.spacingHorizontalM, overflowX: 'auto', flex: 1, minHeight: 0, paddingBottom: tokens.spacingVerticalS },
  column: {
    flex: '0 0 236px',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusXLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderTop: `4px solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
    overflowY: 'auto',
  },
  interview: { borderTopColor: tokens.colorBrandStroke1 },
  hold: { borderTopColor: tokens.colorPaletteMarigoldBorderActive },
  columnHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalXS}` },
  empty: {
    color: tokens.colorNeutralForeground3,
    padding: tokens.spacingVerticalL,
    textAlign: 'center',
    border: `1px dashed ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
  },
});

type Message = { intent: 'success' | 'error'; text: string };

export function ScreeningQueues({
  data,
  requisitionId,
  actorId,
  initialCandidateId,
  reloadKey,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  initialCandidateId: string | null;
  reloadKey: number;
}) {
  const styles = useStyles();
  const [board, setBoard] = useState<Board | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialCandidateId);
  const [holding, setHolding] = useState<BoardCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const [moves, setMoves] = useState(0);

  useEffect(() => {
    let cancelled = false;
    data
      .loadBoard(requisitionId)
      .then((rows) => !cancelled && setBoard(buildBoard(rows)))
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, moves]);

  const selected = useMemo(
    () => (board && selectedId ? BOARD_COLUMNS.flatMap((q) => board[q]).find((c) => c.id === selectedId) ?? null : null),
    [board, selectedId],
  );

  const run = async (candidate: BoardCandidate, action: CandidateAction, comment?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await moveCandidate(data, candidate, action, { actorId, comment });
      setMessage({ intent: 'success', text: `${ACTION_LABELS[action]}: ${candidate.code} moved from ${result.from} to ${result.to}.` });
      setHolding(null);
      setMoves((m) => m + 1);
    } catch (e) {
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const onAction = (action: CandidateAction) => {
    if (!selected) return;
    if (action === 'PutOnHold') {
      setHolding(selected);
    } else {
      void run(selected, action);
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.main}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {!board ? (
          <Spinner label="Loading candidates" />
        ) : (
          <div className={styles.columns}>
            {BOARD_COLUMNS.map((queue) => (
              <section key={queue} className={mergeClasses(styles.column, queue === 'Interview' && styles.interview, queue === 'Hold' && styles.hold)} aria-label={queue}>
                <div className={styles.columnHead}>
                  <Subtitle2>{queue}</Subtitle2>
                  <Badge appearance="tint" color={queue === 'Interview' ? 'brand' : queue === 'Hold' ? 'warning' : 'informative'}>
                    {board[queue].length}
                  </Badge>
                </div>
                {board[queue].length === 0 && <Body1 className={styles.empty}>None</Body1>}
                {board[queue].map((c) => (
                  <CandidateCard key={c.id} candidate={c} selected={c.id === selectedId} onSelect={() => setSelectedId(c.id)} />
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
      {selected && <EvidencePanel candidate={selected} busy={busy} onAction={onAction} onClose={() => setSelectedId(null)} />}
      {holding && (
        <HoldDialog
          code={holding.code}
          busy={busy}
          onConfirm={(reason) => void run(holding, 'PutOnHold', reason)}
          onCancel={() => setHolding(null)}
        />
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
