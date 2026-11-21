import { Button, Checkbox } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import { DecisionRow } from '../ui/Parts';
import type { Sla } from '../../domain/work';
import type { WorkItem, WorkTarget } from '../../domain/tasks';

const KIND: Record<WorkItem['kind'], string> = {
  mine: 'Personal task',
  decision: 'Decision',
  scorecard: 'Scorecard',
  inbox: 'Inbox',
};

const VERB: Record<WorkItem['kind'], string> = {
  mine: 'Edit',
  decision: 'Open',
  scorecard: 'Open scorecard',
  inbox: 'Open Inbox',
};

/** The due chip: overdue, due today, a date, or nothing. */
function workSla(item: WorkItem): Sla | null {
  if (item.done) return { kind: 'onTime', text: item.dueText || 'Done' };
  if (!item.dueText) return null;
  return { kind: item.when === 'overdue' ? 'overdue' : item.when === 'today' ? 'dueSoon' : 'onTime', text: item.dueText };
}

/** One item on a person's list: its due chip, what it is, where it belongs, and how to act on it. */
export function WorkRow({
  item,
  onOpen,
  onToggle,
  extra,
  primary,
}: {
  item: WorkItem;
  onOpen: (target: WorkTarget) => void;
  /** Only for the person's own tasks: tick to complete, untick to reopen. */
  onToggle?: (item: WorkItem) => void;
  extra?: ReactNode;
  /** The first item on a list: its button is the page's one primary action. */
  primary?: boolean;
}) {
  const sub = [KIND[item.kind], item.reqLabel, item.detail].filter(Boolean).join(' · ');
  return (
    <DecisionRow
      sla={workSla(item)}
      title={
        item.kind === 'mine' && onToggle ? (
          <Checkbox checked={item.done} onChange={() => onToggle(item)} label={item.title} aria-label={`${item.done ? 'Reopen' : 'Complete'}: ${item.title}`} />
        ) : (
          item.title
        )
      }
      sub={sub}
      actions={
        <>
          {extra}
          <Button appearance={primary ? 'primary' : 'secondary'} size="small" onClick={() => onOpen(item.open)}>
            {item.kind === 'scorecard' && item.done ? 'View scorecard' : (item.verb ?? VERB[item.kind])}
          </Button>
        </>
      }
    />
  );
}
