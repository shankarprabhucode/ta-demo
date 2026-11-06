import { Badge, type BadgeProps } from '@fluentui/react-components';
import type { Verdict } from '../data/types';

const COLORS: Record<Verdict, BadgeProps['color']> = {
  Met: 'success',
  'Partly met': 'warning',
  Unclear: 'informative',
};

export function VerdictBadge({ verdict, label }: { verdict: Verdict | null; label?: string }) {
  return (
    <Badge appearance="tint" color={verdict ? COLORS[verdict] : 'subtle'} shape="rounded">
      {label ?? verdict ?? 'Not assessed'}
    </Badge>
  );
}
