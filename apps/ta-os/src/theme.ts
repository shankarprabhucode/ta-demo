import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';

// The redesign's tokens (taos-handoff/design-tokens.json): one blue, #0F5FAE, at the brand's 80 step, so Fluent's primary
// button and selected tab use it. Blue fill is for the current stage and the one primary button only.
const brand: BrandVariants = {
  10: '#020B16',
  20: '#071A31',
  30: '#0A274B',
  40: '#0C3363',
  50: '#0D3F7A',
  60: '#0E4B91',
  70: '#0B4A87',
  80: '#0F5FAE',
  90: '#2C70B8',
  100: '#4A82C2',
  110: '#6694CC',
  120: '#82A7D6',
  130: '#9DBADF',
  140: '#B8CDE9',
  150: '#D3E1F2',
  160: '#F2F7FC',
};

export const taTheme: Theme = {
  ...createLightTheme(brand),
  fontFamilyBase: "'Segoe UI', 'Segoe UI Web (West European)', Inter, system-ui, sans-serif",
  colorNeutralForeground1: '#1F1F1F',
  colorNeutralForeground2: '#404040',
  colorNeutralForeground3: '#5C5C5C',
  colorNeutralForegroundDisabled: '#767676',
  colorNeutralBackground2: '#F3F4F6',
  colorNeutralStroke1: '#C7C7C7',
  colorNeutralStroke2: '#E1E1E1',
  colorNeutralStroke3: '#EDEDED',
  borderRadiusMedium: '6px',
  borderRadiusLarge: '8px',
  borderRadiusXLarge: '8px',
};
