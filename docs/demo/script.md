# Demo script

One requisition through all four agents, about 25 minutes. Screens are the TA OS app (opened from a Teams link) and
Teams itself: the Flow bot's cards and the TA OS assistant. Everything shown is synthetic (`docs/demo/sample-data.md`).
The presenter switches demo accounts where noted.

Two requisitions are used:

- **Live:** the AWS Connect Engineer role, created on stage from `docs/demo/demo-pack/1 - AWS Connect Engineer/`.
  It shows the JD, criteria, market and screening steps happening.
- **Prepared:** REQ-1000, Senior data engineer, seeded by `make build-env ... DEMO=1` with candidates already in
  Interview, a published kit and scorecards. It shows the interview and outcome steps without waiting for AI runs.

## Before the demo

- The card flows are on (step 11) and each demo account has the Flow bot chat in Teams.
- The TA OS assistant is published with web search on, with its market tools (`docs/build/05-teams-agent-cards.md`).
- REQ-1000 has a fresh market brief: ask the assistant `Fetch market data for REQ-1000` the day before, so the brief is
  there if web search is slow on the day.
- Two panel accounts are on REQ-1000's panel for one Interview candidate with no submitted scorecards, so the
  scorecard cards are waiting in Teams.

## Steps

| Step | Who | What the audience sees | Proves |
|---|---|---|---|
| 1 | Recruiter | In TA OS, **New requisition**: role title `AWS Connect Engineer`, level Senior, location Toronto, the JD pasted from the demo pack. (Or the same form in Teams: "I want to open a new requisition".) | Case file root; one primary hiring manager and recruiter |
| 2 | Hiring manager | Extract criteria starts by itself. The **criteria card** arrives in Teams: four must-haves, two nice-to-haves, and two flagged lines left out of the lock by default: "a young, energetic team player" (age-coded) and "15+ years of Amazon Connect experience" (inflated). Locks the criteria on the card. | Agent proposes and flags; a person decides; status changes only through the kernel |
| 3 | Hiring manager | In TA OS, Job description tab: **Optimize JD**; the optimized version appears for approval; approves it. | JD agent; versions, never edited after lock |
| 4 | Recruiter | In Teams, asks the assistant `Fetch market data for <the new code>`. It answers with figures, each with its source sentence, link and date, and saves them. Within a few minutes the **market brief card** arrives; the Market tab shows when the data was fetched, how many figures were kept and dropped and why, and each figure's source link. Acknowledges the brief. | Market agent; every figure checked against its source; only role, level, location and skill names leave the tenant |
| 5 | Recruiter | Adds the four demo-pack resumes (C-0013, C-0015, C-0016, C-0017) on the Candidates tab, or shows them arriving from an Outlook folder in the **Inbox**. Parsing and redaction start by themselves. | Intake; personal data removed before any AI reads a resume |
| 6 | Recruiter | **Run matching**. Screening shows Met / Partly / Unclear per must-have with a verbatim quote and a verified mark, sorted into Strong evidence, Mixed and Unclear. Opens **Why** on one candidate. | Evidence, not scores; quotes checked in code; no rejections |
| 7 | Recruiter | Opens a candidate's resume: the redacted text next to the original. | Redaction |
| 8 | Recruiter | Moves C-0013 to Interview from its **candidate card** in Teams (with a reason), and C-0015 from the Screening tab. | A person decides each move, with a reason, logged |
| 9 | Hiring manager | Switch to **REQ-1000**. **Build interview kit**; the **kit card** arrives; publishes it. Shows the questions, the rubric and a candidate's gap probes. | Interview kit agent |
| 10 | Panel A, Panel B | Each opens the **scorecard card** in Teams: one block per criterion, the questions behind Show questions, a rating and the evidence heard. Each submits on the card. In TA OS an interviewer is asked to submit their own scorecard before seeing the others' ratings. | Interviewers give every rating; ratings stay independent |
| 11 | Hiring manager | After the second scorecard, the **record-outcome card** arrives. In TA OS, the candidate's Ratings tab shows the ratings side by side, never totalled or ranked. Records Proceed. | Humans decide |
| 12 | Anyone | The requisition's **Activity** tab: every transition and decision with who, when, from the app or a card. | Audit trail |

## Notes for the presenter

- Ratings are independent by asking, not by locking: an interviewer who has not submitted can still choose to look
  ("Show ratings anyway"), for the hiring manager who decides without rating. Say so if asked.
- A card clicked after its item moved on says "Received" and then sends a message that nothing was recorded. That is
  the stale check working; show it if someone asks what stops a double decision.
- Market figures are advisory and can change between fetches; each brief keeps the fetch it was built from.

## Reset between runs

Delete the live requisition in TA OS (Draft only) or in the back office. Its applications, versions, scorecards and
log rows go with it. Candidate rows (codes only, no requisition data) and inbox messages stay, by design.
