import { Body1, Button, Caption1, MessageBar, MessageBarBody, Spinner, Text, makeStyles, tokens } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import type { MyInterview, TaOsData } from '../data/types';
import { formatDue, formatWhen } from '../domain/format';

const useStyles = makeStyles({
  h1: { fontSize: '26px', lineHeight: '32px', fontWeight: tokens.fontWeightBold, margin: 0 },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    padding: '14px 0',
    borderTop: `1px solid ${C.divider}`,
    flexWrap: 'wrap',
    ':first-child': { borderTop: 'none' },
  },
  text: { flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  muted: { color: C.muted },
});

/** The signed-in interviewer's scorecards on every requisition. Scorecards are reached from here, not from a requisition tab. */
export function Interviews({
  data,
  actorId,
  reloadKey,
  onOpen,
}: {
  data: TaOsData;
  actorId: string | null;
  reloadKey: number;
  onOpen: (requisitionId: string, scorecardId: string) => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [cards, setCards] = useState<MyInterview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    data
      .listAllMyScorecards(actorId)
      .then((c) => !cancelled && setCards(c))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, actorId, reloadKey]);

  const pending = cards?.filter((c) => !c.submitted) ?? [];
  const done = cards?.filter((c) => c.submitted) ?? [];
  // One primary per screen: the first scorecard to do.
  const row = (c: MyInterview, i: number) => (
    <li key={c.id} className={styles.row}>
      {c.submitted ? <Chip kind="human">Submitted</Chip> : <Chip kind={dueKind(c.dueAt)}>{c.dueAt ? `Due ${formatDue(c.dueAt)}` : 'No due date'}</Chip>}
      <div className={styles.text}>
        <Text weight="semibold">
          {c.candidateCode} · {c.requisitionCode} {c.requisitionName}
        </Text>
        <Caption1 className={styles.muted}>
          Interview kit v{c.kitVersion}
          {c.submittedAt ? ` · submitted ${formatWhen(c.submittedAt)}` : ''}
        </Caption1>
      </div>
      <Button appearance={!c.submitted && i === 0 ? 'primary' : 'secondary'} onClick={() => onOpen(c.requisitionId, c.id)}>
        {c.submitted ? 'View scorecard' : 'Open scorecard'}
      </Button>
    </li>
  );

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div>
          <h1 className={styles.h1}>My interviews</h1>
          <Body1 className={styles.muted}>Your scorecards on every open requisition. Your ratings are your own; you never see other interviewers' scorecards here.</Body1>
        </div>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!cards && !error && <Spinner label="Loading your interviews" />}
        {cards && (
          <SectionCard title={`To do · ${pending.length}`}>
            {pending.length === 0 ? <Body1 className={styles.muted}>No scorecards waiting for you.</Body1> : <ul className={styles.list}>{pending.map(row)}</ul>}
          </SectionCard>
        )}
        {done.length > 0 && (
          <SectionCard title={`Submitted · ${done.length}`}>
            <ul className={styles.list}>{done.map(row)}</ul>
          </SectionCard>
        )}
      </div>
    </div>
  );
}

function dueKind(due: string | null): 'onTime' | 'dueSoon' | 'overdue' {
  if (!due) return 'onTime';
  const left = Date.parse(due) - Date.now();
  return left < 0 ? 'overdue' : left < 24 * 60 * 60 * 1000 ? 'dueSoon' : 'onTime';
}
