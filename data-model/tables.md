# Tables

Sixteen tables in creation order. Column types are Dataverse designer types. Every table is user-owned (the default) and every `Requisition` lookup is **Parental**; other lookups are Referential, remove link on delete, so a demo requisition always deletes cleanly. No column security. `provision/02_tables.py` creates all of this from the same definitions.

---

## Core

### 1. Requisition (`ta_requisition`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | Role title |
| Requisition code | Autonumber `REQ-{SEQNUM:4}` | |
| Status | Choice: Requisition status | Written only by `ta_Transition` |
| Hiring manager | Lookup User | |
| Recruiter | Lookup User | |
| Level | Text 50 | Required on the form: the market brief looks up data by role title and level |
| Location | Text 100 | Required on the form |
| Current criteria version | Lookup Criteria version | Set at lock |
| Current JD version | Lookup JD version | Set at JD approval |
| Opened at | Date and time | |
| Closed at | Date and time | |
| Requested action | Choice: Requested action | The call to action: a person picks one and saves; one flow per value |
| Last run | Multiline text 4000 | Result or error of the last requested action, written by the flow |
| Correlation id | Text 64 | |

### 2. Activity log (`ta_activitylog`)

Append-only. One row for every transition, human decision, outcome, reminder and flow error.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<action> by <user> at <time>` |
| Requisition | Lookup Requisition | Parental |
| Candidate | Lookup Candidate | Optional |
| Kind | Choice: Log kind | |
| Action | Text 100 | `LockCriteria`, `Approve`, `MoveToInterview`, `Proceed`, `Close`… |
| Artifact | Text 50 | `Criteria version`, `JD version`, `Evidence version`, `Interview kit`, `Market brief`, `Scorecard` |
| Artifact id | Text 64 | |
| Artifact version | Whole number | |
| From value | Text 100 | Previous status or queue, for transitions |
| To value | Text 100 | |
| Actor | Lookup User | Signed-in user or card responder; empty for flow or kernel |
| Comment | Multiline text 4000 | Decision comment, hold reason, outcome reason, error message |
| Source | Choice: Action source | |
| Occurred at | Date and time | |
| Correlation id | Text 64 | |

## JD

### 3. JD version (`ta_jdversion`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 JD v1 original` |
| Requisition | Lookup Requisition | Parental |
| Version | Whole number | |
| Kind | Text 20 | `Original` or `Optimized` |
| Version status | Choice: Version status | Draft, Proposed, Approved, Superseded |
| Text | Multiline text 100000 | |
| Source file | File 32 MB | Optional upload |
| Based on JD version | Lookup JD version | |
| Criteria version | Lookup Criteria version | For optimized versions |
| Change summary | Multiline text 4000 | From the prompt |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Approved by | Lookup User | |
| Approved at | Date and time | |
| Correlation id | Text 64 | |

### 4. Criteria version (`ta_criteriaversion`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 criteria v2` |
| Requisition | Lookup Requisition | Parental |
| Version | Whole number | |
| Version status | Choice: Version status | Draft, Proposed, Locked, Superseded |
| JD version | Lookup JD version | |
| Locked by | Lookup User | |
| Locked at | Date and time | |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Correlation id | Text 64 | |

### 5. Criterion (`ta_criterion`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The criterion text |
| Requisition | Lookup Requisition | Parental |
| Criteria version | Lookup Criteria version | |
| Ordinal | Whole number | |
| Criterion type | Choice: Criterion type | |
| Definition | Multiline text 2000 | |
| Evidence rule | Multiline text 2000 | |
| Source quote | Text 1000 | The JD sentence it came from |
| Flag | Choice: Criterion flag | |
| Flag reason | Text 1000 | |
| Included in lock | Yes/No | Manager can exclude without deleting |

## Screening

### 6. Candidate (`ta_candidate`)

No personal data. The code is the only label shown anywhere.

| Column | Type | Notes |
|---|---|---|
| Name | Text 50 | Same as code |
| Candidate code | Autonumber `C-{SEQNUM:4}` | |
| Requisition | Lookup Requisition | Parental |
| Queue | Choice: Queue | Written only by `ta_Transition` |
| Current evidence version | Lookup Evidence version | |
| Current resume | Lookup Resume | Newest resume that parsed and redacted cleanly; set by `TA - Parse resume` |
| Correlation id | Text 64 | |

### 7. Resume (`ta_resume`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 100 | `C-0317 resume` |
| Requisition | Lookup Requisition | Parental |
| Candidate | Lookup Candidate | |
| Original file | File 32 MB | |
| Parsed text | Multiline text 1048576 | Output of AI Builder text recognition |
| Redacted text | Multiline text 1048576 | What every prompt reads |
| Redaction map | Multiline text 100000 | Placeholder to original, JSON |
| Parse status | Choice: Parse status | |
| Parse error | Text 1000 | |
| Redaction version | Text 64 | Kernel version, or `seed-manifest` for demo rows |
| Requested action | Choice: Requested action | `Parse resume` |
| Last run | Multiline text 4000 | Result or error of the last requested action |
| Correlation id | Text 64 | |

