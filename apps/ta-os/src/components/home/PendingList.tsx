import { Body1, Button, Caption1, Subtitle2, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { People20Regular } from '@fluentui/react-icons';
import type { PendingDecision } from '../../domain/home';
import { useHomeCard } from './card';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  item: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderLeft: `4px solid ${tokens.colorPaletteMarigoldBorderActive}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorPaletteYellowBackground1,
  },
  text: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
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
  const card = useHomeCard();
  return (
    <section aria-label="Waiting on people" className={mergeClasses(card.card, card.section)}>
      <div className={card.heading}>
        <span className={card.headingIcon} aria-hidden>
          <People20Regular />
        </span>
        <Subtitle2>Waiting on people</Subtitle2>
      </div>
      {items.length === 0 ? (
        <Body1 className={card.muted}>Nothing is waiting for a person.</Body1>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const url = item.target.kind === 'record' ? recordUrl(item.target.table, item.target.id) : null;
            return (
              <li key={item.text} className={styles.item}>
                <div className={styles.text}>
                  <Text weight="semibold">{item.text}</Text>
                  <Caption1 className={card.muted}>
                    {item.person} · {item.role.toLowerCase()}
                  </Caption1>
                </div>
                {item.target.kind === 'queues' ? (
                  <Button size="small" appearance="outline" onClick={onOpenQueues}>
                    Open queues
                  </Button>
                ) : item.target.kind === 'jd' ? (
                  <Button size="small" appearance="outline" onClick={onOpenJd}>
                    Review JD
                  </Button>
                ) : item.target.kind === 'market' ? (
                  <Button size="small" appearance="outline" onClick={onOpenMarket}>
                    Read brief
                  </Button>
                ) : item.target.kind === 'kit' ? (
                  <Button size="small" appearance="outline" onClick={onOpenKit}>
                    Review kit
                  </Button>
                ) : item.target.kind === 'ratings' ? (
                  <Button size="small" appearance="outline" onClick={onOpenRatings}>
                    Open ratings
                  </Button>
                ) : item.target.kind === 'criteria' ? (
                  <Button size="small" appearance="outline" onClick={onOpenCriteria}>
                    Review criteria
                  </Button>
                ) : (
                  url && (
                    <Button size="small" appearance="outline" as="a" href={url} target="_blank" rel="noreferrer">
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
