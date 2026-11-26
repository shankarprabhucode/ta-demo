import { Field, Input, makeStyles } from '@fluentui/react-components';
import { useState } from 'react';
import { usePage } from '../components/page/styles';
import { JdSourceField, PersonField } from '../components/requisition/RequisitionDialogs';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { BackLink, PageHead } from '../components/ui/PageHead';
import { Steps } from '../components/ui/Steps';
import type { JdSource, RequisitionInput } from '../data/types';
import { requisitionProblems, teamPicks, toSource, type JdDraft, type TeamPick } from '../domain/requisitions';
import { T } from '../tokens';

const useStyles = makeStyles({
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  form: { flex: '999 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '18px' },
  row: { display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'flex-start', '> *': { flex: '1 1 220px' } },
  people: { display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 },
  extra: { display: 'flex', gap: '8px', alignItems: 'flex-end', '> :first-child': { flex: 1, minWidth: 0 } },
  aside: { flex: '1 1 300px' },
  muted: { fontSize: T.type.meta, color: T.color.muted, margin: '0 0 6px' },
  error: { color: T.color.status.red.text },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' },
});

/**
 * New requisition (design G): the requisition's details and the job description as the hiring manager sent it.
 * Creating it saves the JD as v1, which starts the AI's draft of the brief; every step of the brief then waits for a
 * person. The first hiring manager and the first recruiter are the primaries, who get the cards and reminders; any
 * others join the hiring team (ADR 0006).
 */

type Person = { id: string; name: string };

/** One role's people: the primary first, then any others, each removable, and a button to add one more. */
function PeopleField({ role, people, value, onChange }: { role: TeamPick['role']; people: Person[]; value: (string | null)[]; onChange: (ids: (string | null)[]) => void }) {
  const styles = useStyles();
  const lower = role.toLowerCase();
  const setAt = (i: number, id: string | null) => onChange(value.map((v, at) => (at === i ? id : v)));
  // A person is offered once per role.
  const free = (i: number) => people.filter((p) => p.id === value[i] || !value.includes(p.id));
  return (
    <div className={styles.people} role="group" aria-label={`${role}s`}>
      <PersonField label={role} people={free(0)} value={value[0] ?? null} onChange={(id) => setAt(0, id)} hint={value.length > 1 ? 'Primary: gets the cards and reminders.' : undefined} />
      {value.slice(1).map((id, at) => {
        const i = at + 1;
        return (
          <div key={i} className={styles.extra}>
            <PersonField label={`${role} ${i + 1}`} required={false} people={free(i)} value={id} onChange={(next) => setAt(i, next)} />
            <Button aria-label={`Remove ${lower} ${i + 1}`} onClick={() => onChange(value.filter((_, x) => x !== i))}>
              Remove
            </Button>
          </div>
        );
      })}
      <div>
        <Button compact disabled={value.length > people.length} onClick={() => onChange([...value, null])}>
          Add another {lower}
        </Button>
      </div>
    </div>
  );
}


export function NewRequisition({
  initial,
  people,
  busy,
  error,
  onSave,
  onCancel,
}: {
  initial: RequisitionInput;
  people: { id: string; name: string }[];
  busy: boolean;
  error: string | null;
  /** team: the further hiring managers and recruiters, to add to the hiring team once the requisition exists. */
  onSave: (input: RequisitionInput, jd: JdSource, team: TeamPick[]) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const [input, setInput] = useState<RequisitionInput>(initial);
  const [jd, setJd] = useState<JdDraft>({ kind: 'text', text: '' });
  const [tried, setTried] = useState(false);
  const [managers, setManagers] = useState<(string | null)[]>([initial.hiringManagerId]);
  const [recruiters, setRecruiters] = useState<(string | null)[]>([initial.recruiterId]);
  const problems = requisitionProblems(input, jd);
  const set = (over: Partial<RequisitionInput>) => setInput((i) => ({ ...i, ...over }));
  return (
    <div className={page.root}>
      <div className={page.page}>
        <BackLink to="Requisitions" onClick={onCancel} />
        <PageHead title="New requisition" sub="A few details and the job description as you have it today. The AI takes it from there." />
        <div className={styles.columns}>
          <Card label="New requisition" padded className={styles.form}>
            <form
              noValidate
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                setTried(true);
                if (problems.length === 0) onSave(input, toSource(jd), [...teamPicks('Hiring manager', managers), ...teamPicks('Recruiter', recruiters)]);
              }}
            >
              <div className={styles.row}>
                <Field label="ATS requisition ID" hint="Optional. The number this requisition has in the ATS. TA OS also gives it its own REQ number.">
                  <Input value={input.atsId ?? ''} maxLength={50} placeholder="e.g. 20415" onChange={(_, d) => set({ atsId: d.value })} />
                </Field>
                <Field label="Role title" required>
                  <Input value={input.name} maxLength={200} placeholder="e.g. Senior data engineer" onChange={(_, d) => set({ name: d.value })} />
                </Field>
              </div>
              <div className={styles.row}>
                <Field label="Grade" hint="Optional. A to F, with the sub-level if the band has one.">
                  <Input value={input.level} maxLength={2} placeholder="e.g. B2" onChange={(_, d) => set({ level: d.value.toUpperCase() })} />
                </Field>
                <Field label="Location" required hint="More than one place: separate them with commas.">
                  <Input value={input.location} maxLength={100} placeholder="e.g. Toronto, Pune" onChange={(_, d) => set({ location: d.value })} />
                </Field>
              </div>
              <div className={styles.row}>
                <PeopleField
                  role="Hiring manager"
                  people={people}
                  value={managers}
                  onChange={(ids) => (setManagers(ids), set({ hiringManagerId: ids[0] ?? null }))}
                />
                <PeopleField role="Recruiter" people={people} value={recruiters} onChange={(ids) => (setRecruiters(ids), set({ recruiterId: ids[0] ?? null }))} />
              </div>
              <JdSourceField value={jd} rows={12} onChange={setJd} />
              {tried && problems.length > 0 && (
                <div role="alert" className={styles.error}>
                  {problems.join(' ')}
                </div>
              )}
              {error && (
                <div role="alert" className={styles.error}>
                  {error}
                </div>
              )}
              <div className={styles.actions}>
                <Button appearance="primary" type="submit" disabled={busy}>
                  Create and draft the brief
                </Button>
                <Button disabled={busy} onClick={onCancel}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
          <Card title="What happens next" padded className={styles.aside}>
            <p className={styles.muted}>Each step is drafted by AI and waits for a person. Your original is kept as v1.</p>
            <Steps
              steps={[
                { title: 'Job description is optimized', text: 'Rewritten in plain language around the locked criteria. You approve the posting text.' },
                { title: 'Criteria are extracted', text: 'Must-haves and nice-to-haves, each with an evidence rule; discriminatory or inflated ones are flagged. You lock them first.' },
                { title: 'Market is researched', text: 'Pay, open roles and how often each skill is asked for, when you ask for it. Advisory; you acknowledge it.' },
                { title: 'Open for candidates', text: 'From the inbox or added by hand. Every resume is checked against the watchlists and matched to the criteria.' },
              ]}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
