# Test cases (POC, in build order)

Tick each one. Where a test fails, note what you saw next to it.

## T1. App and data (after steps 1 and 2)

- [ ] Open TA OS in Teams. The Work group shows Requisitions, Candidates, Interview kits, Scorecards, Market briefs, Activity log.
- [ ] New requisition: name `Senior data engineer`, status Draft, yourself as hiring manager and recruiter. Save. The code reads `REQ-0001`.
- [ ] Open it: Case file tab shows six subgrids (JD versions, Criteria versions, Candidates, Interview kits, Market briefs, Activity log).
- [ ] In JD versions, New: Name `REQ-0001 JD v1 original`, Version 1, Kind `Original`, Version status Draft, paste the JD text. Save. It appears in the subgrid.
- [ ] In TA OS, a requisition's Candidates tab, Add candidate with a synthetic PDF. A candidate code appears (`C-1000` or next), queue Unscreened; the Resume row reaches Parse status Parsed.
- [ ] Add existing candidate on a second requisition: the same code appears there, with its own application and resume; adding them again is refused.
- [ ] In TA OS, Hiring team on REQ-0001: add a second recruiter. The header reads "Recruiters A, B"; signed in as B, the requisition is under Mine and its screening decisions are in "Waiting on you"; the screening card still goes to A. Adding A again is refused.
- [ ] In TA OS, New requisition with the JD uploaded as a synthetic PDF. The Job description tab shows "Reading <file>", then the text; within a few minutes Criteria shows a proposed version. A `.docx` is refused with "save as PDF"; a `.txt` file fills the pasted text.
- [ ] In TA OS, Inbox > Watched folders > Watch a folder: My mailbox lists your real folders; pick `Inbox / LinkedIn test`, add the rule Sender contains `microsoft.com` → Ignore, and leave Every other email → Find the job title in the subject. The table shows `Sender contains "microsoft.com" → ignore; otherwise find the job title in the subject`. Send the demo mailbox a synthetic application email (subject containing REQ-1001's posting title, a synthetic PDF attached, a `linkedin.com/in/synthetic-applicant-1` link in the body) and move it to that folder. Within 5 minutes it shows under Brought in as Imported, and the candidate is on REQ-1001 with the resume parsed. Sending it again adds nothing (same message id); a second email with the same profile link reads Already applied.
- [ ] An email whose subject matches no requisition shows under Needs you as Unmatched; Assign to REQ-1001 imports it. One with no PDF reads No resume; Dismiss moves it to the Dismissed tab. Microsoft notification mail is not recorded at all, and Last read says how many the rules ignored. Pause the folder: Last read stops changing.
- [ ] Edit rules: add Subject contains `Java` → REQ-1000 above the others. An email with "Java" in the subject and a PDF goes to REQ-1000 whatever else the subject says. Close REQ-1000's rule target (or pick a closed requisition): the email lands under Needs you with "The requisition in the folder rule is closed".
- [ ] In TA OS, REQ-1000 > Candidates: the Video column shows Submitted for the demo candidate (step 8 `--video`, C-1013 on TA-Dev) and a dash for the others. Open it: the Video interview section shows three answers, the second with "No face 0:30–0:36" and "Tab switched 1:02", the third with "Second display 0:00", and no Withdraw invite (it is Submitted). The Activity section reads "invited ... to a video interview", "started", "submitted".
- [ ] Delete the test application in the back office: its resume goes with it (parental delete); the candidate stays. Deleting a candidate who still has an application is refused.

## T2. Prompt (step 3, part A)

- [ ] Test `TA Extract criteria v1` with the REQ-0001 JD text. Output is valid JSON with a `criteria` array.
- [ ] 4 to 6 items are `must_have`, 2 are `nice_to_have`.
- [ ] "digital native" is flagged `discriminatory`; "10+ years with Databricks" is flagged `inflated`.
- [ ] Every `source_quote` is a sentence that exists in the JD, copied exactly.
- [ ] Run the test twice: the list is the same or nearly the same. (Big differences mean the prompt needs tightening before the demo.)

## T3. First flow and card (step 3, parts B to E)

- [ ] Add a JD version with Kind `Original`. Within two minutes the flow run shows green in run history.
- [ ] Requisition status is now Criteria review.
- [ ] Criteria versions subgrid shows `REQ-0001 criteria v1`, status Proposed, with one Criterion row per item, types and flags filled.
- [ ] Activity log has a Transition row `SubmitCriteria`, Draft → Criteria review, Source Flow.
- [ ] The hiring manager's Teams chat with Flow bot shows the criteria-review card: requisition code, counts, must-have and nice-to-have lists, flagged section with two entries.
- [ ] Click **Request changes** with an empty comment: the decision is logged with "(no comment)".
- [ ] On a candidate card, click **Move to interview** or **Put on hold** with no reason: Teams shows "Give a reason for the move." under the box and sends nothing. On the outcome card, Record outcome without a reason likewise shows "Give a reason for the outcome."
- [ ] Click a card whose item already moved on (an older criteria card after a new version): it says "Received", then the Flow bot sends "Your decision was not recorded" with the reason.
- [ ] Next morning after 8:00 Eastern, each person with a pending decision has a reminder in the Flow bot chat and the requisition's Activity tab shows a Reminder row.
- [ ] Click **Request changes** with a comment: status goes back to Draft; Activity log has a Decision row `RequestChanges` with the comment.
- [ ] Edit one criterion in the app (fix the "digital native" text, or untick Included in lock), add a fresh JD version row to re-run, then click **Lock criteria** on the new card.
- [ ] Status is Criteria locked, criteria version is Locked, Requisition's Current criteria version points to it, Activity log has `LockCriteria`.
- [ ] Open the card again in Teams: it shows the decision and no longer offers the buttons (cards update in place).

## T4. Rules that must hold at every stage

- [ ] No table, card or page shows a candidate name, email or phone. Only codes.
- [ ] No number, score or rank appears next to a candidate anywhere.
- [ ] No action anywhere is called Reject.
- [ ] Every status change has an Activity log row with who, from, to and when.
- [ ] Deleting a requisition removes everything under it and nothing else.

## T5. Screening (step 4, when built)

- [ ] Upload the eight REQ-0001 PDFs as eight candidates. Each Resume row reaches Parse status Parsed with Redacted text filled and no name, email, phone, link or address left in it.
- [ ] Start screening. Each candidate gets an evidence version with one item per criterion, a verdict, a quote and the verified flag.
- [ ] Queues match the designed outcomes: C-0001 to C-0003 Strong evidence, C-0004 and C-0005 Mixed, C-0006 to C-0008 Unclear.
- [ ] Open any quote and search for it in the redacted text: it is there, character for character.
- [ ] A card per candidate arrives for the recruiter; Move to interview changes the queue and logs it; Put on hold without a reason is refused.

## T6. Interview and outcome (steps 5 and 6, when built)

- [ ] Start interviews: a kit with one question and four rubric lines per criterion, and probes only for candidates with Partly met or Unclear items.
- [ ] Two interviewers each fill a scorecard. Before submitting, each is asked to submit their own first and sees the others' ratings only if they choose "Show ratings anyway"; on Next candidate that choice resets.
- [ ] Scorecard in Teams (ADR 0009): add an interviewer on a candidate. They get a Scorecard card in Teams with one block per criterion, must-haves first. Submitting without a must-have rating is stopped by Teams; a nice-to-have rated without evidence gets a "not saved" message and nothing is written. A complete submit shows the scorecard Submitted in TA OS, with every rating and evidence, and an Activity log Decision row by that interviewer.
- [ ] Submit a scorecard in TA OS, then submit its Teams card: the card's ratings are not saved and the interviewer is told it was already submitted.
- [ ] The side-by-side page lists ratings per criterion with no total or average.
- [ ] Record outcome `Close` without a reason is refused; with a reason it logs an Outcome row and the queue does not change.
