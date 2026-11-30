import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { bandChip, type FitSummary } from '../../domain/fitSummary';
import type { MatchBar } from '../../domain/pipeline';
import { T } from '../../tokens';
import { Chip } from '../ui/Chip';

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', gap: '14px', padding: `20px ${T.space.cardPadding}`, backgroundColor: T.color.surface, border: `1px solid ${T.color.border}`, borderRadius: T.radius.card },
  label: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' },
  title: { margin: 0, fontSize: '17px', lineHeight: '24px', fontWeight: 700 },
  meaning: { color: T.color.muted },
  rows: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: '4px 16px', alignItems: 'center', padding: '10px 0', borderTop: `1px solid ${T.color.divider}` },
  rowLabel: { fontWeight: 600 },
  rowDetail: { fontSize: T.type.meta, color: T.color.muted },
  marks: { display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '220px', justifyContent: 'flex-end' },
  mark: { width: '12px', height: '12px', borderRadius: '50%', boxSizing: 'border-box' },
  met: { backgroundColor: T.color.matchBar.met },
  partly: { backgroundColor: T.color.matchBar.partly },
  unclear: { backgroundColor: T.color.surface, border: `1.5px solid ${T.color.matchBar.unclearOutline}` },
  notRun: { backgroundColor: T.color.matchBar.notRun },
  check: { margin: '6px 0 0', paddingLeft: '18px', fontSize: T.type.meta, display: 'flex', flexDirection: 'column', gap: '2px' },
  foot: { display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center', justifyContent: 'space-between' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
  note: { fontSize: T.type.label, color: T.color.muted },
});

const WORD: Record<MatchBar, string> = { met: 'met', partly: 'partly met', unclear: 'unclear', notRun: 'not matched' };
const SHOWN = 5;

/**
 * The fit summary (ADR 0021): the band the AI match sorted the candidate into, the counts behind it, and what is left
 * to check. Each row's marks are a picture of its counts, which say the same in words. It is not a score: there is no
 * number or grade for the candidate, no advice to move them, and no place among other candidates.
 */
export function FitSummaryCard({ code, fit, onOpenEvidence }: { code: string; fit: FitSummary; /** Opens the quotes behind the counts; absent on the page that already shows them. */ onOpenEvidence?: () => void }) {
  const styles = useStyles();
  const chip = bandChip(fit.band);
  return (
    <section className={styles.card} aria-label={`Fit summary for ${code}`}>
      <div>
        <div className={styles.label}>Fit summary</div>
        <div className={styles.head}>
          <h2 className={styles.title}>{fit.band ?? 'AI match'}</h2>
          {chip && (
            <Chip kind={chip.kind} size="small">
              Sorted by AI
            </Chip>
          )}
        </div>
        <div className={styles.meaning}>{fit.meaning}</div>
      </div>
      <ul className={styles.rows}>
        {fit.rows.map((r) => (
          <li key={r.label} className={styles.row}>
            <div>
              <div className={styles.rowLabel}>{r.label}</div>
              <div className={styles.rowDetail}>{r.detail}</div>
            </div>
            <div className={styles.marks} role="img" aria-label={`${r.label}: ${r.marks.map((m) => WORD[m]).join(', ')}`}>
              {r.marks.map((m, i) => (
                <span key={i} className={mergeClasses(styles.mark, styles[m])} />
              ))}
            </div>
          </li>
        ))}
      </ul>
      {fit.toCheck.length > 0 && (
        <div>
          <div className={styles.rowLabel}>To check with the candidate</div>
          <ul className={styles.check}>
            {fit.toCheck.slice(0, SHOWN).map((c) => (
              <li key={c}>{c}</li>
            ))}
            {fit.toCheck.length > SHOWN && <li>and {fit.toCheck.length - SHOWN} more</li>}
          </ul>
        </div>
      )}
      <div className={styles.foot}>
        {onOpenEvidence ? (
          <button type="button" className={styles.link} onClick={onOpenEvidence}>
            See the quotes behind this
          </button>
        ) : (
          <span />
        )}
        <span className={styles.note}>A summary of the evidence: no number or grade, and candidates are put in no order. A person decides.</span>
      </div>
    </section>
  );
}
