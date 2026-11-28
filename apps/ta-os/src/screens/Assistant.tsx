import { Input, makeStyles, mergeClasses } from '@fluentui/react-components';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Chip } from '../components/ui/Chip';
import { PageHead } from '../components/ui/PageHead';
import type { TaOsData } from '../data/types';
import { SUGGESTIONS, answer, intentOf, type Reply, type ReplyLink } from '../domain/assistant';
import type { PendingTarget } from '../domain/home';
import { T } from '../tokens';

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', minHeight: '420px' },
  log: { flex: 1, display: 'flex', flexDirection: 'column', gap: '14px', padding: `20px ${T.space.cardPadding}`, maxHeight: '56vh', overflowY: 'auto' },
  row: { display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '760px' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  who: { fontSize: T.type.label, fontWeight: 600, color: T.color.muted },
  bubble: { padding: '12px 14px', borderRadius: T.radius.card, border: `1px solid ${T.color.border}`, backgroundColor: T.color.surfaceSubtle, overflowWrap: 'anywhere' },
  bubbleMine: { backgroundColor: T.color.accentTint, border: `1px solid ${T.color.accentPanelBorder}` },
  bubbleOff: { backgroundColor: T.color.warningPanel.bg, border: `1px solid ${T.color.warningPanel.border}` },
  title: { fontWeight: 600, marginBottom: '4px' },
  lines: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '4px' },
  links: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' },
  foot: { display: 'flex', flexDirection: 'column', gap: '12px', padding: `16px ${T.space.cardPadding} 20px`, borderTop: `1px solid ${T.color.divider}` },
  suggestions: { display: 'flex', flexWrap: 'wrap', gap: '8px' },
  form: { display: 'flex', gap: '8px', alignItems: 'center' },
  input: { flex: 1, minHeight: T.size.control },
  note: { fontSize: T.type.meta, color: T.color.muted },
});

type Message = { id: number; from: 'you'; text: string } | { id: number; from: 'assistant'; reply: Reply };

const WELCOME: Reply = {
  title: 'Ask about a requisition',
  lines: ['I answer from this environment’s case file: what is pending, the status of a requisition, and starting a new one.', 'Market research and open questions need the TA OS assistant in Teams.'],
  links: [],
  live: true,
};

/**
 * The simulated assistant (ADR 0018): a chat page that stands in for the TA OS assistant in Teams until that one is
 * published. Each question is matched by fixed rules and answered from the case file as it is now; it reads only, and
 * every decision is still made on the app's own pages.
 */
export function Assistant({
  data,
  actorId,
  onOpenRequisition,
  onNewRequisition,
}: {
  data: TaOsData;
  actorId: string | null;
  onOpenRequisition: (reqId: string, target?: PendingTarget) => void;
  onNewRequisition: () => void;
}) {
  const page = usePage();
  const styles = useStyles();
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: 'assistant', reply: WELCOME }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setMessages((m) => [...m, { id: nextId.current++, from: 'you', text: q }]);
    let reply: Reply;
    try {
      // Read again for every question, so the answer is the case file as it is now.
      reply = answer(intentOf(q), { homes: await data.loadAllRequisitions(), viewerId: actorId, now: new Date() });
    } catch (e) {
      reply = { title: 'I could not read the case file', lines: [e instanceof Error ? e.message : String(e)], links: [], live: false };
    }
    setMessages((m) => [...m, { id: nextId.current++, from: 'assistant', reply }]);
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };
  const open = (l: ReplyLink) => onOpenRequisition(l.reqId, l.target);

  return (
    <div className={page.root}>
      <div className={page.page}>
        <PageHead
          title="Assistant"
          chip={<Chip kind="partly">Simulated</Chip>}
          sub="A stand-in for the TA OS assistant in Teams, which is not published in this environment yet. It answers from the case file by fixed rules; no AI writes these answers."
        />
        <section className={mergeClasses(page.card, styles.card)} aria-label="Simulated assistant">
          <div className={styles.log} role="log" aria-live="polite" aria-label="Conversation">
            {messages.map((m) =>
              m.from === 'you' ? (
                <div key={m.id} className={mergeClasses(styles.row, styles.mine)}>
                  <span className={styles.who}>You</span>
                  <div className={mergeClasses(styles.bubble, styles.bubbleMine)}>{m.text}</div>
                </div>
              ) : (
                <div key={m.id} className={styles.row}>
                  <span className={styles.who}>Assistant (simulated)</span>
                  <div className={mergeClasses(styles.bubble, !m.reply.live && styles.bubbleOff)}>
                    {m.reply.title && <div className={styles.title}>{m.reply.title}</div>}
                    {m.reply.lines.length > 0 && (
                      <ul className={styles.lines}>
                        {m.reply.lines.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                    {(m.reply.links.length > 0 || m.reply.action) && (
                      <div className={styles.links}>
                        {m.reply.action === 'newRequisition' && (
                          <Button compact appearance="primary" onClick={onNewRequisition}>
                            Open the New requisition form
                          </Button>
                        )}
                        {m.reply.links.map((l) => (
                          <Button key={`${l.reqId}:${l.label}`} compact onClick={() => open(l)}>
                            {l.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            <div ref={end} />
          </div>
          <div className={styles.foot}>
            <div className={styles.suggestions} role="group" aria-label="Suggested questions">
              {SUGGESTIONS.map((s) => (
                <Button key={s} compact disabled={busy} onClick={() => void ask(s)}>
                  {s}
                </Button>
              ))}
            </div>
            <form className={styles.form} onSubmit={submit}>
              <Input className={styles.input} aria-label="Your question" placeholder='Ask, for example "status of REQ-1000"' value={text} onChange={(_, d) => setText(d.value)} />
              <Button type="submit" appearance="primary" disabled={busy || !text.trim()}>
                Send
              </Button>
            </form>
            <div className={styles.note}>Nothing here decides anything: decisions are made on the requisition&apos;s own pages.</div>
          </div>
        </section>
      </div>
    </div>
  );
}
