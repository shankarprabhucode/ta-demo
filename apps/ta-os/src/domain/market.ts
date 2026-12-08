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

/** A data point's value as a person reads it: pay with its currency and period, percentages, counts and days. */
export function formatValue(point: DataPointRow): string {
  if (point.value === null) return 'no value';
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(point.value);
  const unit = point.unit?.trim().toLowerCase() || null;
  if (unit === 'percent' || unit === '%') return `${number}%`;
  if (point.metric === 'Time to fill' || unit === 'days') return `${number} days`;
  if (point.currency) return unit ? `${number} ${point.currency} ${unit}` : `${number} ${point.currency}`;
  return unit ? `${number} ${unit}` : number;
}

/**
 * Numbers in an AI sentence that disagree with the cited source. The screen shows the source's value as the figure,
 * so a mismatch is flagged, never shown as fact. Null when the sentence has no number or one of them matches.
 */
export function numberMismatch(finding: Pick<FindingRow, 'text'>, source: DataPointRow | null): { stated: string; source: string } | null {
  if (!source || source.value === null) return null;
  const found = [...finding.text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(%|k\b)?/gi)];
  if (found.length === 0) return null;
  const value = source.value;
  const close = (n: number) => Math.abs(n - value) <= Math.abs(value) * 1e-9;
  const values = found.map((m) => {
    const n = Number(m[1]!.replace(/,/g, ''));
    const unit = m[2]?.toLowerCase();
    return unit === '%' ? [n, n / 100] : unit === 'k' ? [n * 1000] : [n];
  });
  if (values.some((vs) => vs.some(close))) return null;
  // The number nearest the source value is the one the sentence meant.
  const nearest = found.map((m, i) => ({ text: m[0].trim(), d: Math.min(...values[i]!.map((v) => Math.abs(v - value))) })).sort((a, b) => a.d - b.d)[0]!;
  return { stated: nearest.text, source: formatValue(source) };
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

/**
 * Whether a market fetch holds sample research (ADR 0023): figures a prompt wrote for an environment where the
 * assistant cannot search the web. The flow marks it in the fetch's source, which starts with these words.
 */
export function isSampleResearch(source: string | null | undefined): boolean {
  return (source ?? '').trim().toLowerCase().startsWith('sample data');
}

/** Said wherever a sample brief shows. */
export const SAMPLE_NOTE = 'Sample data, not real market figures';

