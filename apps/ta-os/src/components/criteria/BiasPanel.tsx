import { Body1, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { Warning20Regular } from '@fluentui/react-icons';
import { Fragment, useState } from 'react';
import type { BiasFinding } from '../../domain/bias';
import { SectionCard } from '../page/Page';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr auto',
    gap: tokens.spacingHorizontalL,
    alignItems: 'center',
    padding: '14px 0',
    borderTop: `1px solid ${C.divider}`,
    '@media (max-width: 720px)': { gridTemplateColumns: '1fr' },
  },
  grounds: { display: 'flex', flexWrap: 'wrap', gap: '4px', minWidth: '44px' },
  ground: { fontSize: '12px', lineHeight: '16px', fontWeight: tokens.fontWeightSemibold, color: '#404040', backgroundColor: '#EEF0F3', borderRadius: '4px', padding: '4px 10px' },
  mark: { backgroundColor: C.notMet.fill, color: C.notMet.text, fontWeight: tokens.fontWeightSemibold, padding: '1px 4px', borderRadius: '3px' },
  foot: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: `1px solid ${C.divider}`, paddingTop: '12px' },
  more: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: '13px', color: C.link, cursor: 'pointer', ':hover': { textDecoration: 'underline' } },
  muted: { color: C.muted },
});

/** The sentence with each matched word marked. */
function Marked({ sentence, terms }: { sentence: string; terms: string[] }) {
  const styles = useStyles();
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const parts = escaped.length ? sentence.split(new RegExp(`(${escaped.join('|')})`, 'g')) : [sentence];
  const isTerm = new Set(terms.map((t) => t.toLowerCase()));
  return (
    <Body1>
      {parts.map((p, i) =>
        isTerm.has(p.toLowerCase()) ? (
          <mark key={i} className={styles.mark}>
            {p}
          </mark>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </Body1>
  );
}

const SHOWN = 6;

/**
 * Protected-ground wording in the JD, found by fixed rules (domain/bias.ts), not by the AI: it shows even when
 * extraction missed a line or its answer was filtered. Each line says whether a flagged criterion covers it. Six lines
 * show at first; the rest are one click away.
 */
export function BiasPanel({ findings, covered }: { findings: BiasFinding[]; covered: (f: BiasFinding) => boolean }) {
  const styles = useStyles();
  const [all, setAll] = useState(false);
  const flagged = findings.filter((f) => covered(f)).length;
  const shown = all ? findings : findings.slice(0, SHOWN);
  return (
    <SectionCard
      title="Protected-ground wording"
      label="Protected-ground wording in the JD"
      icon={<Warning20Regular />}
      aside={<Caption1 className={styles.muted}>Found by fixed rules, not the AI · Ontario Human Rights Code</Caption1>}
    >
      <Body1 className={styles.muted}>
        {flagged === 0
          ? `None of these lines is a criterion, so ${findings.length === 1 ? 'it' : 'each one'} has to be changed in the JD itself.`
          : `${flagged} of ${findings.length} ${flagged === 1 ? 'is' : 'are'} flagged as a criterion and left out of the lock; the rest have to be changed in the JD itself.`}
      </Body1>
      <ul className={styles.list} aria-label="Protected-ground wording">
        {shown.map((f, i) => (
          <li key={i} className={styles.row}>
            <span className={styles.grounds}>
              {f.grounds.map((g) => (
                <span key={g} className={styles.ground}>
                  {g}
                </span>
              ))}
            </span>
            <Marked sentence={f.sentence} terms={f.terms} />
            {covered(f) && (
              <Chip kind="neutral" size="small">
                Flagged as a criterion
              </Chip>
            )}
          </li>
        ))}
      </ul>
      {findings.length > SHOWN && (
        <div className={styles.foot}>
          <Caption1 className={styles.muted}>
            Showing {shown.length} of {findings.length}
          </Caption1>
          <button type="button" className={styles.more} onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : `Show all ${findings.length}`}
          </button>
        </div>
      )}
    </SectionCard>
  );
}
