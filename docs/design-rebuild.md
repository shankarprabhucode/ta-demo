# UI rebuild to the simplified design (2026-11-26)

Design reference: `design/ta-os-design/` (not committed: its samples hold a real email address). Build order and what
each group did, departed from, or could not verify. The data sources, flows and kernel are unchanged unless a group says so.

## Group 1: theme, shared components, navigation

- Built: `tokens.ts` (all values), Fluent theme and semantic colours from it, Inter bundled; `components/ui/` TopBar,
  RequisitionHeader, Button, Chip, Card, NextStepBanner, DecisionForm, PipelineCard; top bar Today, Requisitions,
  Candidates, Inbox (count of applications to assign), Settings (Watchlists, Screening questions, Connections).
- Departed: "More" menu on the requisition header for Edit details, Hiring team, Refresh, Delete; Fluent tabs.
- Not verified: inside the Power Apps player.

## Group 2: Requisitions (F, G, B, P, Q, R)

- Built: F list with brief status, candidate counts, next step and owner, Open / Waiting on me / Closed, search, Mine;
  G New requisition as a page; B Brief (four-step strip, next-step banner, three cards, role screening questions);
  P, Q, R as pages under the Brief with "← Brief" and the decision in a banner at the top.
- Departed:
  - Brief status adds "Research to acknowledge" to the spec's list.
  - G has no "Save as draft" (saving a JD always starts extraction) and Level is free text with a hint, as the data is.
  - Steps are numbered as designed (1 JD, 2 Criteria, 3 Market) although the lock comes before the JD rewrite; the
    banner always names the step that can be acted on.
  - P: "Ask for changes" sends the rewrite back with the note and starts a new Optimize JD run; the note is logged for
    people, the prompt does not read it. A version picker and "New JD version" stay (not in the design).
  - Q: "Request changes" instead of "Ask AI to re-extract" (the existing decision); must-have / nice-to-have radios save at once.
  - R: figures and sources only; the AI's finding sentences are no longer shown. Figures over 90 days old are marked
    "old". "In your criteria" tags are not shown. Scarcity is labelled "In postings".
  - Role screening questions are the requisition's Recruiter screen round's questions; the round is added with the first one.
- Not verified: in the player on TA-Dev; the JD file (PDF) view inside the new P layout; phone width.

## Group 3: Candidates (C, W, H, D, O, E)

- Built: C the pipeline in four columns (New, Recruiter screen, Interview, Outcome) with the AI match banner, each card
  with its watchlist chip, a bar per must-have (said in words) and one action; W the empty pipeline; H all candidates
  with stage pills and a watchlist filter; D the candidate journey in six steps with "At a glance"; O Add candidate as
  a page (new resume, or an existing candidate ID); E the Inbox with "Applications to assign" and "No resume attached"
  apart, and "Dismiss all".
- Departed:
  - Columns are groups of the existing queues; Hold stays in Recruiter screen with an "On hold" chip.
  - The AI match is still started by a button (the banner on the pipeline), not automatically on arrival.
  - D: "Hold" opens the recruiter screen, where a hold needs its reason. Upload new resume, Remove and Video interview
    are under "More". Previous / Next candidate is gone.
  - O: no "Where it came from" or note (no column for either).
  - E: tabs are Fluent tabs; "Add resume" opens Add candidate; no automatic dismissal of no-reply senders (no flow).
- Not verified: in the player on TA-Dev.

## Group 4: Watchlist, AI match, recruiter screen, outcome (M, S, L, N)

- Built: M the match review (resume line beside the entry, Clear it / Confirm it with a required reason, "Record and go
  to next"); S why the AI matched each criterion (evidence rule, quote, whether the quote was found, verdict); L the
  recruiter screen (AI findings left; standard and role questions and the decision right); N record outcome (each
  interviewer's recommendation and feedback, Proceed / Hold / Do not proceed with a required reason, "the journey so far").
- Departed:
  - M says that a confirmed match cannot be moved to Interview until someone clears it: that is the kernel's rule, and
    the design's "carries on with the flag" would have been untrue. A reason is required for Confirm too.
  - S: no "Change the verdict with a reason" (nowhere to store a person's verdict).
  - L: no "Not a fit" and no separate notes box; the reason is the note. Answers are saved on the application (ADR
    0016). Required questions warn but do not block, as the owner chose in ADR 0014. "Not asked" is a blank answer.
  - N: the outcome can be recorded once one scorecard is in (the existing rule); the page says how many are still out.
    It says the candidate stays an ID, since TA OS stores no names. Scorecards from before ADR 0015 are counted, not
    shown criterion by criterion.
- Not verified: saving answers without an Interview on TA-Dev (see ADR 0016: expected to work before step 2 is run
  there, not tried); the outcome flow from the new page on TA-Dev.

## Group 5: Scheduling, Interviews week, interview form (D, T, I)

- Built: scheduling inline in step 5 of the journey (date, time, interviewer; reschedule; cancel with a reason; "Add
  another interviewer"); T one week of interviews with To schedule, Scorecards outstanding and Ready for an outcome;
  I the interview form as a page for the interviewer.
- Departed:
  - One "Interview" round per requisition, added when the first interview is scheduled (ADR 0016); a requisition that
    already has L1 / L2 uses its first.
  - The interview form goes to the interviewer in Teams when the interview is scheduled, not at its time, and the
    pages say so.
  - I keeps ADR 0015's form: a recommendation (shown as Proceed / Hold / Do not proceed) and written feedback, with the
    resume's verdict per criterion to read. No rating scale per criterion. The Teams card still says Move ahead / Hold /
    Reject.
  - T counts the person's other Outlook events per day instead of drawing them; with no calendar it says so and links
    to Settings, Connections.
- Not verified: the Teams card after scheduling from the new step; the week strip against a real Outlook calendar.

## Group 6: Today and requisition activity (A, U)

- Built: A Today (four counts, Needs your decision, Candidates to screen, Waiting on others, Interviews this week,
  Pipeline, Set aside for you), replacing My day, My tasks and Calendar; U the activity by day with All / Decisions /
  Moves / Automated, "Group repeats", initials for people and "Auto" for automation.
- Departed: personal tasks are no longer in the app (their table stays); someone with no role on any requisition sees
  every open one, and the page says so; U has no "Hide test data" (nothing marks a row as test data).
- Not verified: Today against TA-Dev's data volume (it reads every requisition once).

## Group 7: Settings (J, K, V)

- Built: J watchlists (three lists, entries with Level and Do not hire, the banner of matches waiting for review); K
  standard screening questions in asking order; V connections (Outlook calendar tested by reading it, how Teams cards
  are sent, the watched mail folders).
- Departed:
  - K: Move up / Move down buttons instead of drag (keyboard reachable); a question is edited in a dialog, which is
    where Choice answers get their choices.
  - V: no Teams switches and no test card (no flow behind them); "Reconnect" is a link to Power Apps, where the
    connection is managed; no automatic dismissal of no-reply mail.
- Not verified: the calendar test's error text against a real failing mailbox.

## After all groups

- `make check` passes: 329 kernel tests, 277 code app tests, lint, type check, schemas, ruff.
- The code app is pushed to TA-Dev. Nothing is committed and no release was built.
- To do on TA-Dev: run provisioning step 2 once, which makes Screening answer's Interview optional and swaps its key
  (ADR 0016): `provision/build_env.py --env-url ... --account ... --only 2`.
- Removed from the app with their tests: the dashboard, My tasks, Calendar, My scorecards, the screening matrix and
  queues, the interview plan, the ratings grid and the old candidate profile panels.
