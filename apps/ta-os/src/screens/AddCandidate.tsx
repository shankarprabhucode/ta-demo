import { Checkbox, Field, Select, makeStyles } from '@fluentui/react-components';
import { useEffect, useMemo, useState } from 'react';
import { RESUME_TYPES } from '../components/candidates/AddCandidateDialog';
import { usePage } from '../components/page/styles';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { BackLink, PageHead } from '../components/ui/PageHead';
import { Steps } from '../components/ui/Steps';
import type { Requisition, TaOsData } from '../data/types';
import { addableCandidates, listedApplications, type ListedApplication } from '../domain/candidates';
import { T } from '../tokens';

const useStyles = makeStyles({
  columns: { display: 'flex', flexWrap: 'wrap', gap: T.space.cardGap, alignItems: 'flex-start' },
  form: { flex: '999 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '18px' },
  aside: { flex: '1 1 300px' },
  drop: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    padding: '28px 20px',
    border: `1.5px dashed ${T.color.accentPanelBorder}`,
    borderRadius: T.radius.card,
    backgroundColor: T.color.accentPanel,
    textAlign: 'center',
    ':focus-within': { outline: `2px solid ${T.color.accent}`, outlineOffset: '2px' },
  },
  muted: { fontSize: T.type.meta, color: T.color.muted, margin: 0 },
  error: { color: T.color.status.red.text },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
});

/**
 * Add candidate (design O): for a resume that did not come through the watched inbox. The resume, the requisition, and
 * whether the person has applied before (then they keep their candidate ID and their newest resume is copied). From
 * here on it is the same path as an emailed application: watchlist check, AI match, recruiter screen.
 */
export function AddCandidate({
  data,
  requisitions,
  requisitionId,
  backTo,
  onDone,
  onCancel,
}: {
  data: TaOsData;
  requisitions: Requisition[];
  /** The requisition it was opened from, already chosen. */
  requisitionId: string | null;
  backTo: string;
  /** Told the requisition and the new candidate's code once added. */
  onDone: (requisitionId: string, message: string) => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const page = usePage();
  const open = requisitions.filter((r) => r.status !== 'Closed');
  const [reqId, setReqId] = useState(requisitionId ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [before, setBefore] = useState(false);
  const [candidateId, setCandidateId] = useState('');
  const [all, setAll] = useState<ListedApplication[]>([]);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Everyone who has applied anywhere, for "applied before". Optional: the page works without it.
  useEffect(() => {
    let cancelled = false;
    data
      .loadAllRequisitions()
      .then((homes) => !cancelled && setAll(listedApplications(homes)))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);
  const known = useMemo(() => (reqId ? addableCandidates(all, reqId) : []), [all, reqId]);

  const problem = !reqId ? 'Choose the requisition.' : before ? (candidateId ? null : 'Choose the candidate ID they already have.') : file ? null : 'Choose the resume file.';
  const label = open.find((r) => r.id === reqId);

  const add = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    setError(null);
    try {
      const code = before ? await data.addExistingCandidate(reqId, candidateId) : await data.addCandidate(reqId, file!);
      onDone(reqId, `${code} ${before ? `now applies to ${label?.code ?? 'the requisition'} as well` : `added to ${label?.code ?? 'the requisition'}`}. The resume is being read and checked against the watchlists, then matched to the criteria by itself.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={page.root}>
      <div className={page.page}>
        <BackLink to={backTo} onClick={onCancel} />
        <PageHead title="Add candidate" sub="For a resume that did not come through the watched inbox: a referral, an agency, a walk-in." />
        <div className={styles.columns}>
          <Card label="Add candidate" padded className={styles.form}>
            <form
              noValidate
              className={styles.form}
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
            >
              {!before && (
                <Field label="Resume" required hint="PDF, Word or an image of the resume. Synthetic resumes only in this proof of concept.">
                  <div className={styles.drop}>
                    <input type="file" accept={RESUME_TYPES} aria-label="Resume file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                    <p className={styles.muted}>{file ? file.name : 'Choose the file. It is read and redacted before any AI step sees it.'}</p>
                  </div>
                </Field>
              )}
              <Field label="Requisition" required>
                <Select value={reqId} onChange={(_, d) => (setReqId(d.value), setCandidateId(''))}>
                  <option value="">Choose a requisition</option>
                  {open.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} {r.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Checkbox label="This person has applied before: add to an existing candidate ID" checked={before} onChange={(_, d) => setBefore(d.checked === true)} />
              {before && (
                <Field label="Candidate ID" required hint="Their newest resume is copied to this requisition, read and matched again. Nothing else comes across.">
                  <Select value={candidateId} disabled={!reqId || known.length === 0} onChange={(_, d) => setCandidateId(d.value)}>
                    <option value="">{!reqId ? 'Choose the requisition first' : known.length ? 'Choose a candidate' : 'No candidate on another requisition'}</option>
                    {known.map((p) => (
                      <option key={p.candidateId} value={p.candidateId}>
                        {p.code} · {p.applications.map((a) => a.requisition.code).join(', ')}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {tried && problem && (
                <div role="alert" className={styles.error}>
                  {problem}
                </div>
              )}
              {error && (
                <div role="alert" className={styles.error}>
                  {error}
                </div>
              )}
              <div className={styles.actions}>
                <Button appearance="primary" type="submit" disabled={busy}>
                  Add candidate
                </Button>
                <Button disabled={busy} onClick={onCancel}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
          <Card title="What happens next" padded className={styles.aside}>
            <p className={styles.muted}>Exactly the same path as an emailed application.</p>
            <Steps
              steps={[
                { title: 'Gets a candidate ID', text: 'Shown by ID: GTAOS keeps no name, email or phone number.' },
                { title: 'Watchlist check', text: 'A hit is flagged for a person to clear or confirm. Nobody is rejected by it.' },
                { title: 'AI match', text: "Against the requisition's locked criteria, when you run it from the pipeline." },
                { title: 'Recruiter screen', text: "Appears in the pipeline for the recruiter's decision." },
              ]}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
