import { Caption1, Spinner, Text, makeStyles, mergeClasses } from '@fluentui/react-components';
import { ArrowRight16Regular, Briefcase20Regular, DataTrending20Regular, DocumentText20Regular, ShieldCheckmark20Regular } from '@fluentui/react-icons';
import { useEffect, useState, type ReactNode } from 'react';
import type { HomeData, TaOsData } from '../../data/types';
import { aiActionStates } from '../../domain/home';
import { ROLE_SECTIONS, STEP_STATE, firstRoleSection, roleSteps, workflowSteps, type RoleSection, type WorkflowStep } from '../../domain/workflow';
import { Chip } from '../ui/Chip';
import { C } from '../ui/colors';

const useStyles = makeStyles({
  root: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
  bar: { backgroundColor: '#F3F4F6', padding: '16px 24px 0' },
  inner: { width: '100%', maxWidth: '1392px', margin: '0 auto' },
  sections: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) auto',
    gap: '12px',
    // On a phone: the three sections in one compact row, the kit link under them.
    '@media (max-width: 760px)': { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' },
  },
  section: {
    textAlign: 'left',
    font: 'inherit',
    cursor: 'pointer',
    padding: '12px 14px',
    borderRadius: '8px',
    border: `1px solid ${C.border}`,
    backgroundColor: '#FFFFFF',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    minWidth: 0,
    ':hover': { border: `1px solid ${C.borderStrong}` },
    ':focus-visible': { outline: `2px solid ${C.stage}`, outlineOffset: '1px' },
    '@media (max-width: 760px)': { padding: '8px', overflow: 'hidden' },
  },
  on: {
    border: `2px solid ${C.text}`,
    padding: '11px 13px',
    backgroundColor: C.selectedRow,
    ':hover': { border: `2px solid ${C.text}` },
    '@media (max-width: 760px)': { padding: '7px' },
  },
  head: { display: 'flex', alignItems: 'center', gap: '6px 8px', flexWrap: 'wrap' },
  icon: { color: C.muted, display: 'flex', '@media (max-width: 760px)': { display: 'none' } },
  grow: { flex: 1, whiteSpace: 'nowrap', '@media (max-width: 760px)': { whiteSpace: 'normal', fontSize: '13px' } },
  summary: {
    color: C.muted,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    '@media (max-width: 760px)': { display: 'none' },
  },
  kit: {
    font: 'inherit',
    cursor: 'pointer',
    alignSelf: 'stretch',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '0 12px',
    border: `1px dashed ${C.borderStrong}`,
    borderRadius: '8px',
    backgroundColor: 'transparent',
    color: C.link,
    whiteSpace: 'nowrap',
    ':hover': { color: C.linkHover, textDecoration: 'underline' },
    '@media (max-width: 760px)': { gridColumn: '1 / -1', padding: '8px 12px' },
  },
  body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
});

const ICON: Record<RoleSection, ReactNode> = {
  jd: <DocumentText20Regular />,
  criteria: <ShieldCheckmark20Regular />,
  market: <DataTrending20Regular />,
};
const TITLE: Record<RoleSection, string> = { jd: 'Job description', criteria: 'Criteria', market: 'Market brief' };

/**
 * The Role tab: the job description, the criteria drawn from it and the market brief, one section at a time, each with
 * where it stands (the Overview's workflow steps). Each section is its own page with its own decision bar; this only
 * switches between them, so nothing about approving, locking or acknowledging changes.
 */
export function RoleLayout({
  data,
  requisitionId,
  reloadKey,
  section,
  onSection,
  onOpenInterviews,
  children,
}: {
  data: TaOsData;
  requisitionId: string;
  reloadKey: number;
  /** null: open the section that needs a person, else the one the AI can start, else the job description. */
  section: RoleSection | null;
  onSection: (section: RoleSection) => void;
  onOpenInterviews: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  const [steps, setSteps] = useState<WorkflowStep[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((home: HomeData) => {
        if (cancelled) return;
        const s = workflowSteps(home, aiActionStates(home));
        setSteps(s);
        if (!section) onSection(firstRoleSection(s));
      })
      .catch(() => {
        if (cancelled) return;
        setSteps([]);
        if (!section) onSection('jd');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onSection is the parent's setter
  }, [data, requisitionId, reloadKey, section]);

  const role = steps ? roleSteps(steps) : [];
  return (
    <div className={styles.root}>
      <div className={styles.bar}>
        <nav className={mergeClasses(styles.inner, styles.sections)} aria-label="Role sections">
          {ROLE_SECTIONS.map((tab) => {
            const step = role.find((s) => s.tab === tab);
            const state = step ? STEP_STATE[step.state] : null;
            return (
              <button
                key={tab}
                type="button"
                className={mergeClasses(styles.section, section === tab && styles.on)}
                aria-current={section === tab ? 'page' : undefined}
                aria-label={`${TITLE[tab]}${state ? `, ${state.text}` : ''}`}
                onClick={() => onSection(tab)}
              >
                <span className={styles.head}>
                  <span className={styles.icon}>{ICON[tab]}</span>
                  <Text weight="semibold" className={styles.grow}>
                    {TITLE[tab]}
                  </Text>
                  {state && (
                    <Chip kind={state.chip} size="small">
                      {state.text}
                    </Chip>
                  )}
                </span>
                {step && <Caption1 className={styles.summary}>{step.summary}</Caption1>}
              </button>
            );
          })}
          <button type="button" className={styles.kit} onClick={onOpenInterviews}>
            <Briefcase20Regular />
            Interview questions
            <ArrowRight16Regular />
          </button>
        </nav>
      </div>
      <div className={styles.body}>{section ? children : <Spinner label="Opening the role" />}</div>
    </div>
  );
}
