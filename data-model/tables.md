# Tables

Twenty-three tables, grouped by area. Column types are Dataverse designer types. Every table is user-owned (the default) and every `Requisition` lookup is **Parental**; other lookups are Referential, remove link on delete, so a demo requisition always deletes cleanly. The one exception is Application's Candidate lookup, Referential with **restrict delete**: a candidate with applications cannot be deleted. Candidate and Inbox source are the only tables without a Requisition lookup, because they hold no requisition data (ADR 0005, ADR 0007); an Inbox message gets its Requisition when it is matched. No column security. `provision/02_tables.py` creates all of this from the same definitions.

---

## Core

### 1. Requisition (`ta_requisition`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | Role title |
| Requisition code | Autonumber `REQ-{SEQNUM:4}` | |
| ATS requisition ID | Text 50 | Optional: the requisition's number in the TA team's ATS, typed on New requisition or Edit details. A reference only; the app refuses a number already on another active requisition |
| Status | Choice: Requisition status | Written only by `ta_Transition` |
| Hiring manager | Lookup User | The primary hiring manager: cards and reminders go here. Others are on the hiring team (ADR 0006) |
| Recruiter | Lookup User | The primary recruiter |
| Level | Text 50 | Optional. Holds the grade band: a letter from A to F, with a sub-level number where the band has one (B2). The code app labels it Grade and checks the format; the column keeps its name. When given, the market brief looks up data by role title and this value |
| Location | Text 100 | Required on the form; one place, or several separated by commas |
| Posting title | Text 200 | The job title as posted (LinkedIn, the careers site); Inbox intake matches an email subject to it, or to the Name when empty (ADR 0007) |
| Current criteria version | Lookup Criteria version | Set at lock |
| Current JD version | Lookup JD version | Set at JD approval |
| Opened at | Date and time | |
| Closed at | Date and time | |
| Requested action | Choice: Requested action | The call to action: a person picks one and saves; one flow per value |
| Last run | Multiline text 4000 | Result or error of the last requested action, written by the flow |
| Correlation id | Text 64 | |

### 2. Activity log (`ta_activitylog`)

