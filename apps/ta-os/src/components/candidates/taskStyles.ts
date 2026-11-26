import { makeStyles } from '@fluentui/react-components';
import { T } from '../../tokens';

/** The layout of a single-task page (designs L, M, N, S and I): a narrow column, a head, then cards. */
export const useTask = makeStyles({
  root: { width: '100%', display: 'flex', flexDirection: 'column', gap: T.space.cardGap, minWidth: 0 },
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  main: { flex: '999 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap },
  side: { flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: T.space.cardGap },
  half: { flex: '1 1 380px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '12px' },
  stack: { display: 'flex', flexDirection: 'column', gap: '12px' },
  label: { fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted, margin: 0 },
  text: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
  note: { padding: '12px 16px', borderRadius: T.radius.control, backgroundColor: T.color.accentPanel, border: `1px solid ${T.color.accentPanelBorder}`, fontSize: T.type.meta },
  quote: { margin: 0, padding: '12px 16px', borderRadius: T.radius.control, backgroundColor: T.color.surfaceSubtle, border: `1px solid ${T.color.divider}`, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  kv: { display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '9px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta, margin: 0 },
  k: { color: T.color.muted },
  v: { margin: 0, fontWeight: 600, textAlign: 'right' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '8px 12px', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderTop: `1px solid ${T.color.divider}`, fontSize: T.type.meta },
  grow: { flex: '1 1 240px', minWidth: 0 },
  chips: { display: 'inline-flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
  link: { background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: T.color.accent, cursor: 'pointer', textAlign: 'left', ':hover': { color: T.color.accentHover, textDecoration: 'underline' }, ':focus-visible': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px', borderRadius: '2px' } },
  error: { color: T.color.status.red.text, fontSize: T.type.meta },
  h3: { margin: 0, fontSize: '15px', lineHeight: '21px', fontWeight: 700 },
  strong: { fontWeight: 600, color: T.color.ink },
});
