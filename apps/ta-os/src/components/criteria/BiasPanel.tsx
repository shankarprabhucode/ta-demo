import { Body1, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { Warning20Regular } from '@fluentui/react-icons';
import { Fragment } from 'react';
import type { BiasFinding } from '../../domain/bias';
import { SectionCard } from '../page/Page';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: {
    display: 'grid',
    gridTemplateColumns: '150px 1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'start',
    padding: '10px 0',
    borderTop: `1px solid ${C.divider}`,
    ':first-child': { borderTop: 'none' },
    '@media (max-width: 720px)': { gridTemplateColumns: '1fr' },
  },
  grounds: { display: 'flex', flexWrap: 'wrap', gap: '4px' },
  mark: { backgroundColor: C.notMet.fill, color: C.notMet.text, fontWeight: tokens.fontWeightSemibold, padding: '0 2px', borderRadius: '2px' },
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

/**
 * Protected-ground wording in the JD, found by fixed rules (domain/bias.ts), not by the AI: it shows even when
 * extraction missed a line or its answer was filtered. Each line says whether a flagged criterion covers it.
 */
export function BiasPanel({ findings, covered }: { findings: BiasFinding[]; covered: (f: BiasFinding) => boolean }) {
  const styles = useStyles();
  const open = findings.filter((f) => !covered(f)).length;
  return (
    <SectionCard
      title="Protected-ground wording in the JD"
      icon={<Warning20Regular />}
      aside={<Caption1 className={styles.muted}>Found by fixed rules, not the AI · {open} not covered by a flagged criterion</Caption1>}
    >
      <Body1 className={styles.muted}>
        These lines name or stand in for a protected ground (Ontario Human Rights Code). A criterion flagged Discriminatory is left out of the lock;
        wording that is not a criterion has to be changed in the JD itself.
      </Body1>
      <ul className={styles.list} aria-label="Protected-ground wording">
        {findings.map((f, i) => (
          <li key={i} className={styles.row}>
            <span className={styles.grounds}>
              {f.grounds.map((g) => (
                <Chip key={g} kind="notMet" size="small">
                  {g}
                </Chip>
              ))}
            </span>
            <Marked sentence={f.sentence} terms={f.terms} />
            {covered(f) ? (
              <Chip kind="neutral" size="small">
                Flagged as a criterion
              </Chip>
            ) : (
              <Caption1 className={styles.muted}>Change it in the JD</Caption1>
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
