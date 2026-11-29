# ADR 0017: The code app's screens and navigation rebuilt to the simple design

Date: 2026-11-26. Status: accepted (2026-11-26, project owner: supplied the design, confirmed the plan and its
defaults, "Yes, start group 1", "Yes, start group 2", then "go ahead and complete everything"). Amends ADR 0004 (the
app's pages), ADR 0010 (the workspace) and ADR 0011 (where interviews are planned and shown). A UI and navigation
change: no table, flow, connector or kernel rule changes here (ADR 0016 holds the one data change the design needed).

## Context

The owner supplied a simplified design of 23 screens (`design/ta-os-design/`, kept out of the repository: its samples
hold a real email address) and asked for the code app to be rebuilt to it, keeping every data source, flow and rule.
The log of what each group built, changed and could not verify is `docs/design-rebuild.md`.

## Decision

### Navigation

The top bar has **Today, Requisitions, Candidates, Inbox** (with the count of applications to assign) and **Settings**
(Watchlists, Screening questions, Connections). A requisition has three tabs: **Brief, Candidates · n, Activity**.

- **Today** replaces My day, My tasks and Calendar (ADR 0010): the viewer's decisions and scorecards, candidates to
  screen, what waits on others, this week's interviews and the pipeline in four counts. **Interviews** (one week) is
  opened from Today. The Outlook calendar is still read only, now as a count of other events per day.
- **Brief** holds the job description, criteria and market research steps, each a page under it, and the role's
  screening questions.
- **Candidates** is the pipeline in four columns over the existing queues: New (Unscreened), Recruiter screen (Strong
  evidence, Mixed, Unclear, Needs review, Hold), Interview, Outcome (an outcome is recorded). The queues themselves and
  `ta_Transition` are unchanged.
- A candidate opens on their **journey** (six steps), and each step opens a task page: watchlist match review, AI match
  evidence, recruiter screen, interview form, record outcome.

### Design tokens and shared components

Every colour, size and radius is in `apps/ta-os/src/tokens.ts`; the Fluent theme is built from it. The shared
components are in `components/ui/`: top bar, requisition header, button, chip, card, next-step banner, decision form,
pipeline card.

### What is no longer in the app (data and flows stay)

Personal tasks (`ta_task`), the interview rounds editor, the screening matrix, the legacy per-criterion scorecard entry
and ratings grid, the video interview invite, "open requisition matches" on a candidate, and the dashboard's filters and
governance alerts. Their tables, flows and Custom APIs are untouched; the model-driven back office still shows the
rows. Bringing any of them back is a screen, not a data change.

### Words changed on screen only

Close reads "Do not proceed"; Market brief reads "Market research"; an interviewer's Move ahead / Hold / Reject reads
Proceed / Hold / Do not proceed; the watchlist's Colour and DNH read "Level" and "Do not hire". Stored values, card
payloads and the kernel's names are unchanged.

### What the design shows that was not built

Each needs data, a flow or a decision that does not exist: "Not a fit" on the recruiter screen; changing an AI verdict;
"Save as draft" on a new requisition; the interview form's rating per criterion (ADR 0015 stands); sending the
interview form at the interview's time (it goes when the interview is scheduled); the Teams switches and test card;
automatic dismissal of no-reply mail; "Hide test data"; "In your criteria" tags on market figures.

## Rules kept

- **People decide (rule 3).** Every move and decision on these pages is a person's, through the same Custom APIs and
  flows, and the decision form will not submit without a choice and a reason.
- **Evidence, not scores (rule 4).** No page shows a figure about a candidate; interviewers' recommendations are shown
  side by side as given.
- **Candidates by ID.** TA OS stores no names, so a candidate stays an ID after an outcome too.
- **A watchlist hit never rejects.** The review page says so, and says that a confirmed match cannot be moved to
  Interview until someone clears it, which is the kernel's existing rule.
- **Keyboard and screen reader.** Controls are native buttons, inputs and radios with names; chips, bars and initials
  carry text, so no status rests on colour.

## Consequences

- Links and saved places to the old pages still open: Screening and Interviews open the pipeline or the Brief, Ratings
  opens the first candidate waiting for an outcome, Tasks and Calendar open Today.
- The Teams scorecard notice's deep link to a legacy scorecard opens the requisition's Brief; scorecards submitted
  before ADR 0015 are counted on the outcome page, not shown criterion by criterion.

## Amendment, 2026-11-29: the Brief as "Brief setup", and Ask TA OS in the top bar

The owner supplied a new design for the requisition's Brief and asked for it to be replicated ("go ahead"). A layout
change only: no table, flow or rule.

- **Brief setup.** The numbered strip and the three cards side by side are one card of four rows: Job description,
  Criteria, Market research, Open for candidates. Each row has a tick (a person decided the newest version) or its
  number, one line of who drafted and who decided, a status in words, and opens to what its card used to show. The
  row that needs someone is open, marked at its left edge, with its one action as the primary button: a row the
  chain is on (ADR 0019), else the first draft waiting for a person, else the first step the AI can start. "n of 4
  steps done" counts decisions, not drafts.
- **Beside it.** The next stage (Move to Decision, Close requisition) when it applies, and the last AI run in words
  with a link to Activity. The next-step banner above the cards is gone: the open row says it.
- **The chain's progress** shows on the rows ("Running", "Needs a look" and what is happening), not as a strip of its
  own on this page. Requisitions, Today and the chat keep theirs.
- **Market research not yet done** offers Fetch market data, not Build market brief as the picture shows: the brief
  can only be built once research has arrived.
- **Requisition header.** Its facts are labelled values (Req, ATS, Grade, Location, Hiring manager, Recruiter).
- **Ask TA OS** in the top bar opens the assistant's panel (ADR 0018), under the bar at the right. The round button
  at the bottom right is gone.
