import { Caption1, Text, makeStyles, tokens } from '@fluentui/react-components';
import { CheckmarkCircle16Regular, Warning16Regular } from '@fluentui/react-icons';
import type { CriterionEvidence } from '../../domain/board';
import { PriorityChip, VerdictChip } from './Chip';
import { C } from './colors';

const useStyles = makeStyles({
  item: { display: 'flex', flexDirection: 'column', gap: '4px', maxWidth: '920px' },
  head: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  quote: { margin: 0, paddingLeft: '10px', borderLeft: `3px solid ${C.borderStrong}`, fontStyle: 'italic' },
  ok: { display: 'inline-flex', alignItems: 'center', gap: '4px', color: C.met.text },
  warn: { display: 'inline-flex', alignItems: 'center', gap: '4px', color: C.partly.text },
  muted: { color: C.muted },
});

/**
 * One criterion's evidence: the rule, what was found and the quote with its check in ta_Screen.
 * `why` heads it as "Why … is unclear" (Screening); otherwise the criterion with its chips.
 */
export function EvidenceItem({ e, why }: { e: CriterionEvidence; why?: boolean }) {
  const styles = useStyles();
  const word = e.verdict === 'Met' ? 'met' : e.verdict === 'Partly met' ? 'partly met' : 'unclear';
  return (
    <div className={styles.item}>
      {why ? (
        <Text weight="semibold">
          Why "{e.criterion}" is {word} {!e.mustHave && <Caption1 className={styles.muted}>(nice to have)</Caption1>}
        </Text>
      ) : (
        <div className={styles.head}>
          <VerdictChip verdict={e.verdict} size="small" />
          <PriorityChip mustHave={e.mustHave} size="small" />
          <Text weight="semibold">{e.criterion}</Text>
        </div>
      )}
      {e.evidenceRule && (
        <Text>
          <Text weight="semibold">Evidence rule:</Text> {e.evidenceRule}
        </Text>
      )}
      <Text>
        <Text weight="semibold">What was found:</Text> {e.rationale ?? (e.quote ? 'The quote below.' : 'Nothing in the resume matched.')}
      </Text>
      {e.quote && (
        <>
          <blockquote className={styles.quote}>“{e.quote}”</blockquote>
          {e.quoteVerified ? (
            <Caption1 className={styles.ok}>
              <CheckmarkCircle16Regular aria-hidden /> Quote found in the redacted resume
            </Caption1>
          ) : (
            <Caption1 className={styles.warn}>
              <Warning16Regular aria-hidden /> Quote not found in the resume, so the verdict is Unclear
            </Caption1>
          )}
        </>
      )}
    </div>
  );
}
