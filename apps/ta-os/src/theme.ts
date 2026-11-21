import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';

// The brand theme: brand blue #0070AD at the ramp's 80 step, so Fluent's primary button, links, selected tab and focus
// ring use it. All brand values live here and in components/ui/colors.ts; change them in these two files only.
export const brand: BrandVariants = {
  10: '#000D15',
  20: '#001926',
  30: '#002437',
  40: '#002F49',
  50: '#003C5D',
  60: '#004A72',
  70: '#005C8E',
  80: '#0070AD',
  90: '#1F81B7',
  100: '#3D92C1',
  110: '#5CA3CB',
  120: '#7AB5D4',
  130: '#99C6DE',
  140: '#B8D7E8',
  150: '#D6E8F2',
  160: '#F2F8FB',
};

export const taTheme: Theme = {
  ...createLightTheme(brand),
  // Ubuntu is bundled with the app (main.tsx), not fetched: the Power Apps player may block font sites. Its Medium (500)
  // stands in for semibold, which Ubuntu does not have.
  fontFamilyBase: "Ubuntu, 'Segoe UI', system-ui, sans-serif",
  fontWeightSemibold: 500,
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
