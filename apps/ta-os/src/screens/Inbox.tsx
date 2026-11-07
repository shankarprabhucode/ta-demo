import { Badge, Body1, Caption1, Card, Subtitle1, Subtitle2, makeStyles, tokens } from '@fluentui/react-components';

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  page: { maxWidth: '760px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** Placeholder: applications arriving for the TA team. Nothing is connected yet; intake needs its own ADR. */
export function Inbox() {
  const styles = useStyles();
  const route = (title: string, text: string) => (
    <Card className={styles.card} size="small">
      <Subtitle2>{title}</Subtitle2>
      <Body1>{text}</Body1>
    </Card>
  );
  return (
    <div className={styles.root}>
      <div className={styles.page}>
        <div className={styles.head}>
          <Subtitle1>Inbox</Subtitle1>
          <Badge appearance="tint" color="informative">
            Coming soon
          </Badge>
        </div>
        <Body1>
          New applications will arrive here, ready to attach to a requisition. Each resume is then parsed and redacted before any agent
          reads it, as it is today.
        </Body1>
        <Caption1 className={styles.muted}>Routes being looked at:</Caption1>
        {route('Apply on a TA OS page', 'A job post sends candidates to a TA OS application page (External Apply on LinkedIn), where they upload a resume.')}
        {route('From the ATS', 'Where the ATS receives LinkedIn Easy Apply applications (Apply Connect), TA OS reads them from the ATS.')}
        {route('Demo mailbox', 'For the proof of concept: synthetic application emails in a demo mailbox.')}
        <Caption1 className={styles.muted}>Until then, add resumes to a requisition in the back office.</Caption1>
      </div>
    </div>
  );
}
