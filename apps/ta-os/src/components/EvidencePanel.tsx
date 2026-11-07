import {
  Badge,
  Body1,
  Button,
  Caption1,
  DrawerBody,
  DrawerFooter,
  DrawerHeader,
  DrawerHeaderTitle,
  InlineDrawer,
  Subtitle2,
  Text,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { CheckmarkCircle16Regular, Dismiss24Regular, Warning16Regular } from '@fluentui/react-icons';
import type { CandidateAction } from '../data/types';
import { ACTION_LABELS, offeredActions, type BoardCandidate, type CriterionEvidence } from '../domain/board';
import { VerdictBadge } from './VerdictBadge';

const useStyles = makeStyles({
  drawer: { width: '440px', borderLeft: `1px solid ${tokens.colorNeutralStroke2}`, backgroundColor: tokens.colorNeutralBackground1 },
  sub: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  reason: {
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
  },
  head: { display: 'flex', justifyContent: 'space-between', gap: tokens.spacingHorizontalS, alignItems: 'start' },
  quote: {
    margin: 0,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: `inset 3px 0 0 ${tokens.colorBrandStroke1}`,
    fontStyle: 'italic',
    lineHeight: tokens.lineHeightBase400,
  },
  ok: { display: 'flex', gap: tokens.spacingHorizontalXXS, alignItems: 'center', color: tokens.colorPaletteGreenForeground2 },
  warn: { display: 'flex', gap: tokens.spacingHorizontalXXS, alignItems: 'center', color: tokens.colorPaletteMarigoldForeground2 },
  muted: { color: tokens.colorNeutralForeground3 },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, marginTop: tokens.spacingVerticalL },
  footer: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', borderTop: `1px solid ${tokens.colorNeutralStroke2}`, paddingTop: tokens.spacingVerticalM },
});

export function EvidencePanel({
  candidate,
  busy,
  onAction,
  onClose,
}: {
  candidate: BoardCandidate;
  busy: boolean;
  onAction: (action: CandidateAction) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const mustHaves = candidate.evidence.filter((e) => e.mustHave);
  const niceToHaves = candidate.evidence.filter((e) => !e.mustHave);
  const actions = offeredActions(candidate.queue);

  return (
    <InlineDrawer open position="end" className={styles.drawer}>
      <DrawerHeader>
        <DrawerHeaderTitle
          action={<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} onClick={onClose} />}
        >
          {candidate.code}
        </DrawerHeaderTitle>
        <div className={styles.sub}>
          <Badge appearance="tint" color={candidate.queue === 'Interview' ? 'brand' : candidate.queue === 'Hold' ? 'warning' : 'informative'}>
            {candidate.queue ?? 'Unscreened'}
          </Badge>
          {candidate.evidenceVersionName && <Caption1 className={styles.muted}>{candidate.evidenceVersionName}</Caption1>}
        </div>
      </DrawerHeader>
      <DrawerBody>
        {candidate.triageReason && <Body1 className={styles.reason}>{candidate.triageReason}</Body1>}
        {candidate.evidence.length === 0 && <Body1 className={styles.muted}>No evidence yet. Run matching for this requisition.</Body1>}
        {mustHaves.length > 0 && <Section title="Must-haves" items={mustHaves} />}
        {niceToHaves.length > 0 && <Section title="Nice-to-haves" items={niceToHaves} />}
      </DrawerBody>
      {actions.length > 0 && (
        <DrawerFooter className={styles.footer}>
          {actions.map((action, i) => (
            <Button key={action} appearance={i === 0 ? 'primary' : 'secondary'} disabled={busy} onClick={() => onAction(action)}>
              {ACTION_LABELS[action]}
            </Button>
          ))}
        </DrawerFooter>
      )}
    </InlineDrawer>
  );
}

function Section({ title, items }: { title: string; items: CriterionEvidence[] }) {
  const styles = useStyles();
  return (
    <section className={styles.section}>
      <Subtitle2>{title}</Subtitle2>
      {items.map((e) => (
        <div key={e.criterionId ?? e.criterion} className={styles.item}>
          <div className={styles.head}>
            <Text weight="semibold">{e.criterion}</Text>
            <VerdictBadge verdict={e.verdict} />
          </div>
          {e.quote ? (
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
          ) : (
            <Caption1 className={styles.muted}>No quote</Caption1>
          )}
          {e.rationale && <Caption1 className={styles.muted}>{e.rationale}</Caption1>}
        </div>
      ))}
    </section>
  );
}
