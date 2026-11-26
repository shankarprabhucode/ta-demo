import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';
import { T } from './tokens';

// The Fluent theme, built from the design tokens (tokens.ts): the accent indigo at the ramp's 80 step and its hover at
// 70, so Fluent's primary button, links, selected tab and focus ring use them. Change values in tokens.ts only.
export const brand: BrandVariants = {
  10: '#04061A',
  20: '#0A0E33',
  30: '#10164D',
  40: '#161E66',
  50: '#1C2680',
  60: '#232F96',
  70: T.color.accentHover,
  80: T.color.accent,
  90: '#5261DE',
  100: '#6976E3',
  110: '#808BE8',
  120: '#979FED',
  130: '#AEB4F1',
  140: T.color.accentPanelBorder,
  150: '#E0E3FA',
  160: T.color.accentTint,
};

export const taTheme: Theme = {
  ...createLightTheme(brand),
  // Inter is bundled with the app (main.tsx), not fetched: the Power Apps player may block font sites.
  fontFamilyBase: T.font,
  colorNeutralForeground1: T.color.ink,
  colorNeutralForeground2: T.color.navText,
  colorNeutralForeground3: T.color.muted,
  colorNeutralForegroundDisabled: '#767B86',
  colorNeutralBackground2: T.color.ground,
  colorNeutralStroke1: T.color.inputBorder,
  colorNeutralStroke2: T.color.border,
  colorNeutralStroke3: T.color.divider,
  colorNeutralStrokeAccessible: '#8A909C',
  borderRadiusMedium: T.radius.control,
  borderRadiusLarge: T.radius.card,
  borderRadiusXLarge: T.radius.card,
};
