import { Badge, Button, Caption1, Subtitle2, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  ArrowRight16Regular,
  Briefcase24Regular,
  CheckmarkCircle12Filled,
  DataBarVertical24Regular,
  DocumentText24Regular,
  Open16Regular,
  People24Regular,
  ShieldCheckmark24Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import type { ArtifactVersion, HomeData } from '../../data/types';
import { queueCounts } from '../../domain/home';
import { useHomeCard } from './card';
import { formatTime } from './format';

const useStyles = makeStyles({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacingHorizontalM },
  card: { display: 'flex', gap: tokens.spacingHorizontalM, padding: tokens.spacingHorizontalL },
  body: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: tokens.spacingVerticalXS, minWidth: 0, flexGrow: 1 },
  version: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  tick: { color: tokens.colorPaletteGreenForeground1 },
  open: { marginTop: 'auto' },
  queues: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalXS },
});

const DECIDED = new Set(['Approved', 'Locked', 'Acknowledged', 'Published']);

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
  const card = useHomeCard();
  const tile = (title: string, icon: ReactElement, body: ReactElement) => (
    <section aria-label={title} className={mergeClasses(card.card, styles.card)}>
      <span className={card.iconBadge} aria-hidden>
        {icon}
      </span>
      <div className={styles.body}>
        <Subtitle2>{title}</Subtitle2>
        {body}
      </div>
    </section>
  );
  const open = (a: ArtifactVersion) => {
    if (a.table === 'ta_marketbrief') return <OpenButton onClick={onOpenMarket}>Open market brief</OpenButton>;
    if (a.table === 'ta_jdversion') return <OpenButton onClick={onOpenJd}>Open JD</OpenButton>;
    const url = recordUrl(a.table, a.id);
    return (
      url && (
        <Button className={styles.open} size="small" appearance="outline" icon={<Open16Regular />} iconPosition="after" as="a" href={url} target="_blank" rel="noreferrer">
          Open in back office
        </Button>
      )
    );
  };
  const artifact = (title: string, icon: ReactElement, a: ArtifactVersion | null, decided: string) =>
    tile(
      title,
      icon,
      a ? (
        <>
          <span className={styles.version}>
            <Text weight="semibold">v{a.version}</Text>
            <Badge appearance="tint" color={a.status === 'Proposed' ? 'warning' : 'informative'}>
              {a.status ?? 'No status'}
            </Badge>
            {a.status && DECIDED.has(a.status) && <CheckmarkCircle12Filled className={styles.tick} aria-hidden />}
          </span>
          {a.decidedAt && (
            <Caption1 className={card.muted}>
              {decided} {formatTime(a.decidedAt)}
              {a.decidedById && home.users[a.decidedById] && (
                <>
                  <br />
                  by {home.users[a.decidedById]}
                </>
              )}
            </Caption1>
          )}
          {open(a)}
        </>
      ) : (
        <Caption1 className={card.muted}>None yet</Caption1>
      ),
    );

  return (
    <div className={styles.grid}>
      {artifact('Job description', <DocumentText24Regular />, home.jd, 'Approved')}
      {artifact('Criteria', <ShieldCheckmark24Regular />, home.criteria, 'Locked')}
      {artifact('Market brief', <DataBarVertical24Regular />, home.brief, 'Acknowledged')}
      {artifact('Interview kit', <Briefcase24Regular />, home.kit, 'Published')}
      {tile(
        'Candidates',
        <People24Regular />,
        <>
          <div className={styles.queues}>
            {queueCounts(home.candidates)
              .filter((q) => q.count > 0)
              .map((q) => (
                <Badge key={q.queue} appearance="tint" color="informative">
                  {q.queue} {q.count}
                </Badge>
              ))}
            {home.candidates.length === 0 && <Caption1 className={card.muted}>None yet</Caption1>}
          </div>
          <OpenButton onClick={onOpenQueues}>Open screening queues</OpenButton>
        </>,
      )}
    </div>
  );
}

function OpenButton({ onClick, children }: { onClick: () => void; children: string }) {
  const styles = useStyles();
  return (
    <Button className={styles.open} size="small" appearance="outline" icon={<ArrowRight16Regular />} iconPosition="after" onClick={onClick}>
      {children}
    </Button>
  );
}
