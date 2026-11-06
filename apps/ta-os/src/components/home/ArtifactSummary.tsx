import { Badge, Body1, Button, Caption1, Card, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';
import type { ArtifactVersion, HomeData } from '../../data/types';
import { queueCounts } from '../../domain/home';
import { formatTime } from './format';

const useStyles = makeStyles({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacingHorizontalM },
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  muted: { color: tokens.colorNeutralForeground3 },
  queues: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalXS },
});

export function ArtifactSummary({
  home,
  recordUrl,
  onOpenQueues,
  onOpenMarket,
  onOpenJd,
}: {
  home: HomeData;
  recordUrl: (table: string, id: string) => string | null;
  onOpenQueues: () => void;
  onOpenMarket: () => void;
  onOpenJd: () => void;
}) {
  const styles = useStyles();
  const artifact = (title: string, a: ArtifactVersion | null, decided: string) => (
    <Card className={styles.card} size="small">
      <Subtitle2>{title}</Subtitle2>
      {a ? (
        <>
          <Body1>
            v{a.version} <Badge appearance="tint" color={a.status === 'Proposed' ? 'warning' : 'informative'}>{a.status ?? 'No status'}</Badge>
          </Body1>
          {a.decidedAt && (
            <Caption1 className={styles.muted}>
              {decided} {formatTime(a.decidedAt)}
              {a.decidedById && home.users[a.decidedById] ? ` by ${home.users[a.decidedById]}` : ''}
            </Caption1>
          )}
          {a.table === 'ta_marketbrief' ? (
            <Button appearance="transparent" size="small" onClick={onOpenMarket}>
              Open market brief
            </Button>
          ) : a.table === 'ta_jdversion' ? (
            <Button appearance="transparent" size="small" onClick={onOpenJd}>
              Open JD
            </Button>
          ) : recordUrl(a.table, a.id) && (
            <Caption1>
              <a href={recordUrl(a.table, a.id) ?? undefined} target="_blank" rel="noreferrer">
                Open in back office
              </a>
            </Caption1>
          )}
        </>
      ) : (
        <Caption1 className={styles.muted}>None yet</Caption1>
      )}
    </Card>
  );

  return (
    <div className={styles.grid}>
      {artifact('Job description', home.jd, 'Approved')}
      {artifact('Criteria', home.criteria, 'Locked')}
      {artifact('Market brief', home.brief, 'Acknowledged')}
      {artifact('Interview kit', home.kit, 'Published')}
      <Card className={styles.card} size="small">
        <Subtitle2>Candidates</Subtitle2>
        <div className={styles.queues}>
          {queueCounts(home)
            .filter((q) => q.count > 0)
            .map((q) => (
              <Badge key={q.queue} appearance="outline" color="informative">
                {q.queue} {q.count}
              </Badge>
            ))}
          {home.candidates.length === 0 && <Caption1 className={styles.muted}>None yet</Caption1>}
        </div>
        <Button appearance="transparent" size="small" onClick={onOpenQueues}>
          Open screening queues
        </Button>
      </Card>
    </div>
  );
}
