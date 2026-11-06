import type { BriefContent, DataPointRow, FindingCategory, FindingRow, MarketDataSource } from '../data/types';
import { FINDING_CATEGORIES } from '../data/types';

export { canDecide as canAcknowledge } from './criteria';

export interface FindingWithSource extends FindingRow {
  /** The cited market data point; null when the citation points at nothing (shown as a warning, never hidden). */
  source: DataPointRow | null;
}

export interface FindingGroup {
  category: FindingCategory | 'Other';
  findings: FindingWithSource[];
}

/** Findings by category in a fixed order (Availability, Pay, Scarce skills), each joined to the data point it cites. */
export function findingGroups(content: BriefContent): FindingGroup[] {
  const points = new Map(content.dataPoints.map((d) => [d.id, d]));
  const order: (FindingCategory | 'Other')[] = [...FINDING_CATEGORIES, 'Other'];
  return order
    .map((category) => ({
      category,
      findings: content.findings
        .filter((f) => (f.category ?? 'Other') === category)
        .map((f) => ({ ...f, source: (f.dataPointId && points.get(f.dataPointId)) || null })),
    }))
    .filter((g) => g.findings.length > 0);
}

/** A data point's value as a person reads it: pay with its currency, counts and days plainly. */
export function formatValue(point: DataPointRow): string {
  if (point.value === null) return 'no value';
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(point.value);
  if (point.metric === 'Time to fill') return `${number} days`;
  return point.currency ? `${number} ${point.currency}` : number;
}

export class AcknowledgeRefusedError extends Error {}

export async function acknowledgeBrief(
  data: MarketDataSource,
  input: { briefId: string; rowVersion: string | null; comment: string; actorId: string | null },
): Promise<void> {
  if (!input.actorId) throw new AcknowledgeRefusedError('Your user could not be identified. Reload the app and try again.');
  const out = await data.acknowledgeBrief({
    marketBriefId: input.briefId,
    comment: input.comment.trim() || null,
    actorId: input.actorId,
    rowVersion: input.rowVersion,
  });
  if (out.result !== 'ok') throw new AcknowledgeRefusedError(out.message || 'The acknowledgement was refused.');
}
