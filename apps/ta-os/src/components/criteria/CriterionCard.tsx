import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { useId } from 'react';
import type { CriterionDetail } from '../../data/types';
import { T } from '../../tokens';
import { Chip, PriorityChip } from '../ui/Chip';

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: '24px minmax(0, 1fr)',
    gap: '14px',
    padding: `18px ${T.space.cardPadding}`,
    borderTop: `1px solid ${T.color.divider}`,
    borderRight: 'none',
    borderBottom: 'none',
    borderLeft: 'none',
    margin: 0,
    minWidth: 0,
    backgroundColor: T.color.surface,
  },
  out: { backgroundColor: T.color.surfaceSubtle, color: T.color.muted },
  check: { width: '18px', height: '18px', margin: '3px 0 0', accentColor: T.color.accent, cursor: 'pointer' },
  body: { display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0 },
  head: { display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { fontWeight: 600, fontSize: '15px', lineHeight: '21px', flex: '1 1 320px' },
  chips: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' },
  kinds: { display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: T.type.meta },
  kind: { display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' },
  radio: { width: '16px', height: '16px', margin: 0, accentColor: T.color.accent },
  why: { padding: '10px 14px', borderRadius: T.radius.control, backgroundColor: T.color.warningPanel.bg, border: `1px solid ${T.color.warningPanel.border}`, fontSize: T.type.meta, color: T.color.ink },
  fields: { display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', gap: '4px 12px', fontSize: T.type.meta, margin: 0 },
  label: { color: T.color.muted, fontWeight: 600 },
  value: { margin: 0 },
  foot: { display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'baseline', justifyContent: 'space-between', fontSize: T.type.meta, color: T.color.muted },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
});

/**
 * One criterion on the review page (design Q): tick it to keep it in the lock, say whether it is a must-have, and read
 * its definition, its evidence rule and the JD line it came from. A flag says why the AI recommends leaving it out;
 * the person decides. Once the version is decided, the row only shows what was chosen.
 */
export function CriterionCard({
  criterion,
  editable,
  deciding,
  leftOut,
  busy,
  onToggle,
  onType,
  onEdit,
}: {
  criterion: CriterionDetail;
  editable: boolean;
  /** The version waits for a decision: the tick decides what the lock keeps. */
  deciding: boolean;
  leftOut: boolean;
  busy?: boolean;
  onToggle: (include: boolean) => void;
  /** Must have (true) or nice to have, saved at once. */
  onType: (mustHave: boolean) => void;
  onEdit: () => void;
}) {
  const styles = useStyles();
  const name = useId();
  const c = criterion;
  const excluded = deciding ? leftOut : !c.includedInLock;
  return (
    <fieldset className={mergeClasses(styles.row, excluded && styles.out)} aria-label={`Criterion ${c.ordinal}`}>
      {deciding ? (
        <input className={styles.check} type="checkbox" checked={!leftOut} aria-label={`Include criterion ${c.ordinal} in the lock`} onChange={(e) => onToggle(e.target.checked)} />
      ) : (
        <span aria-hidden />
      )}
      <div className={styles.body}>
        <div className={styles.head}>
          <span className={styles.title}>{c.text}</span>
          <span className={styles.chips}>
            {c.flag !== 'None' && <Chip kind={c.flag === 'Discriminatory' ? 'notMet' : 'partly'}>{c.flag}</Chip>}
            {!deciding && (c.includedInLock ? <Chip kind="met">In the lock</Chip> : <Chip kind="unclear">Left out of the lock</Chip>)}
          </span>
        </div>
        {editable ? (
          <div className={styles.kinds} role="radiogroup" aria-label={`Criterion ${c.ordinal} is`}>
            <label className={styles.kind}>
              <input className={styles.radio} type="radio" name={name} checked={c.mustHave} disabled={busy} onChange={() => onType(true)} />
              Must have
            </label>
            <label className={styles.kind}>
              <input className={styles.radio} type="radio" name={name} checked={!c.mustHave} disabled={busy} onChange={() => onType(false)} />
              Nice to have
            </label>
          </div>
        ) : (
          <div>
            <PriorityChip mustHave={c.mustHave} size="small" />
          </div>
        )}
        {c.flag !== 'None' && c.flagReason && <div className={styles.why}>Recommended to leave out: {c.flagReason}</div>}
        {!deciding && !c.includedInLock && c.flag === 'None' && <div className={styles.why}>Left out of the lock by the person who locked it. Screening and the JD rewrite do not use it.</div>}
        {(c.definition || c.evidenceRule) && (
          <dl className={styles.fields}>
            {c.definition && (
              <>
                <dt className={styles.label}>Definition</dt>
                <dd className={styles.value}>{c.definition}</dd>
              </>
            )}
            {c.evidenceRule && (
              <>
                <dt className={styles.label}>Evidence rule</dt>
                <dd className={styles.value}>{c.evidenceRule}</dd>
              </>
            )}
          </dl>
        )}
        <div className={styles.foot}>
          <span>{c.sourceQuote ? `From the JD: “${c.sourceQuote}”` : 'Added by a person'}</span>
          {editable && (
            <button type="button" className={styles.link} onClick={onEdit} aria-label={`Edit criterion ${c.ordinal}`}>
              Edit
            </button>
          )}
        </div>
      </div>
    </fieldset>
  );
}
