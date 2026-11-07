import {
  Body1,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  MessageBar,
  MessageBarBody,
  Spinner,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { ArrowLeft16Regular } from '@fluentui/react-icons';
import { useEffect, useMemo, useState } from 'react';
import { DecisionBar } from '../components/page/Page';
import { usePage } from '../components/page/styles';
import { Chip, PriorityChip, type ChipKind } from '../components/ui/Chip';
import { C } from '../components/ui/colors';
import { RatingSegment, StatusBanner } from '../components/ui/Parts';
import type { Rating, Rubric, ScorecardContent, ScorecardDetail, ScorecardEntry, TaOsData } from '../data/types';
import { RATINGS } from '../data/types';
import { RATING_WORD, formatDue, formatWhen } from '../domain/format';
import { shortLabel } from '../domain/screening';
import { initialEntries, saveScorecard, scorecardSections, submitProblems } from '../domain/scorecards';

const useStyles = makeStyles({
  back: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    color: C.link,
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '13px',
    cursor: 'pointer',
    ':hover': { textDecoration: 'underline' },
  },
  head: { display: 'flex', alignItems: 'flex-end', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  headText: { flex: '1 1 480px', display: 'flex', flexDirection: 'column', gap: '4px' },
  h2: { fontSize: '22px', lineHeight: '28px', fontWeight: tokens.fontWeightBold, margin: 0 },
  progress: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' },
  track: { width: '160px', height: '6px', borderRadius: '3px', backgroundColor: '#E1E1E1', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: C.text },
  layout: { display: 'grid', gridTemplateColumns: '240px minmax(0, 1fr)', gap: '20px', alignItems: 'start' },
  rail: { position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', gap: '2px', padding: '8px', backgroundColor: '#FFFFFF', border: `1px solid ${C.border}`, borderRadius: '8px' },
  railHead: { padding: '6px 10px', fontSize: '12px', fontWeight: tokens.fontWeightSemibold, textTransform: 'uppercase', letterSpacing: '0.03em', color: C.muted },
  jump: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    padding: '8px 10px',
    border: 'none',
    borderRadius: '6px',
    background: 'none',
    font: 'inherit',
    fontSize: '13px',
    textAlign: 'left',
    cursor: 'pointer',
    ':hover': { backgroundColor: C.selectedRow },
  },
  form: { display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 },
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, padding: '20px', scrollMarginTop: '12px' },
  cardHead: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  h3: { fontSize: '15px', lineHeight: '22px', fontWeight: tokens.fontWeightBold, margin: 0, flex: '1 1 320px' },
  ask: { display: 'flex', flexDirection: 'column', gap: '6px' },
  rubric: { padding: '10px 14px', borderRadius: '6px', backgroundColor: C.info, border: `1px solid ${C.infoBanner.border}` },
  levels: { margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '4px', color: C.muted },
  muted: { color: C.muted },
  barText: { display: 'flex', flexDirection: 'column', gap: '2px' },
  linkButton: { background: 'none', border: 'none', padding: 0, font: 'inherit', color: C.link, cursor: 'pointer', ':hover': { textDecoration: 'underline' } },
});

const RUBRIC_KEY: Record<Rating, keyof Rubric> = {
  '1 Below bar': 'belowBar',
  '2 Partly meets': 'partlyMeets',
  '3 Meets': 'meets',
  '4 Exceeds': 'exceeds',
};

const RATED: Record<Rating, ChipKind> = { '1 Below bar': 'notMet', '2 Partly meets': 'partly', '3 Meets': 'met', '4 Exceeds': 'met' };

type Message = { intent: 'success' | 'error'; text: string };

