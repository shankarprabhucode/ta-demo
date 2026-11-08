import { Caption1, Card, CardHeader, Text, Tooltip, makeStyles, tokens } from '@fluentui/react-components';
import { Warning16Regular } from '@fluentui/react-icons';
import type { BoardApplication } from '../domain/board';
import { VerdictBadge } from './VerdictBadge';

const useStyles = makeStyles({
  card: { width: '100%', borderRadius: tokens.borderRadiusLarge, border: `1px solid ${tokens.colorNeutralStroke2}`, boxShadow: 'none', ':hover': { boxShadow: tokens.shadow4 } },
  selected: { border: `1px solid ${tokens.colorBrandStroke1}`, boxShadow: `0 0 0 1px ${tokens.colorBrandStroke1}`, backgroundColor: tokens.colorBrandBackground2 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalXS },
  reason: { color: tokens.colorNeutralForeground3 },
  warn: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalXXS, color: tokens.colorPaletteMarigoldForeground2 },
});

/** One chip per must-have with its verdict. No totals and no score: the person reads the evidence. */
export function CandidateCard({
  candidate,
  selected,
  onSelect,
}: {
  candidate: BoardApplication;
  selected: boolean;
  onSelect: () => void;
}) {
  const styles = useStyles();
  const mustHaves = candidate.evidence.filter((e) => e.mustHave);
  const unverified = candidate.evidence.filter((e) => e.quote && !e.quoteVerified).length;

  return (
    <Card
      className={selected ? `${styles.card} ${styles.selected}` : styles.card}
      size="small"
      onClick={onSelect}
      aria-pressed={selected}
    >
      <CardHeader
        header={<Text weight="semibold">{candidate.code}</Text>}
        description={candidate.triageReason ? <Caption1 className={styles.reason}>{candidate.triageReason}</Caption1> : undefined}
      />
      {mustHaves.length > 0 && (
        <div className={styles.chips}>
          {mustHaves.map((e) => (
            <Tooltip key={e.criterionId ?? e.criterion} content={`${e.criterion}: ${e.verdict ?? 'not assessed'}`} relationship="label">
              <span>
                <VerdictBadge verdict={e.verdict} label={shorten(e.criterion)} />
              </span>
            </Tooltip>
          ))}
        </div>
      )}
      {unverified > 0 && (
        <Caption1 className={styles.warn}>
          <Warning16Regular aria-hidden />
          {unverified === 1 ? '1 quote not found in resume' : `${unverified} quotes not found in resume`}
        </Caption1>
      )}
    </Card>
  );
}

function shorten(text: string): string {
  return text.length > 28 ? `${text.slice(0, 27)}…` : text;
}
