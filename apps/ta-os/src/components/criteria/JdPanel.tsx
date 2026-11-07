import { Body1, Caption1, Subtitle2, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { DocumentText20Regular } from '@fluentui/react-icons';
import { useEffect, useRef } from 'react';
import type { JdSegment } from '../../domain/criteria';

const useStyles = makeStyles({
  panel: {
    position: 'sticky',
    top: 0,
    maxHeight: 'calc(100vh - 260px)',
    overflowY: 'auto',
    padding: tokens.spacingHorizontalL,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  heading: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  icon: { color: tokens.colorBrandForeground1, display: 'flex' },
  text: { whiteSpace: 'pre-wrap', lineHeight: tokens.lineHeightBase500, margin: 0 },
  mark: { backgroundColor: '#FCEFDC', color: 'inherit', cursor: 'pointer', borderRadius: '3px', padding: '0 2px' },
  out: { backgroundColor: 'transparent', textDecorationLine: 'line-through', textDecorationColor: '#9A9A9A', color: '#5C5C5C', outline: '1px dashed #9A9A9A' },
  num: { fontSize: '10px', fontWeight: tokens.fontWeightSemibold, color: '#5C5C5C', marginLeft: '2px' },
  active: { backgroundColor: tokens.colorPaletteYellowBackground3, outline: `2px solid ${tokens.colorPaletteMarigoldBorderActive}` },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function JdPanel({
  title,
  segments,
  selectedId,
  onSelect,
  leftOut,
  ordinals,
}: {
  title: string;
  segments: JdSegment[] | null;
  selectedId: string | null;
  onSelect: (criterionId: string) => void;
  /** Criteria left out of the lock: their source lines are marked as such, not highlighted like the rest. */
  leftOut: ReadonlySet<string>;
  /** Each criterion's number, shown beside its source line. */
  ordinals: Record<string, number>;
}) {
  const styles = useStyles();
  const active = useRef<HTMLElement | null>(null);

  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [selectedId]);

  return (
    <aside className={styles.panel} aria-label="Job description">
      <div className={styles.heading}>
        <DocumentText20Regular className={styles.icon} aria-hidden />
        <Subtitle2>{title}</Subtitle2>
        <Caption1 className={styles.muted}>Highlighted: where each criterion comes from</Caption1>
      </div>
      {segments === null ? (
        <Body1 className={styles.muted}>No job description text for this version.</Body1>
      ) : (
        <Body1 as="p" className={styles.text}>
          {segments.map((s, i) => {
            if (s.criterionIds.length === 0) return <span key={i}>{s.text}</span>;
            const isActive = selectedId !== null && s.criterionIds.includes(selectedId);
            const out = s.criterionIds.every((id) => leftOut.has(id));
            return (
              <mark
                key={i}
                ref={isActive ? (el) => void (active.current = el) : undefined}
                className={mergeClasses(styles.mark, out && styles.out, isActive && styles.active)}
                onClick={() => onSelect(s.criterionIds[0])}
                title={out ? 'Left out of the lock' : undefined}
              >
                {s.text}
                <sup className={styles.num}>
                  {s.criterionIds.map((id) => ordinals[id]).filter(Boolean).join(',')}
                  {out ? ' left out' : ''}
                </sup>
              </mark>
            );
          })}
        </Body1>
      )}
    </aside>
  );
}