Append-only. One row for every transition, human decision, outcome, reminder, flow error and opening of an original resume (Kind Access, Action `ViewOriginalResume`, written by the app).

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<action> by <user> at <time>` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | Optional: rows about one candidate on this requisition |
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

The person. No personal data: the code is the only label shown anywhere. Not part of any requisition's case file, so
it stays when a requisition is deleted; it cannot be deleted while it has applications.

| Column | Type | Notes |
|---|---|---|
| Name | Text 50 | Same as code |
| Candidate code | Autonumber `C-{SEQNUM:4}` | |
| External ref | Text 100 | The ATS candidate id when an ATS adapter exists (phase 2); `synthetic:<manifest code>` for demo candidates |
| Watchlist status | Choice: Watchlist status | Clear, Possible match, Match: the kernel's check of the person's newest redacted resume against the watchlists (ADR 0012, 0013). Written only by the kernel |
| Watchlist hits | Multiline text 10000 | JSON: entries checked and each hit (entry, list, colour, DNH, matched name, the redacted resume line) |
| Watchlist checked at | Date and time | |
| Watchlist decision | Choice: Watchlist decision | Cleared or Confirmed, by a person through `ta_CheckWatchlist`; one decision for every application; kept while a re-check finds the same entries |
| Watchlist reason | Text 1000 | Required to clear |
| Watchlist decided by | Lookup User | |
| Watchlist decided at | Date and time | |
| Fit requested at | Date and time | Set by `TA - Parse resume` or Check open requisitions; starts `TA - Match open requisitions`, which clears it when done |
| Last run | Multiline text 4000 | Result of the last open-requisition check |
| Correlation id | Text 64 | |

### 7. Application (`ta_application`)

One candidate on one requisition: the queue, evidence, resume, probes, scorecards and outcome all belong here.
Alternate key `ta_requisition_candidate` (Requisition + Candidate): one application per candidate per requisition.

| Column | Type | Notes |
|---|---|---|
| Name | Text 50 | `<candidate code> on <requisition code>`, e.g. `C-0042 on REQ-0001` |
| Application code | Autonumber `APP-{SEQNUM:4}` | |
| Requisition | Lookup Requisition | Parental |
| Candidate | Lookup Candidate | Required; restrict delete |
| Queue | Choice: Queue | Written only by `ta_Transition` |
| Current evidence version | Lookup Evidence version | |
| Current resume | Lookup Resume | Newest resume that parsed and redacted cleanly; set by `TA - Parse resume` |
| Recruiter | Lookup User | The recruiter who owns this candidate: the requisition's primary recruiter or a recruiter on its hiring team. Set on the Candidates grid; empty until assigned. Not a status or queue, so the app writes it |
| Watchlist status, hits, checked at, decision, reason, decided by, decided at | | Not written since ADR 0013 moved the watchlist check to the candidate; to be removed in the next schema clean-up |
| Correlation id | Text 64 | |

### 8. Resume (`ta_resume`)

One application's resume. Adding an existing candidate to another requisition copies their newest original file into
a new resume there, parsed and redacted again.

| Column | Type | Notes |
|---|---|---|
| Name | Text 100 | `C-0317 on REQ-0001 resume` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | |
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

### 9. Evidence version (`ta_evidenceversion`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `C-0317 on REQ-0001 evidence v1 (criteria v2)` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | |
| Criteria version | Lookup Criteria version | |
| Resume | Lookup Resume | The resume matching read; differs from the application's Current resume when a newer one was uploaded |
| Version | Whole number | |
| Triage queue | Choice: Queue | Result of `ta_Screen` |
| Triage reason | Text 1000 | Rule that fired |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Verifier version | Text 64 | |
| Correlation id | Text 64 | |

### 10. Evidence item (`ta_evidenceitem`)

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

### 11. Interview kit (`ta_interviewkit`)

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

### 12. Kit question (`ta_kitquestion`)

Questions and probes in one table. A probe has `Kind = Probe` and an Application.

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The question |
| Requisition | Lookup Requisition | Parental |
| Interview kit | Lookup Interview kit | |
| Criterion | Lookup Criterion | |
| Kind | Choice: Question kind | |
| Application | Lookup Application | Probes only |
| Evidence item | Lookup Evidence item | Probes only, the gap it targets |
| Gap reason | Text 500 | Probes only |
| Ordinal | Whole number | |
| Rubric below bar | Text 1000 | |
| Rubric partly meets | Text 1000 | |
| Rubric meets | Text 1000 | |
| Rubric exceeds | Text 1000 | |

### 13. Scorecard (`ta_scorecard`)

Created by the recruiter in the app, one per interviewer per application. No total, by design.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `C-0317 scorecard, <interviewer>` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | |
| Interview kit | Lookup Interview kit | |
| Interviewer | Lookup User | |
| Scorecard status | Text 20 | `Pending` or `Submitted` |
| Due at | Date and time | |
| Submitted at | Date and time | |
| Overall notes | Multiline text 4000 | |
| Correlation id | Text 64 | |

### 14. Scorecard item (`ta_scorecarditem`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | Criterion text |
| Requisition | Lookup Requisition | Parental |
| Scorecard | Lookup Scorecard | |
| Criterion | Lookup Criterion | |
| Rating | Choice: Rating | Entered by the interviewer only |
| Evidence heard | Multiline text 2000 | |

Scorecards and their items stay readable on requisitions that used them and are no longer created: interviews
replace them (ADR 0011).

### 14a. Interview level (`ta_interviewlevel`)

A level of interview the recruiter plans for a requisition (ADR 0011): `L1 Technical`, `L2 Hiring manager`, `HR`.

| Column | Type | Notes |
|---|---|---|
| Name | Text 100 | The level as people say it |
| Requisition | Lookup Requisition | Parental |
| Ordinal | Whole number | The order the levels are held in |
| Length minutes | Whole number | |
| Focus | Text 500 | What this level is for, in a sentence |
| Round type | Choice: Round type | Interview, or Recruiter screen: the round whose interview carries the screening form (ADR 0014) |
| Correlation id | Text 64 | |

Kit question gains **Interview level** (lookup, optional): the level the question is asked at; empty means every level.
For a recruiter screen (ADR 0014), Kit question rows with Kind **Screening** sit on the round's level with no interview
kit, and use three more columns: **Answer type** (Choice: Answer type), **Answer choices** (Multiline text 1000, one
per ";" or line) and **Required** (Yes/No).

### 14b. Interview (`ta_interview`)

One interview of one application at one level, with one interviewer and a date (ADR 0011). Written by the code app
and the feedback card; TA OS sends no invitation. Interview status only through `ta_Transition` (Scope `Interview`:
Schedule, SubmitFeedback, Cancel).

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `C-0317 L1 Technical, <interviewer>` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | Required |
| Interview level | Lookup Interview level | Required |
| Interviewer | Lookup User | One per interview; a panel is several interviews at one level |
| Scheduled at | Date and time | Entered by the recruiter |
| Interview status | Choice: Interview status | Scheduled, Feedback submitted, Cancelled |
| Interview kit | Lookup Interview kit | The published kit version used; empty when there is none (ADR 0015) |
| Overall rating | Choice: Rating | Interviews submitted before ADR 0015 only |
| Recommendation | Choice: Recommendation | Move ahead, Hold, Reject: the interviewer's only; never a decision, never counted (ADR 0015) |
| Feedback | Multiline text 4000 | Required with the recommendation (`Transitions.CheckFeedback`) |
| Submitted at | Date and time | Set by `ta_Transition` |
| Correlation id | Text 64 | |

Outcomes (Proceed, Hold, Close per application) are rows in Activity log with `Kind = Outcome`; there is no separate table.

## Market

### 15a. Market fetch (`ta_marketfetch`)

One web research run for a requisition's market brief (ADR 0008). Written by `TA - Build market brief`; Kept,
Dropped and Dropped reasons by `ta_VerifyMarket`.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 market fetch 2026-11-09 16:10` |
| Requisition | Lookup Requisition | Parental |
| Criteria version | Lookup Criteria version | Whose must-have names were searched |
| Query | Text 1000 | Exactly what was sent: role, location, must-have skill names (the grade is left out) |
| Fetched at | Date and time | |
| Source | Text 100 | `TA OS assistant (web search)` |
| Research request | Multiline text 10000 | Refetch in TA OS: the message the Copilot Studio workflow sends the assistant. Empty for research asked in Teams |
| Research text | Multiline text 100000 | The agent's reply, which every kept figure was checked against |
| Extracted | Multiline text 100000 | `TA Market fetch v1` output, `schemas/market-fetch.v1.json` |
| Kept, Dropped | Whole number | Figures that passed and failed verification |
| Dropped reasons | Multiline text 4000 | One line per dropped figure: `<metric> <value>: <reason>` |
| Verifier version | Text 64 | Kernel version |
| Prompt version, Model | Text 64 | |
| Correlation id | Text 64 | |

