import {
  Button,
  Dropdown,
  MessageBar,
  MessageBarBody,
  Option,
  Spinner,
  Title3,
  Toolbar,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { ArrowClockwise20Regular } from '@fluentui/react-icons';
import { useEffect, useState } from 'react';
import type { Requisition, TaOsData } from './data/types';
import { ScreeningQueues } from './screens/ScreeningQueues';

const useStyles = makeStyles({
  root: { height: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: tokens.colorNeutralBackground1 },
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalL}`,
    borderBottom: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  picker: { minWidth: '320px' },
  center: { padding: tokens.spacingHorizontalL },
});

/** Where the app was opened from: query parameters of the app URL, e.g. a Teams card's Open link. */
export interface LaunchParams {
  reqId: string | null;
  candidateId: string | null;
}

export default function App({ data, launch }: { data: TaOsData; launch: LaunchParams }) {
  const styles = useStyles();
  const [requisitions, setRequisitions] = useState<Requisition[] | null>(null);
  const [reqId, setReqId] = useState<string | null>(launch.reqId);
  const [actorId, setActorId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([data.listRequisitions(), data.currentUserId()])
      .then(([reqs, user]) => {
        setRequisitions(reqs);
        setActorId(user);
        setReqId((current) => current ?? reqs[0]?.id ?? null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [data]);

  const current = requisitions?.find((r) => r.id === reqId);

  return (
    <div className={styles.root}>
      <header className={styles.bar}>
        <Title3>Screening queues</Title3>
        {requisitions && (
          <Dropdown
            className={styles.picker}
            aria-label="Requisition"
            placeholder="Choose a requisition"
            value={current ? label(current) : ''}
            selectedOptions={reqId ? [reqId] : []}
            onOptionSelect={(_, d) => setReqId(d.optionValue ?? null)}
          >
            {requisitions.map((r) => (
              <Option key={r.id} value={r.id} text={label(r)}>
                {label(r)}
              </Option>
            ))}
          </Dropdown>
        )}
        <Toolbar>
          <Button appearance="subtle" icon={<ArrowClockwise20Regular />} onClick={() => setReloadKey((k) => k + 1)}>
            Refresh
          </Button>
        </Toolbar>
      </header>
      {error && (
        <MessageBar intent="error" className={styles.center}>
          <MessageBarBody>{error}</MessageBarBody>
        </MessageBar>
      )}
      {!requisitions && !error && <Spinner className={styles.center} label="Loading requisitions" />}
      {reqId && (
        <ScreeningQueues
          key={reqId}
          data={data}
          requisitionId={reqId}
          actorId={actorId}
          initialCandidateId={reqId === launch.reqId ? launch.candidateId : null}
          reloadKey={reloadKey}
        />
      )}
    </div>
  );
}

function label(r: Requisition): string {
  return `${r.code} ${r.name}${r.status ? ` (${r.status})` : ''}`;
}
