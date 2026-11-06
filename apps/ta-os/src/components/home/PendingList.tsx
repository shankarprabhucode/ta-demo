import { Body1, Button, Caption1, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';
import type { PendingDecision } from '../../domain/home';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  item: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    padding: tokens.spacingHorizontalS,
    borderLeft: `3px solid ${tokens.colorPaletteMarigoldBorderActive}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function PendingList({
  items,
  recordUrl,
  onOpenQueues,
  onOpenCriteria,
  onOpenRatings,
  onOpenKit,
  onOpenMarket,
  onOpenJd,
}: {
  items: PendingDecision[];
  recordUrl: (table: string, id: string) => string | null;
  onOpenQueues: () => void;
  onOpenCriteria: () => void;
  onOpenRatings: () => void;
  onOpenKit: () => void;
  onOpenMarket: () => void;
  onOpenJd: () => void;
}) {
  const styles = useStyles();
  return (
    <section aria-label="Waiting on people">
      <Subtitle2>Waiting on people</Subtitle2>
      {items.length === 0 ? (
        <Body1 className={styles.muted}>Nothing is waiting for a person.</Body1>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const url = item.target.kind === 'record' ? recordUrl(item.target.table, item.target.id) : null;
            return (
              <li key={item.text} className={styles.item}>
                <div>
                  <Body1>{item.text}</Body1>
                  <Caption1 className={styles.muted}>
                    {' '}
                    · {item.person} ({item.role.toLowerCase()})
                  </Caption1>
                </div>
                {item.target.kind === 'queues' ? (
                  <Button size="small" onClick={onOpenQueues}>
                    Open queues
                  </Button>
                ) : item.target.kind === 'jd' ? (
                  <Button size="small" onClick={onOpenJd}>
                    Review JD
                  </Button>
                ) : item.target.kind === 'market' ? (
                  <Button size="small" onClick={onOpenMarket}>
                    Read brief
                  </Button>
                ) : item.target.kind === 'kit' ? (
                  <Button size="small" onClick={onOpenKit}>
                    Review kit
                  </Button>
                ) : item.target.kind === 'ratings' ? (
                  <Button size="small" onClick={onOpenRatings}>
                    Open ratings
                  </Button>
                ) : item.target.kind === 'criteria' ? (
                  <Button size="small" onClick={onOpenCriteria}>
                    Review criteria
                  </Button>
                ) : (
                  url && (
                    <Button size="small" as="a" href={url} target="_blank" rel="noreferrer">
                      Open
                    </Button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
