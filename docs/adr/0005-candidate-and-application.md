# ADR 0005: Candidate (the person) and Application (one candidate on one requisition)

Date: 2026-11-08. Status: accepted (2026-11-08).

## Context

`ta_candidate` has one parental Requisition lookup, a queue, an evidence version, a resume and scorecards. It is what
an applicant tracking system calls an **application**: one person on one requisition. There is no record of the
person, so the same person on two requisitions is two unrelated rows with two codes, and the app can neither add a
candidate nor add an existing candidate to another requisition.

Applicant tracking systems (Greenhouse, Workday Recruiting, SuccessFactors, iCIMS, Lever) keep one record per person
and one per person per requisition. The TA team expects those words: a candidate is the person, an application is the
candidate on one requisition.

Dataverse cannot rename a table's schema name. Showing `ta_candidate` as "Application" and adding `ta_person` as
"Candidate" would invert the words in every flow, plugin and query, and would ship to staging and production. TA-Dev
holds only synthetic data plus REQ-1001 (real JD, synthetic candidates), and every environment is built from
`provision/`, so the model can be corrected now.

## Decision

- **`ta_candidate` is deleted and recreated as the person.** Candidate code `C-{SEQNUM:4}`, External ref (the ATS
  candidate id when an ATS adapter exists; empty in phase 1), Correlation id. **No name, email, phone or any other
  personal data.** It has no Requisition lookup because it holds no requisition data (rule 6 still holds). It is not
  deleted with a requisition.
- **`ta_application` is new: one candidate on one requisition.** Application code `APP-{SEQNUM:4}`; Requisition
  (parental, so the case file still deletes as one unit); Candidate (referential, restrict delete: a candidate with
  applications cannot be deleted); Queue (written only by `ta_Transition`); Current evidence version; Current resume;
  Correlation id. An alternate key on Requisition + Candidate allows one application per candidate per requisition.
- **Everything per requisition points at Application.** The Candidate lookups on Resume, Evidence version, Kit
  question (probes), Scorecard and Activity log become Application lookups.
- **Resumes stay per application.** Each is parsed, redacted and screened against its own requisition's criteria.
  Adding an existing candidate copies their newest original resume into the new application, which is parsed and
  redacted again. No evidence, scorecard or outcome crosses requisitions.
- **Kernel:** `ta_Transition` scope `Candidate` becomes `Application` and writes `ta_application.ta_queue`;
  `ta_Screen` reads and updates the application. Allowed transitions are unchanged.
- **Screens show the candidate code** (C-0042): within a requisition it is unique by the alternate key. The
  application code appears on the candidate's record on that requisition. Card payloads and app links carry
  `applicationId`. An application's Name is `<candidate code> on <requisition code>`, so lookups read well in the
  back office and on cards. Demo candidates carry External ref `synthetic:<manifest code>` so step 8 finds them again;
  their codes are Dataverse's own autonumber.
- **Two new app actions, written by the app** with its generated Dataverse services, as it already writes scorecards
  (adding a candidate is not a status or queue decision, so it needs no Custom API). **Add candidate**: a new
  candidate, an application and a resume with the uploaded file. **Add existing candidate**: a new application for a
  candidate on another requisition and a copy of their newest original resume. Either way the file upload starts the
  existing `TA - Auto parse resume`, then `ta_Redact`; matching runs from Overview as before. No new flow, so no file
  passes through a flow input. The alternate key refuses a second application for the same candidate.
- **Existing environments** (TA-Dev only) are moved by a one-off script, `provision/migrations/0005_candidate.py`,
  that removes what depends on the old table, deletes it and its dependent rows, then the normal steps rebuild and
  reseed. Staging and production are built fresh and never see the old table.

## Consequences

- Prompts, schemas of prompt outputs and the allowed transitions do not change; no prompt version or eval rerun.
- Every flow, card, agent tool, form, view, the code app's generated services and the synthetic generator change in
  one release; the card payload schema changes (`candidateId` → `applicationId`).
- TA-Dev loses its candidate-side rows (applications, resumes, evidence, scorecards, probes, their activity rows);
  step 8 reseeds synthetic ones. Requisitions, JDs, criteria, briefs and kits stay.
- Person-level erasure (phase 2) becomes possible: delete the candidate's applications, then the candidate.
- Phase 2 can map External ref to the ATS candidate id without another model change.
