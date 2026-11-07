import { Body1, Caption1, Text, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ErrorCircle20Regular, Info20Regular, Warning20Regular } from '@fluentui/react-icons';
import { useId, type ReactNode } from 'react';
import { RATINGS, type Rating } from '../../data/types';
import { RATING_WORD as WORD, formatWhen } from '../../domain/format';
import type { Sla } from '../../domain/work';
import { Chip } from './Chip';
import { C } from './colors';

const useStyles = makeStyles({
  banner: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: tokens.spacingHorizontalM,
    padding: '14px 16px',
    borderRadius: '8px',
    flexWrap: 'wrap',
  },
  waiting: { backgroundColor: C.partly.fill, border: `1px solid ${C.partly.border}` },
  overdue: { backgroundColor: C.notMet.fill, border: `1px solid ${C.notMet.border}` },
  info: { backgroundColor: C.infoBanner.fill, border: `1px solid ${C.infoBanner.border}` },
  icon: { display: 'flex', paddingTop: '1px', flexShrink: 0 },
  waitingIcon: { color: C.partly.text },
  overdueIcon: { color: C.notMet.text },
  infoIcon: { color: C.infoBanner.icon },
  bannerText: { flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  bannerActions: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center', flexWrap: 'wrap', marginLeft: 'auto' },

  row: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    padding: '14px 0',
    borderTop: `1px solid ${C.divider}`,
    flexWrap: 'wrap',
    ':first-child': { borderTop: 'none' },
  },
  rowSla: { width: '128px', flexShrink: 0, display: 'flex' },
  rowText: { flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 },
  rowActions: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center', marginLeft: 'auto' },
  muted: { color: C.muted },

  segment: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', border: `1px solid ${C.borderStrong}`, borderRadius: '6px', overflow: 'hidden' },
  cell: {
    position: 'relative',
    minHeight: '44px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '1px',
    padding: '4px 6px',
    cursor: 'pointer',
    borderLeft: `1px solid ${C.borderStrong}`,
    backgroundColor: '#FFFFFF',
    color: C.text,
    textAlign: 'center',
    ':first-child': { borderLeft: 'none' },
    ':hover': { backgroundColor: C.selectedRow },
    ':focus-within': { outline: `2px solid ${C.stage}`, outlineOffset: '-2px' },
  },
  cellOn: { backgroundColor: C.stage, color: '#FFFFFF', ':hover': { backgroundColor: C.stage } },
  cellOff: { cursor: 'default', ':hover': { backgroundColor: '#FFFFFF' } },
  radio: { position: 'absolute', opacity: 0, width: '1px', height: '1px', margin: 0 },
  num: { fontSize: '16px', fontWeight: tokens.fontWeightBold, lineHeight: '18px' },
  word: { fontSize: '12px', lineHeight: '14px' },

  tile: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '28px',
    height: '28px',
    borderRadius: '6px',
    fontWeight: tokens.fontWeightBold,
    fontSize: '14px',
    flexShrink: 0,
  },
  s1: { backgroundColor: C.notMet.fill, color: C.notMet.text },
  s2: { backgroundColor: C.partly.fill, color: C.partly.text },
  s3: { backgroundColor: C.met.fill, color: C.met.text },
  s4: { backgroundColor: '#0B5C45', color: '#FFFFFF' },

  pair: { display: 'flex', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  pairItem: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px', minWidth: 0 },

  seg: { display: 'inline-flex', border: `1px solid ${C.borderStrong}`, borderRadius: '6px', overflow: 'hidden', backgroundColor: '#FFFFFF' },
  segItem: {
    position: 'relative',
    padding: '6px 14px',
    fontSize: '13px',
    fontWeight: tokens.fontWeightSemibold,
    color: C.text,
    cursor: 'pointer',
    borderLeft: `1px solid ${C.borderStrong}`,
    ':first-child': { borderLeft: 'none' },
    ':hover': { backgroundColor: C.selectedRow },
    ':focus-within': { outline: `2px solid ${C.stage}`, outlineOffset: '-2px' },
  },
  segOn: { backgroundColor: C.text, color: '#FFFFFF', ':hover': { backgroundColor: C.text } },
});

export type BannerTone = 'waiting' | 'overdue' | 'info';