### 8. Evidence version (`ta_evidenceversion`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `C-0317 evidence v1 (criteria v2)` |
| Requisition | Lookup Requisition | Parental |
| Candidate | Lookup Candidate | |
| Criteria version | Lookup Criteria version | |
| Resume | Lookup Resume | The resume matching read; differs from the candidate's Current resume when a newer one was uploaded |
| Version | Whole number | |
| Triage queue | Choice: Queue | Result of `ta_Screen` |
| Triage reason | Text 1000 | Rule that fired |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Verifier version | Text 64 | |
| Correlation id | Text 64 | |

### 9. Evidence item (`ta_evidenceitem`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | Criterion text, truncated |
| Requisition | Lookup Requisition | Parental |
| Evidence version | Lookup Evidence version | |
| Criterion | Lookup Criterion | |
| Verdict | Choice: Verdict | Final, after verification |
| Model verdict | Choice: Verdict | What the prompt said |
| Quote | Multiline text 2000 | Verbatim from redacted text |
| Quote verified | Yes/No | Set by `ta_Screen` |
| Rationale | Text 1000 | |

## Interview

### 10. Interview kit (`ta_interviewkit`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 kit v1 (criteria v2)` |
| Requisition | Lookup Requisition | Parental |
| Criteria version | Lookup Criteria version | |
| Version | Whole number | |
| Version status | Choice: Version status | Draft, Published, Superseded |
| Published by | Lookup User | |
| Published at | Date and time | |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Correlation id | Text 64 | |

### 11. Kit question (`ta_kitquestion`)

Questions and probes in one table. A probe has `Kind = Probe` and a Candidate.

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The question |
| Requisition | Lookup Requisition | Parental |
| Interview kit | Lookup Interview kit | |
| Criterion | Lookup Criterion | |
| Kind | Choice: Question kind | |
| Candidate | Lookup Candidate | Probes only |
| Evidence item | Lookup Evidence item | Probes only, the gap it targets |
| Gap reason | Text 500 | Probes only |
| Ordinal | Whole number | |
| Rubric below bar | Text 1000 | |
| Rubric partly meets | Text 1000 | |
| Rubric meets | Text 1000 | |
| Rubric exceeds | Text 1000 | |

### 12. Scorecard (`ta_scorecard`)

Created by the recruiter in the app, one per interviewer per candidate. No total, by design.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `C-0317 scorecard, <interviewer>` |
| Requisition | Lookup Requisition | Parental |
| Candidate | Lookup Candidate | |
| Interview kit | Lookup Interview kit | |
| Interviewer | Lookup User | |
| Scorecard status | Text 20 | `Pending` or `Submitted` |
| Due at | Date and time | |
| Submitted at | Date and time | |
| Overall notes | Multiline text 4000 | |
| Correlation id | Text 64 | |

### 13. Scorecard item (`ta_scorecarditem`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | Criterion text |
| Requisition | Lookup Requisition | Parental |
| Scorecard | Lookup Scorecard | |
| Criterion | Lookup Criterion | |
| Rating | Choice: Rating | Entered by the interviewer only |
| Evidence heard | Multiline text 2000 | |

Outcomes (Proceed, Hold, Close per candidate) are rows in Activity log with `Kind = Outcome`; there is no separate table.

## Market

### 14. Market data point (`ta_marketdatapoint`)

Synthetic dataset loaded from `evals/synthetic/market/`.

| Column | Type | Notes |
|---|---|---|
| Name | Text 300 | `<role> / <level> / <location> / <metric>` |
| Role | Text 100 | |
| Level | Text 50 | |
| Location | Text 100 | |
| Skill | Text 100 | Optional |
| Metric | Choice: Market metric | |
| Value | Decimal | |
| Currency | Text 3 | |
| Source name | Text 200 | Synthetic label |
| As of | Date only | |

### 15. Market brief (`ta_marketbrief`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 market brief v1` |
| Requisition | Lookup Requisition | Parental |
| Criteria version | Lookup Criteria version | |
| Version | Whole number | |
| Version status | Choice: Version status | Draft, Acknowledged, Superseded |
| Query summary | Text 1000 | Exactly what was sent: role, level, location, skills |
| Acknowledged by | Lookup User | |
| Acknowledged at | Date and time | |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Correlation id | Text 64 | |

### 16. Market finding (`ta_marketfinding`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The finding |
| Requisition | Lookup Requisition | Parental |
| Market brief | Lookup Market brief | |
| Category | Choice: Finding category | |
| Confidence | Choice: Confidence | |
| Source data point | Lookup Market data point | Required |
| Citation | Text 300 | |

---

## Checklist

- [ ] Global choices created
- [ ] Tables 1 to 16, each with a parental Requisition lookup
- [ ] Market data points loaded
- [ ] Auditing turned on for the environment (one switch, optional for the demo)
