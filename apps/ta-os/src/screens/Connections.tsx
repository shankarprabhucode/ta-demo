import { Link, makeStyles } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import type { Requisition, TaOsData } from '../data/types';
import { T } from '../tokens';
import { WatchedFolders } from './Inbox';

const useStyles = makeStyles({
  h2: { margin: 0, fontSize: '20px', lineHeight: '26px', fontWeight: 700 },
  muted: { color: T.color.muted, margin: '4px 0 0' },
  head: { display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', marginBottom: '8px' },
  h3: { margin: 0, fontSize: T.type.sectionHeading, fontWeight: 700 },
  text: { fontSize: T.type.meta, color: T.color.muted, margin: '0 0 8px' },
  actions: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', marginTop: '8px' },
});

type Calendar = { state: 'checking' } | { state: 'ok'; events: number } | { state: 'failed'; why: string };

/**
 * Settings, Connections (design V): where candidates come in and where interview forms go out. The Outlook calendar
 * is tested by reading this week; Teams cards are sent by the GTAOS flows; the watched mail folders are set up here
 * and on the Inbox. The connections themselves are the person's own, managed in Power Apps.
 */
export function Connections({ data, actorId, reloadKey, requisitions }: { data: TaOsData; actorId: string | null; reloadKey: number; requisitions: Requisition[] }) {
  const styles = useStyles();
  const page = usePage();
  const [calendar, setCalendar] = useState<Calendar>({ state: 'checking' });
  const [tests, setTests] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const start = new Date();
    data
      .listCalendarEvents(start.toISOString(), new Date(start.getTime() + 7 * 86_400_000).toISOString())
      .then((rows) => !cancelled && setCalendar({ state: 'ok', events: rows.length }))
      .catch((e: unknown) => !cancelled && setCalendar({ state: 'failed', why: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, tests]);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <div>
          <h2 className={styles.h2}>Connections</h2>
          <p className={styles.muted}>Where candidates come in and where interview forms go out. GTAOS uses your own Microsoft 365 connections.</p>
        </div>
        <Card padded label="Outlook calendar">
          <div className={styles.head}>
            <h3 className={styles.h3}>Outlook calendar</h3>
            <span role="status">
              {calendar.state === 'checking' ? <Chip kind="neutral">Checking</Chip> : calendar.state === 'ok' ? <Chip kind="met">Connected</Chip> : <Chip kind="notMet">Could not be read</Chip>}
            </span>
          </div>
          {calendar.state === 'ok' && <p className={styles.text}>Your calendar was read just now: {calendar.events === 0 ? 'no events' : calendar.events === 1 ? '1 event' : `${calendar.events} events`} in the next 7 days. The Interviews page counts your other meetings beside the interviews.</p>}
          {calendar.state === 'failed' && (
            <>
              <p className={styles.text}>{calendar.why}</p>
              <p className={styles.text}>GTAOS reads the calendar through your Office 365 Outlook connection, and the account needs an Exchange Online mailbox.</p>
            </>
          )}
          <p className={styles.text}>Working without it: decisions, scorecards and interviews scheduled in GTAOS. Not shown: your other meetings.</p>
          <div className={styles.actions}>
            <Button compact disabled={calendar.state === 'checking'} onClick={() => (setCalendar({ state: 'checking' }), setTests((n) => n + 1))}>
              Test again
            </Button>
            <Link href="https://make.powerapps.com/" target="_blank" rel="noreferrer">
              Manage the connection in Power Apps (opens a new tab)
            </Link>
          </div>
        </Card>
        <Card padded label="Microsoft Teams">
          <div className={styles.head}>
            <h3 className={styles.h3}>Microsoft Teams</h3>
            <Chip kind="neutral">Sent by the GTAOS flows</Chip>
          </div>
          <p className={styles.text}>Decision cards, the interview form and the daily reminder of pending decisions are posted in Teams by the GTAOS flows. The interview form goes to the interviewer as soon as an interview is scheduled.</p>
          <p className={styles.text}>This page cannot test or change them: a flow that fails writes an Error line on the requisition&apos;s Activity tab.</p>
        </Card>
        <WatchedFolders data={data} actorId={actorId} reloadKey={reloadKey} requisitions={requisitions} />
      </div>
    </div>
  );
}
