import { Badge, Body1, Button, Caption1, Card, Switch, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Edit16Regular } from '@fluentui/react-icons';
import type { CriterionDetail } from '../../data/types';

const useStyles = makeStyles({
  card: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  selected: { outline: `2px solid ${tokens.colorBrandStroke1}` },
  out: { opacity: 0.6 },
  head: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'start', justifyContent: 'space-between' },
  badges: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', alignItems: 'center' },
  flag: {
    padding: tokens.spacingHorizontalS,
    backgroundColor: tokens.colorPaletteMarigoldBackground1,
    borderLeft: `3px solid ${tokens.colorPaletteMarigoldBorderActive}`,
  },
  label: { fontWeight: tokens.fontWeightSemibold },
  muted: { color: tokens.colorNeutralForeground3 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
});

export function CriterionCard({
  criterion,
  selected,
  editable,
  deciding,
  leftOut,
  sourceFound,
  onSelect,
  onToggle,
  onEdit,
}: {
  criterion: CriterionDetail;
  selected: boolean;
  editable: boolean;
  /** The version waits for a decision: the switch decides what the lock keeps. */
  deciding: boolean;
  leftOut: boolean;
  sourceFound: boolean;
  onSelect: () => void;
  onToggle: (include: boolean) => void;
  onEdit: () => void;
}) {
  const styles = useStyles();
  const c = criterion;
  const excluded = deciding ? leftOut : !c.includedInLock;
  return (
    <Card
      className={mergeClasses(styles.card, selected && styles.selected, excluded && styles.out)}
      size="small"
      onClick={onSelect}
      aria-label={`Criterion ${c.ordinal}`}
    >
      <div className={styles.head}>
        <Text weight="semibold">
          {c.ordinal}. {c.text}
        </Text>
        {editable && (
          <Button
            size="small"
            appearance="subtle"
            icon={<Edit16Regular />}
            aria-label={`Edit criterion ${c.ordinal}`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          />
        )}
      </div>
      <div className={styles.badges}>
        <Badge appearance="tint" color={c.mustHave ? 'brand' : 'subtle'}>
          {c.mustHave ? 'Must have' : 'Nice to have'}
        </Badge>
        {c.flag !== 'None' && (
          <Badge appearance="tint" color={c.flag === 'Discriminatory' ? 'danger' : 'warning'}>
            Flagged: {c.flag}
          </Badge>
        )}
        {!deciding && <Badge appearance="outline">{c.includedInLock ? 'In the lock' : 'Left out'}</Badge>}
      </div>
      {c.flag !== 'None' && c.flagReason && <Caption1 className={styles.flag}>{c.flagReason}</Caption1>}
      {c.definition && (
        <Body1>
          <span className={styles.label}>Definition. </span>
          {c.definition}
        </Body1>
      )}
      {c.evidenceRule && (
        <Body1>
          <span className={styles.label}>Evidence rule. </span>
          {c.evidenceRule}
        </Body1>
      )}
      <div className={styles.row}>
        <Caption1 className={styles.muted}>
          {c.sourceQuote ? (sourceFound ? 'Source highlighted in the JD' : `Source (not found in the JD text): “${c.sourceQuote}”`) : 'No source sentence'}
        </Caption1>
        {deciding && (
          <Switch
            label="Include in lock"
            checked={!leftOut}
            onClick={(e) => e.stopPropagation()}
            onChange={(_, d) => onToggle(d.checked)}
          />
        )}
      </div>
    </Card>
  );
}
