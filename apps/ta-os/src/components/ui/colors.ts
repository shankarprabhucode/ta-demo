import { T } from '../../tokens';

// Semantic colours, named by meaning and taken from the design tokens (tokens.ts). One meaning per colour; every
// colour carries its word, so a status never rests on colour alone.

const { status } = T.color;

export const C = {
  text: T.color.ink,
  muted: T.color.muted,
  canvas: T.color.ground,
  surface: T.color.surface,
  border: T.color.border,
  borderStrong: T.color.inputBorder,
  divider: T.color.divider,
  /** A dark bar (the scorecard's decision bar); the top bar itself is white. */
  appBar: T.color.ink,
  appBarText: '#D8DAE0',
  accent: T.color.accent,
  link: T.color.accent,
  linkHover: T.color.accentHover,
  selectedRow: T.color.accentPanel,
  info: T.color.accentTint,
  stage: T.color.accent,
  brandTint: T.color.accentTint,
  met: { fill: status.green.bg, text: status.green.text, border: status.green.bg },
  partly: { fill: status.amber.bg, text: status.amber.text, border: status.amber.bg },
  unclear: { fill: status.unclear.bg, text: status.unclear.text, border: status.unclear.outline },
  notMet: { fill: status.red.bg, text: status.red.text, border: status.red.bg },
  aiDraft: { fill: status.info.bg, text: status.info.text, border: status.info.bg },
  human: { fill: T.color.ink, text: '#FFFFFF' },
  onTime: { fill: status.neutral.bg, text: status.neutral.text },
  infoBanner: { fill: T.color.accentPanel, border: T.color.accentPanelBorder, icon: T.color.accent },
  tint: T.color.warningPanel.bg,
} as const;
