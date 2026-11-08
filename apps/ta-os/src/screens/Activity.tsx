import { MessageBar, MessageBarBody, Spinner } from '@fluentui/react-components';
import { History20Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { SectionCard } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { ActivityList } from '../components/ui/ActivityList';
import type { HomeData, TaOsData } from '../data/types';

/** The full activity log of one requisition: every decision, move, stage change and reminder, as sentences. */
export function Activity({ data, requisitionId, reloadKey }: { data: TaOsData; requisitionId: string; reloadKey: number }) {
  const page = usePage();
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((h) => !cancelled && setHome(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey]);

  const codes = useMemo(() => Object.fromEntries((home?.applications ?? []).map((c) => [c.id, c.code])), [home]);

  return (
    <div className={page.root}>
      <div className={page.page}>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!home && !error && <Spinner label="Loading activity" />}
        {home && (
          <SectionCard title="Activity log" icon={<History20Regular />}>
            <ActivityList log={home.log} users={home.users} codes={codes} />
          </SectionCard>
        )}
      </div>
    </div>
  );
}
