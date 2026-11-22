# ADR 0011: Interview levels, assigned interviews and short feedback

Date: 2026-11-22. Status: accepted (2026-11-22, project owner). Amends ADR 0002 (kit publish card), ADR 0009 (scorecard card) and ADR 0010
(interviews on My day and Calendar). Rewords non-negotiable rules 4 and 9.

## Context

Today one interview kit per requisition is published by the hiring manager, and each interviewer fills a scorecard
with a rating and the evidence heard for every criterion (ADR 0009). The project owner asked for four changes on
2026-11-22:

1. The recruiter fills in and publishes the interview kit; interviewers only give feedback and a rating. "They will
   not fill such a big form."
2. A requisition can have several interview levels (L1, L2, HR…), planned in TA OS.
3. Each interview is assigned to an interviewer with a date.
4. (Delivered separately) the resume on the candidate page.

The owner chose, on 2026-11-22:

- **Feedback:** one overall rating plus written feedback per interview, rather than per-criterion ratings or
  feedback only.
- **Scheduling:** TA OS records the date and time only. People still send the invitation from Outlook or Teams;
  nothing is written to calendars.
- **Kit owner:** the recruiter, rather than the hiring manager.

## Decision

### Interview levels (`ta_interviewlevel`, new)

The recruiter plans the levels for a requisition: name (`L1 Technical`, `L2 Hiring manager`, `HR`), order, length in
minutes and focus (a sentence). The levels have a parental Requisition lookup. They are planned on the Interview kit
page and can change until the first interview at that level is scheduled. A new requisition starts with two
suggested levels, L1 and L2, which the recruiter can rename or remove.

### The kit, filled in and published by the recruiter

- The AI still drafts questions and a rubric per criterion right after the lock (the Define the role stage).
- The recruiter edits the questions and assigns each one to a level. Kit question gets an optional Level lookup.
  A question with no level is asked at every level.
- **The recruiter publishes the kit.** The kit publish card goes to the primary recruiter instead of the hiring
  manager, with the same payload (`reqId`, `artifact`, `version`, `action`). The hiring manager is told when it is
  published and can still ask for changes from the kit page. That request is a comment, not a decision.

### Interviews (`ta_interview`, new)

One row per application per level, written by the code app and the Teams feedback card:

| Column | Notes |
|---|---|
| Requisition | Parental |
| Application, Interview level | The candidate and the level |
| Interviewer | System user. One per interview; a panel is several interviews at the same level |
| Scheduled at | Date and time, entered by the recruiter. No invitation is sent |
| Interview status | Choice: Scheduled, Feedback submitted, Cancelled. Changed only through `ta_Transition` (Scope `Interview`) |
| Interview kit | The published kit version the interviewer uses |
| Overall rating | Choice: Below bar, Partly meets, Meets, Exceeds. Entered by the interviewer only |
| Feedback | Multiline text, required with the rating |
| Submitted at, Correlation id | |

- The recruiter assigns interviews from the candidate page, Interviews tab, once the application is in the Interview
  queue and a kit is published. The tab shows one row per level: interviewer, date, status, feedback.
- **The interviewer's card** replaces the scorecard card (ADR 0009). It shows the candidate code, the level, the
  date, the level's questions and this candidate's probes (read only), then **Overall rating** and **Feedback**, and
  a Submit button. `ta_Transition` (`SubmitFeedback`) checks that both are given before the status moves.
- My day and Calendar show the person's interviews from `ta_interview`, alongside the Outlook events ADR 0010 reads.
  Tasks lists feedback to submit.
- The side-by-side view shows each interview's rating and feedback, grouped by level and in order, with nothing
  totalled, averaged or ranked.

### Status

- Interviewing starts when a person moves the first candidate to Interview (`Transitions.StartsInterviews`, already
  built on 2026-11-22).
- `AllScorecardsIn` becomes `AllFeedbackIn`: every interview that isn't cancelled has its feedback submitted. A person
  still moves the requisition to Decision pending.

### What stays and what goes

- `ta_scorecard` and `ta_scorecarditem` stay readable for existing requisitions and stop being created. Their flows
  (`TA - Card scorecard`, scorecard drafts in the app) are replaced by the interview flows. They are removed in
  phase 2 once no requisition uses them.
- Video interviews (ADR 0003) are unchanged.

## Rule changes (CLAUDE.md)

- **Rule 4**: replace the last sentence with: "Interviewer ratings are entered by humans: one overall rating with
  written feedback per interview. They are never totalled, averaged or ranked, across interviews or candidates."
- **Rule 9**: replace "Interviewers give every rating" with "Interviewers give every rating and every piece of
  feedback". The rest is unchanged.
- **Rule 10**: add the interview status column to the columns only `ta_Transition` changes.

## Consequences

- Two new tables (`ta_interviewlevel`, `ta_interview`) and one new lookup (Kit question → Level), with no new
  connectors or licences. Kernel: a new Scope `Interview` with three rules (Schedule, SubmitFeedback, Cancel) and
  `AllFeedbackIn`, unit tested first.
- Two flows change: the kit publish card's recipient, and the scorecard card, replaced by the feedback card. The card
  JSON and schema in `cards/` and `schemas/` get new versions.
- The per-criterion evidence heard is no longer collected. Probes still give the interviewer each candidate's gaps,
  but only the overall feedback records what was heard.
- Release 1.0.4 carries the new tables. Requisitions already interviewing keep their scorecards; new interviews use
  the new rows.
