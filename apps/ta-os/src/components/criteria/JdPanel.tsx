import { Body1, Subtitle2, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useEffect, useRef } from 'react';
import type { JdSegment } from '../../domain/criteria';

const useStyles = makeStyles({
  panel: {
    position: 'sticky',
    top: 0,
    maxHeight: 'calc(100vh - 160px)',
    overflowY: 'auto',
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground2,
    borderRadius: tokens.borderRadiusLarge,
  },
  text: { whiteSpace: 'pre-wrap', lineHeight: tokens.lineHeightBase400 },
  mark: { backgroundColor: tokens.colorPaletteYellowBackground2, color: 'inherit', cursor: 'pointer' },
  active: { backgroundColor: tokens.colorPaletteYellowBackground3, outline: `2px solid ${tokens.colorPaletteMarigoldBorderActive}` },
  muted: { color: tokens.colorNeutralForeground3 },
});

export function JdPanel({
  title,
  segments,
  selectedId,
  onSelect,
}: {
  title: string;
  segments: JdSegment[] | null;
  selectedId: string | null;
  onSelect: (criterionId: string) => void;
}) {
  const styles = useStyles();
  const active = useRef<HTMLElement | null>(null);

  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [selectedId]);

  return (
    <aside className={styles.panel} aria-label="Job description">
      <Subtitle2>{title}</Subtitle2>
      {segments === null ? (
        <Body1 className={styles.muted}>No job description text for this version.</Body1>
      ) : (
        <Body1 as="p" className={styles.text}>
          {segments.map((s, i) => {
            if (s.criterionIds.length === 0) return <span key={i}>{s.text}</span>;
            const isActive = selectedId !== null && s.criterionIds.includes(selectedId);
            return (
              <mark
                key={i}
                ref={isActive ? (el) => void (active.current = el) : undefined}
                className={mergeClasses(styles.mark, isActive && styles.active)}
                onClick={() => onSelect(s.criterionIds[0])}
              >
                {s.text}
              </mark>
            );
          })}
        </Body1>
      )}
    </aside>
  );
}