### 15. Market data point (`ta_marketdatapoint`)

A web figure kept by `ta_VerifyMarket` (ADR 0008). Rows from the old synthetic dataset have no Requisition or Market
fetch.

| Column | Type | Notes |
|---|---|---|
| Name | Text 300 | `<fetch name> <n> <metric>[ / <skill>]` |
| Requisition | Lookup Requisition | Parental |
| Market fetch | Lookup Market fetch | |
| Role | Text 100 | The requisition's |
| Level | Text 50 | The requisition's |
| Location | Text 100 | Where the figure is for, as the source says |
| Skill | Text 100 | For a skill figure |
| Metric | Choice: Market metric | Candidate pool, Median pay, Pay p25, Pay p75, Time to fill, Scarcity, Average pay, Pay range low, Pay range high, Open roles |
| Value | Decimal | As the source states it, never converted |
| Currency | Text 3 | For pay |
| Unit | Text 50 | per year, per month, per hour, days, roles, people, percent |
| Source name | Text 200 | |
| Source URL | Text 1000 | |
| Quote | Multiline text 2000 | The source's sentence, as the agent's reply gave it |
| As of | Date only | The source's own date |
| Correlation id | Text 64 | |

### 16. Market brief (`ta_marketbrief`)

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `REQ-0042 market brief v1` |
| Requisition | Lookup Requisition | Parental |
| Criteria version | Lookup Criteria version | |
| Market fetch | Lookup Market fetch | The web data it was built from (ADR 0008) |
| Version | Whole number | |
| Version status | Choice: Version status | Draft, Acknowledged, Superseded |
| Query summary | Text 1000 | Exactly what was sent: role, location, skills |
| Acknowledged by | Lookup User | |
| Acknowledged at | Date and time | |
| Prompt version | Text 64 | |
| Model | Text 64 | |
| Correlation id | Text 64 | |

### 17. Market finding (`ta_marketfinding`)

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

## Team

### 18. Hiring team member (`ta_hiringteammember`)

