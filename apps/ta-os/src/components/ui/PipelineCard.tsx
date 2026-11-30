import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { matchLabel, type MatchBar } from '../../domain/pipeline';
import { T } from '../../tokens';
import { Button } from './Button';
import { Chip, type ChipKind } from './Chip';

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    padding: '14px 16px',
    backgroundColor: T.color.surface,
    border: `1px solid ${T.color.border}`,
    borderRadius: T.radius.boardCard,
    listStyle: 'none',
  },
  top: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' },
  id: {
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    fontSize: '15px',
    fontWeight: 700,
    color: T.color.accent,
    cursor: 'pointer',
    ':hover': { color: T.color.accentHover, textDecoration: 'underline' },
    ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' },
  },
  band: { marginBottom: '8px' },
  bars: { display: 'flex', gap: '4px' },
  bar: { width: '18px', height: '8px', borderRadius: '3px', boxSizing: 'border-box' },
  met: { backgroundColor: T.color.matchBar.met },
  partly: { backgroundColor: T.color.matchBar.partly },
  unclear: { backgroundColor: T.color.surface, border: `1.5px solid ${T.color.matchBar.unclearOutline}` },
  notRun: { backgroundColor: T.color.matchBar.notRun },
  summary: { fontSize: T.type.meta, fontWeight: 600, marginTop: '6px' },
  sub: { fontSize: T.type.label, color: T.color.muted, marginTop: '2px' },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  action: { flex: 1 },
});

/**
 * One candidate on the pipeline board: the ID (candidates are shown by ID), the watchlist chip, one bar per must-have,
 * a line of summary and one action. The bars are a picture of the summary line, which says the same in words.
 */
export function PipelineCard({
  code,
  watchlist,
  band,
  bars,
  summary,
  sub,
  action,
  secondary,
  onOpen,
}: {
  code: string;
  watchlist: { kind: ChipKind; text: string } | null;
  /** The band the AI match sorted the candidate into; a word, never a rank. */
  band?: { kind: ChipKind; text: string } | null;
  bars: MatchBar[];
  summary: string;
  sub?: string;
  action: { label: string; primary?: boolean; onClick: () => void } | null;
  secondary?: { label: string; onClick: () => void };
  onOpen: () => void;
}) {
  const styles = useStyles();
  return (
    <li className={styles.card} aria-label={code}>
      <div className={styles.top}>
        <button type="button" className={styles.id} onClick={onOpen} aria-label={`Open ${code}`}>
          {code}
        </button>
        {watchlist && (
          <Chip kind={watchlist.kind} size="small">
            {watchlist.text}
          </Chip>
        )}
      </div>
      <div>
        {band && (
          <div className={styles.band}>
            <Chip kind={band.kind} size="small">
              {band.text}
            </Chip>
          </div>
        )}
        <div className={styles.bars} role="img" aria-label={matchLabel(bars)}>
          {bars.map((b, i) => (
            <span key={i} className={mergeClasses(styles.bar, styles[b])} />
          ))}
        </div>
        <div className={styles.summary}>{summary}</div>
        {sub && <div className={styles.sub}>{sub}</div>}
      </div>
      {(action || secondary) && (
        <div className={styles.actions}>
          {action && (
            <Button compact className={styles.action} appearance={action.primary ? 'primary' : 'secondary'} onClick={action.onClick}>
              {action.label}
            </Button>
          )}
          {secondary && (
            <Button compact onClick={secondary.onClick}>
              {secondary.label}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
