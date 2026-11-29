import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { Chat24Filled, Dismiss20Regular, Send20Filled } from '@fluentui/react-icons';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { TaOsData } from '../../data/types';
import { ASSISTANT_PROMPT, SUGGESTIONS, answer, factsFor, fromAi, historyFor, intentOf, type Reply, type ReplyLink } from '../../domain/assistant';
import { startAction, type PendingTarget } from '../../domain/home';
import { T } from '../../tokens';
import { Chip } from '../ui/Chip';
import { ChainProgress, RequisitionDraftCard } from './ChatCards';

const focusRing = { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px' };

const useStyles = makeStyles({
  launcher: {
    position: 'fixed',
    right: '24px',
    bottom: '24px',
    zIndex: 1000,
    width: '56px',
    height: '56px',
    borderRadius: '50%',
    border: 'none',
    backgroundColor: T.color.accent,
    color: T.color.surface,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    boxShadow: '0 6px 20px rgba(22, 24, 29, 0.22)',
    ':hover': { backgroundColor: T.color.accentHover },
    ':focus-visible': focusRing,
  },
  panel: {
    position: 'fixed',
    right: '24px',
    bottom: '24px',
    zIndex: 1000,
    width: '400px',
    maxWidth: 'calc(100vw - 32px)',
    height: '600px',
    maxHeight: 'calc(100vh - 48px)',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: T.color.surface,
    border: `1px solid ${T.color.border}`,
    borderRadius: T.radius.card,
    boxShadow: '0 16px 48px rgba(22, 24, 29, 0.24)',
    overflow: 'hidden',
  },
  head: { flexShrink: 0, display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 12px 14px 16px', backgroundColor: T.color.accent, color: T.color.surface },
  headText: { flex: 1, minWidth: 0 },
  headTitle: { display: 'flex', alignItems: 'center', gap: '8px', margin: 0, fontSize: T.type.sectionHeading, lineHeight: '22px', fontWeight: 700 },
  headSub: { fontSize: T.type.label, opacity: 0.9 },
  close: {
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    border: 'none',
    background: 'none',
    color: 'inherit',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    ':hover': { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
    ':focus-visible': { outline: `2px solid ${T.color.surface}`, outlineOffset: '1px' },
  },
  log: { flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', backgroundColor: T.color.ground },
  row: { display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '88%', alignSelf: 'flex-start' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  wide: { maxWidth: '100%', alignSelf: 'stretch' },
  who: { fontSize: T.type.label, color: T.color.muted },
  bubble: { padding: '10px 12px', borderRadius: '14px 14px 14px 4px', backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, overflowWrap: 'anywhere' },
  bubbleMine: { borderRadius: '14px 14px 4px 14px', backgroundColor: T.color.accent, border: `1px solid ${T.color.accent}`, color: T.color.surface },
  bubbleOff: { backgroundColor: T.color.warningPanel.bg, border: `1px solid ${T.color.warningPanel.border}` },
  title: { fontWeight: 600, marginBottom: '4px' },
  lines: { margin: 0, padding: 0, listStyleType: 'none', display: 'flex', flexDirection: 'column', gap: '6px' },
  links: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' },
  pill: {
    minHeight: '32px',
    padding: '4px 12px',
    borderRadius: T.radius.chip,
    border: `1px solid ${T.color.accentPanelBorder}`,
    backgroundColor: T.color.surface,
    color: T.color.status.info.text,
    font: 'inherit',
    fontSize: T.type.meta,
    fontWeight: 600,
    cursor: 'pointer',
    ':hover': { backgroundColor: T.color.accentTint },
    ':focus-visible': focusRing,
    ':disabled': { opacity: 0.6, cursor: 'default' },
  },
  pillPrimary: { backgroundColor: T.color.accent, border: `1px solid ${T.color.accent}`, color: T.color.surface, ':hover': { backgroundColor: T.color.accentHover } },
  typing: { color: T.color.muted, fontStyle: 'italic' },
  foot: { flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 12px 10px', borderTop: `1px solid ${T.color.divider}` },
  suggestions: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
  form: { display: 'flex', gap: '8px', alignItems: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: T.size.control,
    maxHeight: '120px',
    boxSizing: 'border-box',
    padding: '11px 14px',
    borderRadius: '22px',
    resize: 'none',
    lineHeight: '20px',
    border: `1px solid ${T.color.inputBorder}`,
    font: 'inherit',
    color: T.color.ink,
    backgroundColor: T.color.surface,
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '0' },
  },
  send: {
    flexShrink: 0,
    width: T.size.control,
    height: T.size.control,
    borderRadius: '50%',
    border: 'none',
    backgroundColor: T.color.accent,
    color: T.color.surface,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    ':hover': { backgroundColor: T.color.accentHover },
    ':focus-visible': focusRing,
    ':disabled': { backgroundColor: T.color.status.neutral.bg, color: T.color.muted, cursor: 'default' },
  },
  note: { fontSize: T.type.label, color: T.color.muted, textAlign: 'center' },
});

type Message =
  | { id: number; from: 'you'; text: string }
  | { id: number; from: 'assistant'; reply: Reply; /** Why the fixed rules answered. */ note?: string; /** A job description pasted with a request to open a requisition. */ jdText?: string }
  /** The chain on one requisition, followed live. */
  | { id: number; from: 'progress'; reqId: string };

// What a pasted message has to hold to be taken as the job description itself.
const JD_PASTE_CHARS = 400;
// The prompt reads the start of a long message; the whole of a pasted job description goes into the draft instead.
const QUESTION_CHARS = 2000;

const textOf = (r: Reply) => r.sent ?? [r.title, ...r.lines].filter(Boolean).join('\n');

const WELCOME: Reply = {
  title: 'Hello. Ask me about a requisition.',
  lines: ['I can tell you what is pending and where a requisition stands, open a new requisition from a description or a pasted job description, and start market research.', 'Questions about pay and the market need the TA OS assistant in Teams.'],
  links: [],
  live: true,
};

/**
 * The in-app assistant (ADR 0018): a chat button at the bottom right of every page, which opens a chat panel. It
 * stands in for the TA OS assistant in Teams until that one is published. An AI Builder prompt writes each answer
 * from the case file as it is now, with people sent as tokens; a market question is never sent to it, and when the
 * prompt cannot answer, the fixed rules do. Two things can be started from it, each by a person's click (ADR 0019):
 * a new requisition, from a draft the person checks, and market research for one. It decides nothing: every decision
 * is still made on the app's pages. The conversation is kept while the panel is closed and gone on a refresh.
 */
export function AssistantChat({
  data,
  actorId,
  onOpenRequisition,
  onNewRequisition,
  onRequisitionCreated,
}: {
  data: TaOsData;
  actorId: string | null;
  onOpenRequisition: (reqId: string, target?: PendingTarget) => void;
  onNewRequisition: () => void;
  /** Told when a requisition was created from the chat, so the pages behind it list it. */
  onRequisitionCreated?: () => void;
}) {
  const styles = useStyles();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: 'assistant', reply: WELCOME }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const nextId = useRef(1);
  // Focus goes back to the button only after a close, not when the app first shows it.
  const wasOpen = useRef(false);

  useEffect(() => {
    if (isOpen) input.current?.focus();
    else if (wasOpen.current) launcher.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    // A draft to fill in is shown from its top; anything else, from the newest line.
    const last = messages[messages.length - 1];
    const draft = last?.from === 'assistant' && last.reply.draft ? [...(log.current?.querySelectorAll('[data-draft]') ?? [])].at(-1) : null;
    if (draft) draft.scrollIntoView?.({ block: 'start' });
    else end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages, busy, isOpen]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setMessages((m) => [...m, { id: nextId.current++, from: 'you', text: q }]);
    const earlier = messages
      .slice(1)
      .flatMap((m) => (m.from === 'progress' ? [] : [m.from === 'you' ? { from: m.from, text: m.text.slice(0, 500) } : { from: m.from, text: textOf(m.reply) }]));
    let reply: Reply;
    let note: string | undefined;
    try {
      // Read again for every question, so the answer is the case file as it is now.
      const context = { homes: await data.loadAllRequisitions(), viewerId: actorId, now: new Date() };
      const intent = intentOf(q);
      const byRules = (): Reply => ({ ...answer(intent, context), source: 'rules' });
      if (intent.kind === 'market' || intent.kind === 'fetch') {
        // A labour-market question never reaches the prompt: no figure can come back that no source stands behind.
        // Starting the research is the app's own action, offered as a button; the prompt starts nothing.
        reply = byRules();
      } else {
        const facts = factsFor(context);
        let ai: Reply | null = null;
        let why = 'its answer was not in the agreed shape';
        try {
          const out = await data.askAssistant({ question: facts.mask(q).slice(0, QUESTION_CHARS), historyJson: historyFor(earlier, facts.mask), factsJson: facts.json });
          if (out.result === 'ok') ai = fromAi(out.answer, facts);
          else why = out.message || 'the prompt did not answer';
        } catch (e) {
          why = e instanceof Error ? e.message : String(e);
        }
        reply = ai ?? byRules();
        if (!ai) note = `The AI answer was not available (${why}), so this one is by fixed rules.`;
      }
    } catch (e) {
      reply = { title: 'I could not read the case file', lines: [e instanceof Error ? e.message : String(e)], links: [], live: false };
    }
    setMessages((m) => [...m, { id: nextId.current++, from: 'assistant', reply, note, jdText: reply.draft && q.length > JD_PASTE_CHARS ? q : undefined }]);
    setBusy(false);
    input.current?.focus();
  };
  const say = (reply: Reply) => setMessages((m) => [...m, { id: nextId.current++, from: 'assistant', reply }]);
  const follows = (reqId: string) => setMessages((m) => [...m, { id: nextId.current++, from: 'progress', reqId }]);
  // The one click that starts market research: the same request as Refetch on the Market page.
  const fetchMarket = async (confirm: NonNullable<Reply['confirm']>) => {
    setBusy(true);
    try {
      await startAction(data, confirm.reqId, await data.readRun(confirm.reqId), 'Fetch market data');
      say({ title: `Market research started for ${confirm.code}`, lines: ['The brief is built when the assistant answers; this follows it.'], links: [], live: true });
      follows(confirm.reqId);
    } catch (e) {
      say({ title: `Market research did not start for ${confirm.code}`, lines: [e instanceof Error ? e.message : String(e)], links: [], live: false });
    } finally {
      setBusy(false);
    }
  };
  const created = (reqId: string, title: string) => {
    say({ title: `${title} is created`, lines: ['I am reading the job description. The criteria and the market research follow by themselves; you are asked when a draft is ready.'], links: [], live: true });
    follows(reqId);
    onRequisitionCreated?.();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(text);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setIsOpen(false);
  };
  // Enter sends; Shift+Enter starts a new line, for a pasted job description.
  const onInputKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void ask(text);
    }
  };
  // A link leaves the chat for the page it names; the conversation is there when the panel opens again.
  const follow = (l: ReplyLink) => {
    setIsOpen(false);
    onOpenRequisition(l.reqId, l.target);
  };
  const startNew = () => {
    setIsOpen(false);
    onNewRequisition();
  };

  if (!isOpen)
    return (
      <button ref={launcher} type="button" className={styles.launcher} aria-label="Open the assistant" aria-expanded={false} title="Assistant" onClick={() => setIsOpen(true)}>
        <Chat24Filled aria-hidden />
      </button>
    );

  return (
    <section className={styles.panel} role="dialog" aria-label="Assistant" onKeyDown={onKeyDown}>
      <header className={styles.head}>
        <div className={styles.headText}>
          <h2 className={styles.headTitle}>
            Assistant <Chip kind="aiDraft" size="small">AI answers</Chip>
          </h2>
          <div className={styles.headSub}>AI writes the answers from the case file. People decide.</div>
        </div>
        <button type="button" className={styles.close} aria-label="Close the assistant" onClick={() => setIsOpen(false)}>
          <Dismiss20Regular aria-hidden />
        </button>
      </header>
      <div ref={log} className={styles.log} role="log" aria-live="polite" aria-label="Conversation">
        {messages.map((m) =>
          m.from === 'progress' ? (
            <div key={m.id} className={mergeClasses(styles.row, styles.wide)}>
              <ChainProgress data={data} reqId={m.reqId} onOpen={() => follow({ label: '', reqId: m.reqId })} />
            </div>
          ) : m.from === 'you' ? (
            <div key={m.id} className={mergeClasses(styles.row, styles.mine)}>
              <div className={mergeClasses(styles.bubble, styles.bubbleMine)}>{m.text.length > JD_PASTE_CHARS ? `${m.text.slice(0, JD_PASTE_CHARS)}…` : m.text}</div>
            </div>
          ) : (
            <div key={m.id} className={mergeClasses(styles.row, m.reply.draft && styles.wide)} data-draft={m.reply.draft ? '' : undefined}>
              <span className={styles.who} title={m.reply.source === 'ai' ? ASSISTANT_PROMPT : undefined}>
                {m.reply.source === 'ai' ? 'Assistant · AI answer' : 'Assistant'}
              </span>
              <div className={mergeClasses(styles.bubble, !m.reply.live && styles.bubbleOff)}>
                {m.reply.title && <div className={styles.title}>{m.reply.title}</div>}
                {m.reply.lines.length > 0 && (
                  <ul className={styles.lines}>
                    {m.reply.lines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}
                {(m.reply.links.length > 0 || m.reply.confirm || (m.reply.action && !m.reply.draft)) && (
                  <div className={styles.links}>
                    {m.reply.action === 'newRequisition' && !m.reply.draft && (
                      <button type="button" className={styles.pill} onClick={startNew}>
                        Open the New requisition form
                      </button>
                    )}
                    {m.reply.confirm && (
                      <button type="button" className={mergeClasses(styles.pill, styles.pillPrimary)} disabled={busy} onClick={() => void fetchMarket(m.reply.confirm!)}>
                        Fetch market data
                      </button>
                    )}
                    {m.reply.links.map((l) => (
                      <button key={`${l.reqId}:${l.label}`} type="button" className={styles.pill} onClick={() => follow(l)}>
                        {l.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {m.reply.draft && <RequisitionDraftCard data={data} actorId={actorId} draft={m.reply.draft} jdText={m.jdText ?? ''} onCreated={created} onOpenForm={startNew} />}
              {m.note && <span className={styles.who}>{m.note}</span>}
            </div>
          ),
        )}
        {busy && (
          <div className={styles.row}>
            <div className={mergeClasses(styles.bubble, styles.typing)}>Thinking…</div>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className={styles.foot}>
        <div className={styles.suggestions} role="group" aria-label="Suggested questions">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className={styles.pill} disabled={busy} onClick={() => void ask(s)}>
              {s}
            </button>
          ))}
        </div>
        <form className={styles.form} onSubmit={submit}>
          <textarea
            ref={input}
            className={styles.input}
            aria-label="Your question"
            placeholder="Ask, or describe a new requisition"
            rows={Math.min(4, Math.max(1, text.split('\n').length))}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onInputKey}
          />
          <button type="submit" className={styles.send} aria-label="Send" disabled={busy || !text.trim()}>
            <Send20Filled aria-hidden />
          </button>
        </form>
        <div className={styles.note}>Nothing here decides anything. Decisions are made on the requisition&apos;s pages.</div>
      </div>
    </section>
  );
}
