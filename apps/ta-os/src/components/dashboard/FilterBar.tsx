import { Button, Dropdown, Option, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Dismiss16Regular, Filter16Regular } from '@fluentui/react-icons';
import { NO_FILTER, type DashboardFilter, type FilterOptions, type OpenedPeriod } from '../../domain/dashboard';
import { useCardStyles } from './styles';

const useStyles = makeStyles({
  bar: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, flexWrap: 'wrap', padding: tokens.spacingHorizontalS },
  icon: { color: tokens.colorNeutralForeground3, margin: `0 ${tokens.spacingHorizontalXS}` },
  dropdown: { minWidth: '160px' },
  set: { backgroundColor: tokens.colorBrandBackground2, border: `1px solid ${tokens.colorBrandStroke1}` },
  spacer: { flexGrow: 1 },
});

const ANY = '__any';
const PERIODS: { value: OpenedPeriod; text: string }[] = [
  { value: 'all', text: 'Opened any time' },
  { value: '30', text: 'Opened in the last 30 days' },
  { value: '90', text: 'Opened in the last 90 days' },
  { value: 'year', text: 'Opened this year' },
];

/** One slim bar of filters for the whole page; a filter that is set is drawn in the brand colour. */
export function FilterBar({ filter, options, onChange }: { filter: DashboardFilter; options: FilterOptions; onChange: (f: DashboardFilter) => void }) {
  const card = useCardStyles();
  const styles = useStyles();
  const pick = (label: string, any: string, value: string | null, items: { value: string; text: string }[], set: (v: string | null) => void) => (
    <Dropdown
      size="small"
      className={mergeClasses(styles.dropdown, value !== null && styles.set)}
      aria-label={label}
      value={items.find((i) => i.value === value)?.text ?? any}
      selectedOptions={[value ?? ANY]}
      onOptionSelect={(_, d) => set(d.optionValue === ANY || !d.optionValue ? null : d.optionValue)}
    >
      <Option value={ANY}>{any}</Option>
      {items.map((i) => (
        <Option key={i.value} value={i.value}>
          {i.text}
        </Option>
      ))}
    </Dropdown>
  );
  const changed = JSON.stringify({ ...filter, mine: false }) !== JSON.stringify(NO_FILTER);

  return (
    <div className={mergeClasses(card.card, styles.bar)} role="search" aria-label="Filter the dashboard">
      <Filter16Regular className={styles.icon} aria-hidden />
      {pick('Recruiter', 'Any recruiter', filter.recruiterId, options.recruiters.map((p) => ({ value: p.id, text: p.name })), (v) =>
        onChange({ ...filter, recruiterId: v }),
      )}
      {pick('Hiring manager', 'Any hiring manager', filter.hiringManagerId, options.hiringManagers.map((p) => ({ value: p.id, text: p.name })), (v) =>
        onChange({ ...filter, hiringManagerId: v }),
      )}
      {pick('Location', 'Any location', filter.location, options.locations.map((l) => ({ value: l, text: l })), (v) => onChange({ ...filter, location: v }))}
      {pick('Level', 'Any level', filter.level, options.levels.map((l) => ({ value: l, text: l })), (v) => onChange({ ...filter, level: v }))}
      <Dropdown
        size="small"
        className={mergeClasses(styles.dropdown, filter.opened !== 'all' && styles.set)}
        aria-label="Opened"
        value={PERIODS.find((p) => p.value === filter.opened)?.text}
        selectedOptions={[filter.opened]}
        onOptionSelect={(_, d) => d.optionValue && onChange({ ...filter, opened: d.optionValue as OpenedPeriod })}
      >
        {PERIODS.map((p) => (
          <Option key={p.value} value={p.value}>
            {p.text}
          </Option>
        ))}
      </Dropdown>
      <span className={styles.spacer} />
      {changed && (
        <Button size="small" appearance="subtle" icon={<Dismiss16Regular />} onClick={() => onChange({ ...NO_FILTER, mine: filter.mine })}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
