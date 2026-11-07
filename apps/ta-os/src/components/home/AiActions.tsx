import { Body1, Button, Caption1, Spinner, Subtitle2, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  Briefcase20Regular,
  DataBarVertical20Regular,
  DocumentSearch20Regular,
  Flash20Regular,
  Info16Regular,
  PeopleSearch20Regular,
  Sparkle20Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import { AI_ACTIONS, type AiAction, type RequisitionStatus } from '../../data/types';
import { suggestedActions } from '../../domain/home';
import { useHomeCard } from './card';
import { formatTime } from './format';

const useStyles = makeStyles({
  buttons: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  lastRun: { whiteSpace: 'pre-wrap', color: tokens.colorNeutralForeground2, flex: '1 1 0', minWidth: 0 },
  icon: { color: tokens.colorBrandForeground1, display: 'flex', alignSelf: 'flex-start', paddingTop: '2px' },
});

const ICON: Record<AiAction, ReactElement> = {
  'Extract criteria': <DocumentSearch20Regular />,
  'Optimize JD': <Flash20Regular />,
  'Build market brief': <DataBarVertical20Regular />,
  'Run matching': <PeopleSearch20Regular />,
  'Build interview kit': <Briefcase20Regular />,
};

/** The flow writes timestamps in ISO form into Last run; show them as the rest of the page does. */
function readable(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, (iso) => formatTime(iso));
}

export function AiActions({
  status,
  running,
  lastRun,
  busy,
  onRun,
}: {
  status: RequisitionStatus | null;
  running: string | null;
  lastRun: string | null;
  busy: boolean;
  onRun: (action: AiAction) => void;
}) {
  const styles = useStyles();
  const card = useHomeCard();
  const suggested = suggestedActions(status);
  return (
    <section aria-label="AI actions" className={mergeClasses(card.card, card.section)}>
      <div className={card.heading}>
        <span className={card.headingIcon} aria-hidden>
          <Sparkle20Regular />
        </span>
        <Subtitle2>AI actions</Subtitle2>
        <Caption1 className={card.muted}>Each one drafts a proposal for a person to review. Nothing is decided by the AI.</Caption1>
      </div>
      <div className={styles.buttons}>
        {AI_ACTIONS.map((action) => (
          <Button
            key={action}
            appearance={suggested[0] === action ? 'primary' : 'secondary'}
            icon={running === action ? undefined : ICON[action]}
            disabled={busy || running !== null || status === 'Decision pending' || status === 'Closed'}
            onClick={() => onRun(action)}
          >
            {running === action ? <Spinner size="tiny" label={`${action}…`} /> : action}
          </Button>
        ))}
      </div>
      {running && <Body1>{running} is running. This page checks every 10 seconds.</Body1>}
      {lastRun && (
        <div className={card.info}>
          <Info16Regular className={styles.icon} aria-hidden />
          <Caption1 className={styles.lastRun}>Last run: {readable(lastRun)}</Caption1>
        </div>
      )}
    </section>
  );
}
