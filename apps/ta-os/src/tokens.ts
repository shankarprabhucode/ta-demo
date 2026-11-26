// The design tokens (design/ta-os-design/tokens.json): every colour, size and radius of the app, in this file only.
// theme.ts builds the Fluent theme from them and components/ui/colors.ts names them by meaning.

export const T = {
  font: "Inter, 'Segoe UI', system-ui, sans-serif",
  type: {
    body: { size: '14px', lineHeight: '20px' },
    meta: '13px',
    label: '12px',
    pageTitle: { size: '28px', lineHeight: '34px', letterSpacing: '-0.015em' },
    detailTitle: { size: '26px', lineHeight: '32px', letterSpacing: '-0.015em' },
    sectionHeading: '16px',
    stat: '28px',
    sectionLabelSpacing: '0.04em',
  },
  color: {
    ground: '#F6F6F3',
    surface: '#FFFFFF',
    surfaceSubtle: '#FBFBF9',
    boardColumn: '#EFEFEA',
    navHover: '#F1F1EC',
    ink: '#16181D',
    muted: '#5B6270',
    navText: '#4A5160',
    border: '#E6E6E1',
    divider: '#EDEDE8',
    inputBorder: '#D9D9D2',
    accent: '#3B4BD8',
    accentHover: '#2A37A8',
    accentTint: '#EEF0FD',
    accentPanel: '#F7F8FE',
    accentPanelBorder: '#C9CFF5',
    status: {
      green: { bg: '#E6F3EA', text: '#17603C' },
      amber: { bg: '#FBEFD5', text: '#7A4F00' },
      red: { bg: '#FBE9E7', text: '#A3241C' },
      neutral: { bg: '#EFEFEA', text: '#4A5160' },
      info: { bg: '#EEF0FD', text: '#2A37A8' },
      unclear: { bg: '#FFFFFF', text: '#4A5160', outline: '#8A909C' },
    },
    warningPanel: { bg: '#FFFBF2', border: '#EEDCB0' },
    dangerPanel: { bg: '#FDF5F4', border: '#F0C4BF' },
    matchBar: { met: '#17603C', partly: '#E3AE45', unclearOutline: '#8A909C', notRun: '#E4E4DE' },
  },
  radius: { card: '14px', control: '10px', boardCard: '12px', chip: '999px' },
  size: { control: '44px', compactControl: '36px', topBar: '60px' },
  // barMax is contentMax plus a gutter each side, so the bars' padded content lines up with the page's.
  space: { gutter: '32px', contentMax: '1240px', barMax: '1304px', cardGap: '20px', cardPadding: '24px', rowY: '12px' },
} as const;
