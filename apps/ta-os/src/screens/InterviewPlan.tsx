import { MessageBar, MessageBarBody, Spinner } from '@fluentui/react-components';
import { useEffect, useState } from 'react';
import { LevelsPanel } from '../components/kit/LevelsPanel';
import { usePage } from '../components/page/styles';
import type { InterviewLevel, InterviewRow, TaOsData } from '../data/types';

type Message = { intent: 'success' | 'error'; text: string };

/**
 * The requisition's Interviews tab (ADR 0011, 0014, 0015): the rounds every shortlisted candidate goes through, with the
 * recruiter screen and its screening form. No interview kit: interviewers give a recommendation and feedback, and each
 * candidate's interviews are scheduled on their own Interviews tab.
 */
export function InterviewPlan({ data, requisitionId, reloadKey }: { data: TaOsData; requisitionId: string; reloadKey: number }) {
  const page = usePage();
  const [levels, setLevels] = useState<InterviewLevel[] | null>(null);
  const [interviews, setInterviews] = useState<InterviewRow[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([data.listLevels(requisitionId), data.listInterviews(requisitionId)])
      .then(([l, v]) => {
        if (cancelled) return;
        setLevels(l);
        setInterviews(v);
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey, loads]);

  return (
    <div className={page.root}>
      <div className={page.page}>
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {!levels ? (
          <Spinner label="Loading the interview rounds" />
        ) : (
          <LevelsPanel
            data={data}
            requisitionId={requisitionId}
            levels={levels}
            interviews={interviews}
            onChanged={(text) => {
              setMessage({ intent: 'success', text });
              setLoads((n) => n + 1);
            }}
          />
        )}
      </div>
    </div>
  );
}