People on a requisition besides its primary hiring manager and recruiter (ADR 0006). Written by the code app. Roles are labels, not permissions.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<user> as <role> on REQ-0042` |
| Requisition | Lookup Requisition | Parental |
| User | Lookup User | Required |
| Team role | Choice: Team role | Hiring manager, Recruiter or Coordinator |
| Correlation id | Text 64 | |

Alternate key `ta_requisitionuserrole`: Requisition + User + Team role.

---

## Inbox (ADR 0007)

### 19. Inbox source (`ta_inboxsource`)

A mailbox folder `TA - Inbox intake` reads every 5 minutes. Configuration, written by the code app (Inbox > Watched folders). No Requisition lookup.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<folder> in <mailbox>` |
| Recruiter | Lookup User | Required: who added it |
| Mailbox | Text 320 | Required: the recruiter's own address or a shared mailbox |
| Folder id | Text 400 | Required: the Microsoft Graph mail folder id |
| Folder | Text 400 | The path as picked, e.g. `Inbox / LinkedIn applicants` |
| Rules | Multiline text 10000 | JSON, `schemas/inbox-rules.v1.json`: what happens to each email. Rules (subject, sender or body contains a text) checked top to bottom, the first match wins, then "otherwise". Each sends the email to a requisition, finds the requisition by the job title in the subject, leaves it under Needs you, or ignores it. Empty: every email by job title |
| Active | Yes/No | Paused folders are not read |
| Checked up to | Date and time | Mail received after this is read next; set to 7 days back when the source is added |
| Last run | Multiline text 4000 | `Read N emails at ...` or the failure |
| Correlation id | Text 64 | |

### 20. Inbox message (`ta_inboxmessage`)

One email intake read. Holds the sender and subject, so synthetic mail only in phase 1 (rule 1).

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The subject |
| Inbox source | Lookup Inbox source | Referential |
| Requisition | Lookup Requisition | Parental; empty until matched or assigned |
| Candidate | Lookup Candidate | Set by `TA - Inbox import` |
| Application | Lookup Application | Set by `TA - Inbox import` |
| Message id | Text 400 | The Internet message id |
| Received at | Date and time | |
| Sender | Text 320 | |
| Applicant key | Text 200 | `linkedin:<profile>` when the body links a LinkedIn profile, else `email:<sender>` unless the sender is a no-reply address: how a returning applicant is recognised, kept here and never on Candidate |
| Attachment | File | The first PDF or image attached |
| Inbox status | Choice: Inbox status | Received, Matched, Unmatched, No resume, Imported, Already applied, Dismissed, Failed |
| Detail | Text 1000 | What happened, or the failure |
| Correlation id | Text 64 | |

Alternate key `ta_messageid`: Message id.

## Video interviews (ADR 0003)

Both tables are written only by the interview API (slice B), and the status only by `ta_Transition` (scope
`VideoInterview`). They are created ahead of the API, in slice A.

### 21. Video interview (`ta_videointerview`)

One one-way video interview of one application.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<candidate code> on <requisition code> video` |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | Required: the shortlisted application (Interview queue) |
| Interview kit | Lookup Interview kit | The exact published version the questions come from |
| Video interview status | Choice: Video interview status | Invited, In progress, Submitted, Reviewed, Expired, Withdrawn; only `ta_Transition` writes it |
| Token hash | Text 64 | SHA-256 of the candidate's one-time link token; the token itself is never stored |
| Expires at | Date and time | The link stops working after this |
| Notice version | Text 32 | The notice the candidate consented to |
| Consented at | Date and time | |
| Submitted at | Date and time | Set by `ta_Transition` on Submit |
| Reviewed by | Lookup User | Set by `ta_Transition` on MarkReviewed (the actor) |
| Reviewed at | Date and time | Set by `ta_Transition` on MarkReviewed |
| Review comment | Multiline text 2000 | Optional |
| Correlation id | Text 64 | |

### 22. Video answer (`ta_videoanswer`)

One question of a video interview and the candidate's answer. The recording stays in Blob Storage under
`<requisition>/<video interview>/<answer>`; only its path is here.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<video interview> answer <ordinal>` |
| Requisition | Lookup Requisition | Parental |
| Video interview | Lookup Video interview | Referential |
| Kit question | Lookup Kit question | The question asked |
| Ordinal | Whole number | 1, 2, 3, ... |
| Prompt path | Text 400 | The audio prompt in Blob Storage |
| Recording path | Text 400 | The answer in Blob Storage |
| Prompt served at | Date and time | When the prompt was played: the time limit counts from here |
| Answer started at | Date and time | |
| Answer ended at | Date and time | |
| Proctoring events | Multiline text 1048576 | JSON, `schemas/proctoring-events.v1.json`: event types and times from the browser |
| Flags | Multiline text 100000 | JSON, `schemas/proctoring-flags.v1.json`: what the kernel's `Proctoring` made of the events. No score and no count |
| Correlation id | Text 64 | |

Alternate key: Video interview, Ordinal.

---

## Workspace (ADR 0010)

### 24. Task (`ta_task`)

A person's own task. The tasks TA OS works out (decisions, scorecards, Inbox items) are not stored. Written by the
code app; never a decision, never changes status or queue.

