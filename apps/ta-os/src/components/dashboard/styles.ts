import { makeStyles, tokens } from '@fluentui/react-components';

/** Shared look of the dashboard: white cards with a hairline border, and thin bars for counts. */
export const useCardStyles = makeStyles({
  card: {
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusLarge,
    minWidth: 0,
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalS}`,
  },
  titles: { flexGrow: 1, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  body: { padding: `0 ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalL}` },
  muted: { color: tokens.colorNeutralForeground3 },
  track: { height: '8px', borderRadius: '4px', backgroundColor: tokens.colorNeutralBackground3, overflow: 'hidden', minWidth: '40px' },
  fill: { display: 'block', height: '100%', borderRadius: '4px', backgroundColor: tokens.colorBrandBackground },
});

/** Width of a bar for `value` against the largest `max`, as a CSS percentage. */
export function barWidth(value: number, max: number): string {
  return max > 0 ? `${Math.round((value / max) * 100)}%` : '0%';
}

export function days(n: number | null): string {
  return n === null ? 'Unknown' : n === 1 ? '1 day' : `${n} days`;
}
