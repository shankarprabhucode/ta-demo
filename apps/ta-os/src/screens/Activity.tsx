import { Checkbox, MessageBar, MessageBarBody, Spinner, makeStyles, mergeClasses } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { usePage } from '../components/page/styles';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { Pills } from '../components/ui/Pills';
import type { HomeData, TaOsData } from '../data/types';
import { ACTIVITY_VIEWS, activityDays, type ActivityView } from '../domain/activity';
import { initialsOf } from '../domain/format';
import { T } from '../tokens';

const useStyles = makeStyles({
  bar: { display: 'flex', flexWrap: 'wrap', gap: '12px 20px', alignItems: 'center', justifyContent: 'space-between' },
  day: { padding: `14px ${T.space.cardPadding} 6px`, fontSize: T.type.label, fontWeight: 700, letterSpacing: T.type.sectionLabelSpacing, textTransform: 'uppercase', color: T.color.muted, margin: 0 },
  list: { listStyle: 'none', margin: 0, padding: 0 },
  row: { display: 'grid', gridTemplateColumns: '76px 36px minmax(0, 1fr)', gap: '12px', alignItems: 'start', padding: `${T.space.rowY} ${T.space.cardPadding}`, borderTop: `1px solid ${T.color.divider}` },
  failed: { backgroundColor: T.color.dangerPanel.bg },
  time: { fontSize: T.type.meta, color: T.color.muted, paddingTop: '6px', whiteSpace: 'nowrap' },
  who: { width: '32px', height: '32px', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700, backgroundColor: T.color.accentTint, color: T.color.status.info.text },
  auto: { backgroundColor: T.color.status.neutral.bg, color: T.color.status.neutral.text },
  title: { display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontWeight: 500, paddingTop: '5px' },
  note: { fontSize: T.type.meta, color: T.color.muted, whiteSpace: 'pre-wrap', marginTop: '2px' },
  foot: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
  empty: { padding: `16px ${T.space.cardPadding}`, color: T.color.muted },
});

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * A requisition's activity (design U): every decision, move, reminder and automated step, by day, newest first. The
 * same line several times in a row is shown once with its count unless "Group repeats" is off. Initials mark a
 * person's action and "Auto" an automated one, each also said in words for a screen reader.
 */
export function Activity({ data, requisitionId, reloadKey }: { data: TaOsData; requisitionId: string; reloadKey: number }) {
  const page = usePage();
  const styles = useStyles();
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ActivityView>('All');
  const [group, setGroup] = useState(true);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancelled = false;
    data
      .loadHome(requisitionId)
      .then((h) => !cancelled && setHome(h))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [data, requisitionId, reloadKey]);

  const codes = useMemo(() => Object.fromEntries((home?.applications ?? []).map((c) => [c.id, c.code])), [home]);
  const days = useMemo(() => (home ? activityDays(home.log, view, group, home.users, codes, now) : []), [home, view, group, codes, now]);
  // The sentence names the person who acted: at its start, or after "by" for a stage change.
  const actor = (sentence: string) => Object.values(home?.users ?? {}).find((n) => sentence.startsWith(n) || sentence.endsWith(`by ${n}`)) ?? null;

  return (
    <div className={page.root}>
      <div className={page.page}>
        {error && (
          <MessageBar intent="error">
            <MessageBarBody>{error}</MessageBarBody>
          </MessageBar>
        )}
        {!home && !error && <Spinner label="Loading activity" />}
        {home && (
          <>
            <div className={styles.bar}>
              <Pills label="Show" options={ACTIVITY_VIEWS.map((v) => ({ value: v, label: v }))} value={view} onChange={setView} />
              <Checkbox label="Group repeats" checked={group} onChange={(_, d) => setGroup(!!d.checked)} />
            </div>
            <Card label="Activity">
              {days.length === 0 && <div className={styles.empty}>No entries.</div>}
              {days.map((d) => (
                <section key={d.label} aria-label={d.label}>
                  <h2 className={styles.day}>{d.label}</h2>
                  <ol className={styles.list}>
                    {d.entries.map(({ line, count }) => {
                      const name = line.provenance === 'human' ? actor(line.sentence) : null;
                      return (
                        <li key={line.id} className={mergeClasses(styles.row, line.provenance === 'error' && styles.failed)}>
                          <span className={styles.time}>{line.at ? time.format(new Date(line.at)) : ''}</span>
                          <span className={mergeClasses(styles.who, !name && styles.auto)} role="img" aria-label={name ? `By ${name}` : line.provenance === 'error' ? 'Failed step' : line.provenance === 'human' ? 'By a person' : 'Automated'}>
                            {name ? initialsOf(name) : line.provenance === 'human' ? '?' : 'Auto'}
                          </span>
                          <div>
                            <div className={styles.title}>
                              {line.sentence}
                              {count > 1 && (
                                <Chip kind="neutral" size="small">
                                  × {count}
                                </Chip>
                              )}
                              {line.provenance === 'error' && (
                                <Chip kind="notMet" size="small">
                                  Error
                                </Chip>
                              )}
                              {line.missingReason && (
                                <Chip kind="partly" size="small">
                                  No reason recorded
                                </Chip>
                              )}
                            </div>
                            {line.note && <div className={styles.note}>{line.note}</div>}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </Card>
            <p className={styles.foot}>Initials mark a person&apos;s action; “Auto” marks an automated one. Every move and decision carries a name and a reason.</p>
          </>
        )}
      </div>
    </div>
  );
}
