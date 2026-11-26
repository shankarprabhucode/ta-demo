import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { createContext, useContext } from 'react';
import { C } from '../ui/colors';

/** The requisition pages' look: a grey page, centred content, white cards. */
const usePageBase = makeStyles({
  root: {
    flex: 1,
    overflowY: 'auto',
    backgroundColor: '#F3F4F6',
    padding: '20px 24px 0',
    display: 'flex',
    flexDirection: 'column',
  },
  // Full width of a 1392 px container on every screen; no two-thirds pages.
  page: { width: '100%', maxWidth: '1392px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '32px' },
  card: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #E1E1E1',
    borderRadius: '8px',
    minWidth: 0,
  },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, padding: '20px' },
  heading: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
  headingIcon: { color: '#5C5C5C', fontSize: '20px', display: 'flex' },
  muted: { color: '#5C5C5C' },
  h2: { fontSize: '17px', lineHeight: '24px', fontWeight: tokens.fontWeightBold, margin: 0 },
  h3: { fontSize: '15px', lineHeight: '22px', fontWeight: tokens.fontWeightBold, margin: 0 },
  th: { fontSize: '12px', fontWeight: tokens.fontWeightSemibold, textTransform: 'uppercase', letterSpacing: '0.03em', color: '#5C5C5C' },
  link: {
    color: C.link,
    background: 'none',
    border: 'none',
    padding: 0,
    font: 'inherit',
    cursor: 'pointer',
    textDecoration: 'none',
    ':hover': { textDecoration: 'underline', color: C.linkHover },
  },
  // One card (Overview's open step): the page is the card, and the cards inside it are flat sections with a rule between.
  onePage: { boxSizing: 'border-box', backgroundColor: '#FFFFFF', border: '1px solid #E4E6EA', borderRadius: '12px', padding: '24px 28px', gap: '24px', marginBottom: '24px', paddingBottom: '24px' },
  flatCard: { border: 'none', borderRadius: 0, backgroundColor: 'transparent' },
  flatSection: { padding: 0 },
});

/** True inside Overview's open step: the page draws as one card (usePage hands back flat cards). */
export const OneCard = createContext(false);

export function usePage() {
  const base = usePageBase();
  const one = useContext(OneCard);
  if (!one) return base;
  return { ...base, page: mergeClasses(base.page, base.onePage), card: mergeClasses(base.card, base.flatCard), section: mergeClasses(base.section, base.flatSection) };
}

/** A list of people or scorecards down the left of a page, with the open one marked. */
export const usePickList = makeStyles({
  layout: { display: 'grid', gridTemplateColumns: '240px minmax(0, 1fr)', gap: tokens.spacingHorizontalL, alignItems: 'start' },
  list: {
    position: 'sticky',
    top: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    padding: tokens.spacingHorizontalS,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusXLarge,
  },
  item: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalXXS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    border: '1px solid transparent',
    boxShadow: 'none',
    backgroundColor: 'transparent',
    ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover },
  },
  selected: { backgroundColor: tokens.colorBrandBackground2, border: `1px solid ${tokens.colorBrandStroke2}`, ':hover': { backgroundColor: tokens.colorBrandBackground2 } },
  line: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, width: '100%' },
  dot: { width: '8px', height: '8px', borderRadius: tokens.borderRadiusCircular, flexShrink: 0 },
  done: { backgroundColor: tokens.colorPaletteGreenBorderActive },
  waiting: { backgroundColor: tokens.colorPaletteMarigoldBorderActive },
});
