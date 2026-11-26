# ADR 0013: Candidate profile and screening at intake

Date: 2026-11-25. Status: accepted (2026-11-25, project owner: "Yes, go ahead"). Amends ADR 0005 (the candidate holds
the watchlist result), ADR 0012 (the watchlist result and decision move from the application to the candidate). Adds
one table, `ta_requisitionmatch`, one flow, `TA - Match open requisitions`, and a sixth Custom API, `ta_VerifyFit`.

## Context

The project owner described two levels of screening (2026-11-25):

1. When a candidate enters TA OS: check against the watchlists, and see which **open requisitions** they fit.
2. Candidate and requisition matching (Run matching, unchanged).

And a candidate page: opening a candidate from the Candidates tab should show basic details, the resume, the
watchlist result and the requisitions they applied to. Today the Candidates tab only lists applications.

The owner accepted, on 2026-11-25: a candidate enters through a requisition (upload or email) and is then matched
against the other open requisitions; open-requisition matches are suggestions a recruiter acts on; the watchlist is
decided once per person. A talent pool (a candidate with no requisition) is left for later: it needs a resume that
belongs to no requisition, which the parental-lookup rule (rule 6) does not allow today.

## Decision

### Candidate profile (code app)

Opening a candidate on the Candidates tab shows one page for the person: code, first seen, applications; the newest
redacted resume (the original one click away, logged as today); the watchlist check; every application with its
requisition, stage and queue; and the open requisitions the candidate may fit.

### Watchlist on the candidate

The watchlist columns of ADR 0012 move to `ta_candidate` (status, hits, checked at, decision, reason, decided by, decided
at). The kernel checks the newest redacted resume across the candidate's applications; one decision covers every
application, and ta_Transition reads it before MoveToInterview. `ta_CheckWatchlist` gains a CandidateId parameter; an
ApplicationId is resolved to its candidate. The application's watchlist columns are no longer written; they are left in
place and removed with the next schema clean-up (deleting columns needs the owner's say-so).

The candidate still holds no requisition data and no contact data: the hits carry watchlist entry names and the
redacted resume line.

### Fit against open requisitions

- `TA - Match open requisitions` runs when a candidate's **Fit requested at** is set: by `TA - Parse resume` after a
  resume parses (so every new candidate is matched on entry), or by **Check open requisitions** on the profile.
- It takes the candidate's newest parsed resume and every open requisition (Criteria locked, Screening or
  Interviewing, with locked criteria) the candidate has not applied to, newest first, at most 20.
- For each, it runs the existing **TA Match evidence v2** prompt (no tools) on the redacted resume and that
  requisition's locked must-haves, validates the output with Parse JSON against `schemas/match-evidence.v2.json`, and
  writes a **Requisition match** row.
- `ta_VerifyFit` (kernel) verifies every quote against the redacted resume and sorts the match with the screening rules
  (`Screen.Run`): Strong evidence, Mixed, Unclear or Needs review, with the reason. No score, no ranking.
- The profile lists the matches newest first with their evidence; a recruiter chooses **Add to requisition** (an
  application, through the existing add-candidate path) or **Dismiss**. Nothing is applied automatically.

### Data

- `ta_requisitionmatch` (new): Requisition (parental: the requisition suggested), Candidate, Source application,
  Resume, Criteria version, Triage queue, Triage reason, Evidence (JSON, written by the kernel), Match status
  (Suggested, Added, Dismissed: set by the recruiter in the app), Prompt version, Model, Verifier version,
  Correlation id. Written by the flow and the kernel; the app writes only Match status.
- `ta_candidate` gains the watchlist columns, Fit requested at and Last run.

## Consequences

- A prompt run per open requisition per new candidate: Copilot Credits grow with open requisitions × candidates. The
  cap of 20 requisitions per run bounds it.
- Matches are a snapshot: a requisition locked later is checked when someone presses Check open requisitions.
- Six Custom APIs. The prompt is unchanged, so its eval stands; the end-to-end run is recorded in `evals/results/`.