| Column | Type | Notes |
|---|---|---|
| Name | Text 300 | The task |
| Requisition | Lookup Requisition, parental, optional | When the task belongs to a case file; deleted with it |
| Application | Lookup Application, optional | A candidate on that requisition |
| Owner user | Lookup User | Whose task it is (system user, never an email) |
| Due at | Date and time | Optional |
| Priority | Choice Task priority | High, Normal, Low |
| Task status | Choice Task status | Open, Done |
| Notes | Multiline text 4000 | |
| Completed at | Date and time | Set when Done |
| Correlation id | Text 64 | |

## Open requisition matches (ADR 0013)

### 26. Requisition match (`ta_requisitionmatch`)

A candidate's fit against an open requisition they have not applied to: the matching prompt on their newest resume and
that requisition's locked must-haves, verified and sorted by `ta_VerifyFit`. A suggestion: nothing moves.

| Column | Type | Notes |
|---|---|---|
| Name | Text 200 | `<candidate code> for <requisition code>` |
| Requisition | Lookup Requisition | Parental: the requisition suggested |
| Candidate | Lookup Candidate | |
| Source application | Lookup Application | The application whose resume was read |
| Resume | Lookup Resume | The exact resume read |
| Criteria version | Lookup Criteria version | The locked version matched against |
| Triage queue | Choice: Queue | Strong evidence, Mixed, Unclear or Needs review, by the screening rules; written by the kernel |
| Triage reason | Text 1000 | |
| Evidence | Multiline text 20000 | The prompt's items, replaced by the kernel with the verified evidence |
| Match status | Choice: Match status | Suggested; Added or Dismissed by the recruiter in the app |
| Prompt version, Model | Text 64 | `TA Match evidence v2` |
| Verifier version | Text 64 | |
| Correlation id | Text 64 | |

## Watchlists (ADR 0012)

### 25. Watchlist entry (`ta_watchlistentry`)

An employer or university the TA team does not accept. Reference data: no requisition data, so no parental lookup.
Written only by the code app's Watchlist page, which replaces one list at a time; the kernel reads it.

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | Name of the establishment, university or company |
| List | Choice: Watchlist | India employer, India university, USA company |
| Also known as | Multiline text 2000 | Alternate names, split on ";", "\|", "/" or line breaks |
| Entry type | Text 100 | Company or Institution, as the sheet says |
| Address | Multiline text 2000 | |
| City | Text 100 | USA list |
| State | Text 100 | USA list |
| Colour code | Text 50 | As written (red, amber…) |
| DNH status | Text 50 | As written |
| Listed at | Text 50 | The sheet's timestamp, as written |
| Serial | Text 20 | Sr. No |
| Correlation id | Text 64 | |

## Recruiter screening (ADR 0014)

### 27. Screening question (`ta_screeningquestion`)

The TA team's standard recruiter screening questions, copied onto a requisition's Recruiter screen round. Reference
data: no requisition data, so no parental lookup. Written only by the code app's Screening questions page.

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The question as the recruiter asks it |
| Answer type | Choice: Answer type | Text, Number, Yes or no, Date, Choice |
| Answer choices | Multiline text 1000 | For Choice: one per ";" or line |
| Required | Yes/No | The recruiter is told when it has no answer; it does not block the move (ADR 0016) |
| Ordinal | Whole number | |
| Correlation id | Text 64 | |

### 28. Screening answer (`ta_screeninganswer`)

One answer the recruiter recorded on a recruiter screen. A fact from the call, never a score: no screen sorts or ranks
by it and no prompt reads it. Written by the code app from the Recruiter screen page, on the application and before any
interview (ADR 0016); the move that follows is `ta_Transition`. Alternate key: Application + Kit question. Answers of
screens recorded as interviews under ADR 0014 also carry their Interview.

| Column | Type | Notes |
|---|---|---|
| Name | Text 400 | The question as it was asked |
| Requisition | Lookup Requisition | Parental |
| Application | Lookup Application | Required |
| Interview | Lookup Interview | Optional: only on a screen recorded as an interview (ADR 0014) |
| Kit question | Lookup Kit question | Required: the round's screening question |
| Answer type | Choice: Answer type | As the question had it |
| Answer | Multiline text 2000 | |
| Answered by | Lookup User | |
| Answered at | Date and time | |
| Correlation id | Text 64 | |

---

## Checklist

- [ ] Global choices created
- [ ] All 24 tables, each but Candidate and Inbox source with a parental Requisition lookup (optional on Task)
- [ ] Auditing turned on for the environment (one switch, optional for the demo)