/** One interviewer's scorecard: their own ratings, one criterion at a time. Never shows anyone else's. */
export function MyScorecards({
  data,
  requisitionId,
  actorId,
  reloadKey,
  initialScorecardId = null,
  onBack,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  initialScorecardId?: string | null;
  /** Back to My interviews. */
  onBack?: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [cards, setCards] = useState<ScorecardDetail[] | null>(null);
  const [newestKit, setNewestKit] = useState<{ version: number; publishedAt: string | null } | null>(null);
  const [cardId, setCardId] = useState<string | null>(initialScorecardId);
  const [content, setContent] = useState<ScorecardContent | null>(null);
  const [entries, setEntries] = useState<ScorecardEntry[]>([]);
  const [notes, setNotes] = useState('');
  const [rubricOpen, setRubricOpen] = useState<Set<string>>(new Set());
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    Promise.all([data.listMyScorecards(requisitionId, actorId), data.listKits(requisitionId)])
      .then(([rows, kits]) => {
        if (cancelled) return;
        setCards(rows);
        setCardId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
        const newest = kits.filter((k) => k.status === 'Published').sort((a, b) => b.version - a.version)[0];
        setNewestKit(newest ? { version: newest.version, publishedAt: newest.publishedAt } : null);
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, actorId, reloadKey, loads]);

  const card = cards?.find((c) => c.id === cardId) ?? null;

  useEffect(() => {
    if (!card) return;
    let cancelled = false;
    data
      .loadScorecard(requisitionId, card)
      .then((c) => {
        if (cancelled) return;
        setContent(c);
        setEntries(initialEntries(scorecardSections(c, card.candidateId), c.entries));
        setNotes(card.overallNotes ?? '');
      })
      .catch((e: unknown) => !cancelled && setMessage({ intent: 'error', text: errorText(e) }));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, card]);

  const sections = useMemo(() => (content && card ? scorecardSections(content, card.candidateId) : []), [content, card]);

  if (!actorId || !cards) {
    return (
      <div className={page.root}>
        <Spinner label="Loading your scorecard" />
      </div>
    );
  }
  if (cards.length === 0) {
    return (
      <div className={page.root}>
        <div className={page.page}>
          <Body1>You have no scorecards on this requisition. The recruiter assigns interviewers from the Ratings tab.</Body1>
        </div>
      </div>
    );
  }

  const readOnly = card?.submitted ?? true;
  const setEntry = (criterionId: string, change: Partial<ScorecardEntry>) =>
    setEntries((current) => current.map((e) => (e.criterionId === criterionId ? { ...e, ...change } : e)));

  const save = async (submit: boolean) => {
    if (!card) return;
    setBusy(true);
    setMessage(null);
    try {
      await saveScorecard(data, { requisitionId, card, sections, entries, overallNotes: notes, submit });
      setMessage({ intent: 'success', text: submit ? `Scorecard for ${card.candidateCode} submitted.` : 'Draft saved.' });
      if (!submit) setSavedAt(new Date().toISOString());
      setConfirming(false);
      setLoads((n) => n + 1);
    } catch (e) {
      setConfirming(false);
      setMessage({ intent: 'error', text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const problems = submitProblems(sections, entries);
  const rated = sections.filter((s) => entries.find((e) => e.criterionId === s.criterionId)?.rating).length;
  const next = sections.find((s) => !entries.find((e) => e.criterionId === s.criterionId)?.rating);
  const anchor = (id: string) => `criterion-${id}`;
  const jump = (id: string) => document.getElementById(anchor(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const older = card && newestKit && card.kitVersion < newestKit.version && !card.submitted;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {onBack && (
          <button type="button" className={styles.back} onClick={onBack}>
            <ArrowLeft16Regular aria-hidden /> My interviews
          </button>
        )}
        {message && (
          <MessageBar intent={message.intent}>
            <MessageBarBody>{message.text}</MessageBarBody>
          </MessageBar>
        )}
        {card && (
          <div className={styles.head}>
            <div className={styles.headText}>
              <h2 className={styles.h2}>Scorecard · {card.candidateCode}</h2>
              <Caption1 className={styles.muted}>
                Interview kit v{card.kitVersion}
                {card.dueAt && !card.submitted ? ` · due ${formatDue(card.dueAt)}` : ''}
                {card.submitted && card.submittedAt ? ` · submitted ${formatWhen(card.submittedAt)}; it can no longer be changed` : ''} · Your ratings are your own; this page
                never shows other interviewers' scorecards.
              </Caption1>
            </div>
            <div className={styles.progress} aria-label="Progress">
              <Text weight="semibold">
                {rated} of {sections.length} rated
              </Text>
              <div className={styles.track} role="progressbar" aria-valuemin={0} aria-valuemax={sections.length} aria-valuenow={rated}>
                <div className={styles.fill} style={{ width: `${sections.length ? (rated / sections.length) * 100 : 0}%` }} />
              </div>
            </div>
          </div>
        )}
        {older && (
          <StatusBanner tone="waiting" lead={`Kit v${card.kitVersion}`}>
            This scorecard was issued on kit v{card.kitVersion}. Kit v{newestKit.version} was published{newestKit.publishedAt ? ` ${formatWhen(newestKit.publishedAt)}` : ''}. Keep going on v
            {card.kitVersion}, or ask the recruiter to re-issue it on v{newestKit.version} before you start.
          </StatusBanner>
        )}
        {cards.length > 1 && (
          <Caption1 className={styles.muted}>
            Your other scorecards here:{' '}
            {cards
              .filter((c) => c.id !== card?.id)
              .map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ', '}
                  <button type="button" className={styles.linkButton} onClick={() => setCardId(c.id)}>
                    {c.candidateCode}
                  </button>
                </span>
              ))}
          </Caption1>
        )}
        {card && content && (
          <div className={styles.layout}>
            <nav className={styles.rail} aria-label="Criteria">
              <div className={styles.railHead}>Criteria</div>
              {sections.map((s, i) => {
                const r = entries.find((e) => e.criterionId === s.criterionId)?.rating ?? null;
                return (
                  <button key={s.criterionId} type="button" className={styles.jump} onClick={() => jump(s.criterionId)} title={s.criterion}>
                    <span>
                      {i + 1} · {shortLabel(s.criterion)}
                      {!s.mustHave && <span className={styles.muted}> (nice)</span>}
                    </span>
                    {r ? (
                      <Chip kind={RATED[r]} size="small">
                        {r[0]} {RATING_WORD[r].split(' ')[0]}
                      </Chip>
                    ) : (
                      <Caption1 className={styles.muted}>Not rated</Caption1>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className={styles.form}>
              {sections.map((s, i) => {
                const entry = entries.find((e) => e.criterionId === s.criterionId);
                const rubric = s.questions[0]?.rubric;
                const showAll = rubricOpen.has(s.criterionId);
                return (
                  <section key={s.criterionId} id={anchor(s.criterionId)} className={mergeClasses(page.card, styles.card)} aria-label={`Criterion ${s.criterion}`}>
                    <div className={styles.cardHead}>
                      <h3 className={styles.h3}>
                        {i + 1} · {s.criterion}
                      </h3>
                      <PriorityChip mustHave={s.mustHave} />
                      {entry?.rating ? <Chip kind="neutral">Rated</Chip> : next?.criterionId === s.criterionId && !readOnly ? <Chip kind="dueSoon">Next</Chip> : null}
                    </div>
                    <div className={styles.ask}>
                      {s.questions.map((q) => (
                        <Body1 key={q.id}>
                          <Text weight="semibold">Ask:</Text> {q.text}
                        </Body1>
                      ))}
                      {s.probes.map((q) => (
                        <Body1 key={q.id}>
                          <Text weight="semibold">Probe:</Text> {q.text}
                          {q.gapReason && <Caption1 className={styles.muted}> ({q.gapReason})</Caption1>}
                        </Body1>
                      ))}
                    </div>
                    <RatingSegment
                      label={`Rating for ${s.criterion}`}
                      value={entry?.rating ?? null}
                      disabled={readOnly}
                      onChange={(r) => setEntry(s.criterionId, { rating: r })}
                    />
                    {rubric && entry?.rating && (
                      <div className={styles.rubric}>
                        <Text weight="semibold">{entry.rating}:</Text> {rubric[RUBRIC_KEY[entry.rating]]}
                      </div>
                    )}
                    {rubric && (
                      <div>
                        <button
                          type="button"
                          className={styles.linkButton}
                          aria-expanded={showAll}
                          onClick={() =>
                            setRubricOpen((cur) => {
                              const n = new Set(cur);
                              if (n.has(s.criterionId)) n.delete(s.criterionId);
                              else n.add(s.criterionId);
                              return n;
                            })
                          }
                        >
                          {showAll ? 'Hide rubric levels' : 'Show all four rubric levels'}
                        </button>
                        {showAll && (
                          <ol className={styles.levels}>
                            {RATINGS.map((r) => (
                              <li key={r}>
                                <Text weight="semibold">{RATING_WORD[r]}:</Text> {rubric[RUBRIC_KEY[r]]}
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}
                    <Field label={`Evidence heard${entry?.rating ? ' · required' : ''}`}>
                      <Textarea
                        value={entry?.evidenceHeard ?? ''}
                        maxLength={2000}
                        disabled={readOnly}
                        placeholder={`What the candidate said that supports a ${entry?.rating?.[0] ?? 'rating'}`}
                        onChange={(_, d) => setEntry(s.criterionId, { evidenceHeard: d.value })}
                      />
                    </Field>
                  </section>
                );
              })}
              <section className={mergeClasses(page.card, styles.card)} aria-label="Overall notes">
                <Field label="Overall notes">
                  <Textarea value={notes} maxLength={4000} disabled={readOnly} onChange={(_, d) => setNotes(d.value)} />
                </Field>
              </section>
            </div>
          </div>
        )}
      </div>
      {card && content && !readOnly && (
        <DecisionBar
          label="Scorecard"
          text={
            <div className={styles.barText}>
              <Text weight="semibold">
                {rated} of {sections.length} rated
                {next ? ` · next unrated: ${shortLabel(next.criterion)}` : ''}
                {savedAt ? ` · draft saved ${formatWhen(savedAt)}` : ''}
              </Text>
              <Caption1 className={styles.muted}>{problems.length === 0 ? 'Ready to submit. Nice-to-haves are rated the same way but never block an outcome.' : problems[0]}</Caption1>
            </div>
          }
        >
          <Button appearance="secondary" disabled={busy} onClick={() => void save(false)}>
            Save draft
          </Button>
          <Button appearance="primary" disabled={busy || problems.length > 0} onClick={() => setConfirming(true)}>
            Submit scorecard
          </Button>
        </DecisionBar>
      )}
      {confirming && card && (
        <Dialog open onOpenChange={(_, d) => !d.open && setConfirming(false)}>
          <DialogSurface>
            <DialogBody>
              <DialogTitle>Submit your scorecard for {card.candidateCode}</DialogTitle>
              <DialogContent>
                <Body1>Once submitted, your ratings cannot be changed. The hiring manager then sees them next to the other interviewers'.</Body1>
              </DialogContent>
              <DialogActions>
                <Button appearance="secondary" disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button appearance="primary" disabled={busy} onClick={() => void save(true)}>
                  Submit scorecard
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </div>
  );
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