/** What is blocked, on whom, by when, and the unblocking action. Replaces every disabled-button-as-status. */
export function StatusBanner({ tone, lead, children, actions, label }: { tone: BannerTone; lead: ReactNode; children?: ReactNode; actions?: ReactNode; label?: string }) {
  const s = useStyles();
  const Icon = tone === 'info' ? Info20Regular : tone === 'overdue' ? ErrorCircle20Regular : Warning20Regular;
  return (
    <div role="status" aria-label={label} className={mergeClasses(s.banner, s[tone])}>
      <span className={mergeClasses(s.icon, s[`${tone}Icon`])} aria-hidden>
        <Icon />
      </span>
      <div className={s.bannerText}>
        <Text weight="semibold">{lead}</Text>
        {children && <Body1>{children}</Body1>}
      </div>
      {actions && <div className={s.bannerActions}>{actions}</div>}
    </div>
  );
}

/** The one list pattern: SLA · verb and object · requisition, scope and blocker · context button · action button. */
export function DecisionRow({ sla, title, sub, blocker, actions }: { sla: Sla | null; title: ReactNode; sub?: ReactNode; blocker?: ReactNode; actions?: ReactNode }) {
  const s = useStyles();
  return (
    <li className={s.row}>
      <span className={s.rowSla}>{sla && <Chip kind={sla.kind}>{sla.text}</Chip>}</span>
      <div className={s.rowText}>
        <Text weight="semibold">{title}</Text>
        {sub && <Caption1 className={s.muted}>{sub}</Caption1>}
        {blocker && <Caption1 className={s.muted}>{blocker}</Caption1>}
      </div>
      {actions && <div className={s.rowActions}>{actions}</div>}
    </li>
  );
}


/** Four cells, 1 Below bar to 4 Exceeds, as one radio group. The interviewer's own rating; never a computed one. */
export function RatingSegment({ label, value, onChange, disabled }: { label: string; value: Rating | null; onChange: (r: Rating) => void; disabled?: boolean }) {
  const s = useStyles();
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={s.segment}>
      {RATINGS.map((r) => (
        <label key={r} className={mergeClasses(s.cell, value === r && s.cellOn, disabled && s.cellOff)}>
          <input className={s.radio} type="radio" name={name} value={r} checked={value === r} disabled={disabled} onChange={() => onChange(r)} aria-label={r} />
          <span className={s.num} aria-hidden>
            {r[0]}
          </span>
          <span className={s.word} aria-hidden>
            {WORD[r]}
          </span>
        </label>
      ))}
    </div>
  );
}

/** One interviewer's rating as a coloured tile. Shown side by side, never added up. */
export function ScoreTile({ rating }: { rating: Rating }) {
  const s = useStyles();
  const n = Number(rating[0]) as 1 | 2 | 3 | 4;
  return (
    <span className={mergeClasses(s.tile, s[`s${n}`])} aria-label={rating}>
      {n}
    </span>
  );
}

/** AI draft, then the human decision: the two chips every governed artifact shows, in that order. */
export function ProvenancePair({
  draft,
  draftAt,
  decision,
  decidedBy,
  decidedAt,
}: {
  draft: string;
  draftAt?: string | null;
  decision: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
}) {
  const s = useStyles();
  return (
    <div className={s.pair}>
      <div className={s.pairItem}>
        <Chip kind="aiDraft">AI draft</Chip>
        <Caption1 className={s.muted}>
          {draft}
          {draftAt ? ` · ${formatWhen(draftAt)}` : ''}
        </Caption1>
      </div>
      <div className={s.pairItem}>
        {decision ? <Chip kind="human">{decision}</Chip> : <Chip kind="partly">Awaiting decision</Chip>}
        {(decidedBy || decidedAt) && (
          <Caption1 className={s.muted}>{[decidedBy, decidedAt && formatWhen(decidedAt)].filter(Boolean).join(' · ')}</Caption1>
        )}
      </div>
    </div>
  );
}

/** A real radio group drawn as a segmented control: Clean | Compare, Matrix | Board, activity filters. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  const s = useStyles();
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={s.seg}>
      {options.map((o) => (
        <label key={o} className={mergeClasses(s.segItem, value === o && s.segOn)}>
          <input className={s.radio} type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} aria-label={o} />
          <span aria-hidden>{o}</span>
        </label>
      ))}
    </div>
  );
}
