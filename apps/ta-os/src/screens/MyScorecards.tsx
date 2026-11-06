import {
  Badge,
  Body1,
  Button,
  Caption1,
  Card,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Field,
  MessageBar,
  MessageBarBody,
  Radio,
  RadioGroup,
  Spinner,
  Subtitle2,
  Text,
  Textarea,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../components/home/format';
import type { Rating, Rubric, ScorecardContent, ScorecardDetail, ScorecardEntry, TaOsData } from '../data/types';
import { RATINGS } from '../data/types';
import { initialEntries, saveScorecard, scorecardSections, submitProblems } from '../domain/scorecards';

const RUBRIC_KEY: Record<Rating, keyof Rubric> = {
  '1 Below bar': 'belowBar',
  '2 Partly meets': 'partlyMeets',
  '3 Meets': 'meets',
  '4 Exceeds': 'exceeds',
};

const useStyles = makeStyles({
  root: { flex: 1, overflowY: 'auto', padding: tokens.spacingHorizontalL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  layout: { display: 'grid', gridTemplateColumns: '220px 1fr', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}` },
  form: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, maxWidth: '900px' },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  ask: { margin: 0, paddingLeft: tokens.spacingHorizontalXL, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  muted: { color: tokens.colorNeutralForeground3 },
  footer: {
    position: 'sticky',
    bottom: 0,
    display: 'flex',
    gap: tokens.spacingHorizontalM,
    alignItems: 'center',
    flexWrap: 'wrap',
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground1,
    borderTop: `1px solid ${tokens.colorNeutralStroke2}`,
  },
  spacer: { flex: 1 },
});

type Message = { intent: 'success' | 'error'; text: string };

export function MyScorecards({
  data,
  requisitionId,
  actorId,
  reloadKey,
  initialScorecardId = null,
}: {
  data: TaOsData;
  requisitionId: string;
  actorId: string | null;
  reloadKey: number;
  initialScorecardId?: string | null;
}) {
  const styles = useStyles();
  const [cards, setCards] = useState<ScorecardDetail[] | null>(null);
  const [cardId, setCardId] = useState<string | null>(initialScorecardId);
  const [content, setContent] = useState<ScorecardContent | null>(null);
  const [entries, setEntries] = useState<ScorecardEntry[]>([]);
  const [notes, setNotes] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    if (!actorId) return;
    let cancelled = false;
    data
      .listMyScorecards(requisitionId, actorId)
      .then((rows) => {
        if (cancelled) return;
        setCards(rows);
        setCardId((current) => (current && rows.some((r) => r.id === current) ? current : (rows[0]?.id ?? null)));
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

  if (!actorId || !cards) return <Spinner className={styles.root} label="Loading your scorecards" />;
  if (cards.length === 0) {
    return (
      <div className={styles.root}>
        <Body1>You have no scorecards on this requisition. The recruiter assigns interviewers from the Ratings tab.</Body1>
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

  return (
    <div className={styles.root}>
      {message && (
        <MessageBar intent={message.intent}>
          <MessageBarBody>{message.text}</MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.layout}>
        <nav className={styles.list} aria-label="My scorecards">
          {cards.map((c) => (
            <Card key={c.id} size="small" className={mergeClasses(c.id === card?.id && styles.selected)} onClick={() => setCardId(c.id)}>
              <Text weight="semibold">{c.candidateCode}</Text>
              <Caption1 className={styles.muted}>
                Kit v{c.kitVersion}
                {c.dueAt && !c.submitted ? ` · due ${formatTime(c.dueAt)}` : ''}
              </Caption1>
              <Badge appearance="tint" color={c.submitted ? 'success' : 'warning'}>
                {c.submitted ? 'Submitted' : 'Pending'}
              </Badge>
            </Card>
          ))}
        </nav>
        {card && content && (
          <div className={styles.form}>
            <Caption1 className={styles.muted}>
              Your ratings are your own: this page never shows other interviewers' scorecards.
              {readOnly && card.submittedAt ? ` Submitted ${formatTime(card.submittedAt)}; it can no longer be changed.` : ''}
            </Caption1>
            {sections.map((s) => {
              const entry = entries.find((e) => e.criterionId === s.criterionId);
              const ask = [...s.questions, ...s.probes];
              return (
                <Card key={s.criterionId} className={styles.section} aria-label={`Criterion ${s.criterion}`}>
                  <div>
                    <Subtitle2>{s.criterion}</Subtitle2>{' '}
                    <Badge appearance="tint" color={s.mustHave ? 'brand' : 'subtle'} size="small">
                      {s.mustHave ? 'Must have' : 'Nice to have'}
                    </Badge>
                  </div>
                  {ask.length > 0 && (
                    <ul className={styles.ask}>
                      {s.questions.map((q) => (
                        <li key={q.id}>
                          <Body1>{q.text}</Body1>
                        </li>
                      ))}
                      {s.probes.map((q) => (
                        <li key={q.id}>
                          <Body1>
                            <Text weight="semibold">Probe: </Text>
                            {q.text}
                          </Body1>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Field label="Rating" required={s.mustHave}>
                    <RadioGroup
                      value={entry?.rating ?? ''}
                      disabled={readOnly}
                      onChange={(_, d) => setEntry(s.criterionId, { rating: d.value as Rating })}
                    >
                      {RATINGS.map((r) => {
                        const guide = s.questions[0]?.rubric[RUBRIC_KEY[r]];
                        return <Radio key={r} value={r} label={guide ? `${r}: ${guide}` : r} />;
                      })}
                    </RadioGroup>
                  </Field>
                  <Field label="Evidence heard" hint="What the candidate said that supports your rating">
                    <Textarea
                      value={entry?.evidenceHeard ?? ''}
                      maxLength={2000}
                      disabled={readOnly}
                      onChange={(_, d) => setEntry(s.criterionId, { evidenceHeard: d.value })}
                    />
                  </Field>
                </Card>
              );
            })}
            <Field label="Overall notes">
              <Textarea value={notes} maxLength={4000} disabled={readOnly} onChange={(_, d) => setNotes(d.value)} />
            </Field>
          </div>
        )}
      </div>
      {card && content && !readOnly && (
        <div className={styles.footer}>
          <Body1 className={styles.muted}>{problems.length === 0 ? 'Ready to submit.' : problems[0]}</Body1>
          <span className={styles.spacer} />
          <Button disabled={busy} onClick={() => void save(false)}>
            Save draft
          </Button>
          <Button appearance="primary" disabled={busy || problems.length > 0} onClick={() => setConfirming(true)}>
            Submit scorecard
          </Button>
        </div>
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
