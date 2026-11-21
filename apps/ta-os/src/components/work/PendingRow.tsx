import { Button, makeStyles, tokens } from '@fluentui/react-components';
import { Chip } from '../ui/Chip';
import { DecisionRow } from '../ui/Parts';
import type { PendingTarget } from '../../domain/home';
import type { Decision, WaitingGroup } from '../../domain/work';

const useStyles = makeStyles({
  titleLine: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
});

/** "Blocked: 5 scorecards still pending from …", or who the group waits on. */
function waitingLine(ds: Decision[], actorId: string | null): string {
  const blocked = ds.find((d) => d.blocker);
  if (blocked) return `Blocked: ${blocked.blocker}`;
  const who = [...new Set(ds.map((d) => (d.assigneeId === actorId ? 'you' : `${d.assignee} (${d.role.toLowerCase()})`)))];
  return `With ${who.join(', ')}`;
}

/** One requisition's decisions pending with the hiring team: what they are, and who or what holds them up. */
export function PendingRow({ group, actorId, onOpen }: { group: WaitingGroup; actorId: string | null; onOpen: (reqId: string, target: PendingTarget) => void }) {
  const styles = useStyles();
  return (
    <DecisionRow
      sla={group.sla}
      title={
        <span className={styles.titleLine}>
          {group.reqLabel}{' '}
          <Chip kind="stage" size="small">
            {group.stage}
          </Chip>
        </span>
      }
      sub={group.decisions.map((d) => d.title).join(' · ')}
      blocker={waitingLine(group.decisions, actorId)}
      actions={
        <Button appearance="transparent" onClick={() => onOpen(group.reqId, group.decisions[0]!.target)}>
          Open
        </Button>
      }
    />
  );
}
