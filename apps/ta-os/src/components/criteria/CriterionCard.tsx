import { Body1, Button, Caption1, Card, Switch, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Edit16Regular, TextQuote16Regular, Warning16Regular } from '@fluentui/react-icons';
import { Chip, PriorityChip } from '../ui/Chip';
import type { CriterionDetail } from '../../data/types';

const useStyles = makeStyles({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusXLarge,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    boxShadow: 'none',
  },
  selected: { border: `1px solid ${tokens.colorBrandStroke1}`, boxShadow: `0 0 0 1px ${tokens.colorBrandStroke1}` },
  out: { opacity: 0.6 },
  head: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'flex-start' },
  number: {
    flexShrink: 0,
    width: '28px',
    height: '28px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorBrandForeground1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: tokens.fontWeightSemibold,
  },
  title: { flexGrow: 1, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  badges: { display: 'flex', gap: tokens.spacingHorizontalXS, flexWrap: 'wrap', alignItems: 'center' },
  flag: {
    display: 'flex',
    gap: tokens.spacingHorizontalS,
    alignItems: 'flex-start',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorPaletteYellowBackground1,
    color: tokens.colorPaletteMarigoldForeground2,
  },
  fields: { display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr)', columnGap: tokens.spacingHorizontalM, rowGap: tokens.spacingVerticalXS },
  label: { color: tokens.colorNeutralForeground3 },
  muted: { color: tokens.colorNeutralForeground3 },
  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    flexWrap: 'wrap',
    paddingTop: tokens.spacingVerticalS,
    borderTop: `1px solid ${tokens.colorNeutralStroke3}`,
  },
  source: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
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
        <span className={styles.number} aria-hidden>
          {c.ordinal}
        </span>
        <div className={styles.title}>
          <Text weight="semibold" size={400}>
            {c.text}
          </Text>
          <div className={styles.badges}>
            <PriorityChip mustHave={c.mustHave} size="small" />
            {c.flag !== 'None' && (
              <Chip kind={c.flag === 'Discriminatory' ? 'notMet' : 'partly'} size="small">
                Flagged: {c.flag}
              </Chip>
            )}
            {!deciding &&
              (c.includedInLock ? (
                <Chip kind="met" size="small">In the lock</Chip>
              ) : (
                <Chip kind="unclear" size="small">Left out of lock</Chip>
              ))}
          </div>
        </div>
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
      {!deciding && !c.includedInLock && (
        <Caption1 className={styles.muted}>
          Left out of the lock{c.flagReason ? `: ${c.flagReason}` : ' by the hiring manager'}. Screening, the JD rewrite and the interview kit do not use it.
        </Caption1>
      )}
      {c.flag !== 'None' && c.flagReason && (
        <Caption1 className={styles.flag}>
          <Warning16Regular aria-hidden />
          {c.flagReason}
        </Caption1>
      )}
      {(c.definition || c.evidenceRule) && (
        <div className={styles.fields}>
          {c.definition && (
            <>
              <Caption1 className={styles.label}>Definition</Caption1>
              <Body1>{c.definition}</Body1>
            </>
          )}
          {c.evidenceRule && (
            <>
              <Caption1 className={styles.label}>Evidence rule</Caption1>
              <Body1>{c.evidenceRule}</Body1>
            </>
          )}
        </div>
      )}
      <div className={styles.row}>
        <Caption1 className={mergeClasses(styles.muted, styles.source)}>
          <TextQuote16Regular aria-hidden />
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
