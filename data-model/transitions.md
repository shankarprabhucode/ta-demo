# Transitions

`ta_Transition` is the only writer of Requisition status, Application queue and Video interview status. The allowed transitions are a table in the kernel code, unit-tested. Every call writes an Activity log row with `Kind = Transition`. No role check in the POC: any signed-in user may raise any human action.

## Requisition status

| From | Action | To | Raised by |
|---|---|---|---|
| (no status) | Open | Draft | Whoever creates the requisition: the New requisition form, step 8 |
| Draft | SubmitCriteria | Criteria review | Flow, after criteria are extracted |
| Criteria review | RequestChanges | Draft | Hiring manager, from the card |
| Criteria review | LockCriteria | Criteria locked | Hiring manager, from the card or the app; or the extraction flow, recorded as automatic with no person (ADR 0020) |
| Criteria locked | ReopenCriteria | Criteria review | App button; creates a new Criteria version copied from the locked one |
| Criteria locked | StartScreening | Screening | App button |
| Screening | ReopenCriteria | Criteria review | App button; candidates are re-screened on the next lock |
| Screening | StartInterviews | Interviewing | `ta_Transition`, when a person moves the first candidate to Interview (`Transitions.StartsInterviews`); logged with that person as actor |
| Interviewing | AllScorecardsIn | Decision pending | A person, from the Home button in the code app once every scorecard is submitted (not raised automatically: Decision pending stops AI work and new kits) |
| Decision pending | CloseRequisition | Closed | App button (Home in the code app) |

### Advance (POC buttons)

In the POC the requisition moves forward when a person clicks a button, not from app buttons per transition. The
requisition flows call `ta_Transition` with action `Advance` and a target: Criteria review (Extract criteria),
Screening (Run matching) or Criteria locked (Build interview kit, which runs straight after the lock). The kernel (`Transitions.AdvancePath`) applies the
forward rules above in order, one log row each, and does nothing if the requisition is already at or past the target,
with one exception: Extract criteria on a Criteria locked or Screening requisition is ReopenCriteria (a person asked
for new criteria). Decision pending and Closed refuse all AI work. Criteria locked (the card's Lock), Screening and
Interviewing always need the latest criteria version's Version status to be Locked, even when the status does not move,
so nobody screens or interviews against criteria being revised; the LockCriteria step's actor is the person who locked
it. A requisition with no status is opened first (Open). Only criteria with Included in lock = Yes are matched, used in
the kit, or counted by triage. Extract criteria marks older Proposed and Draft versions Superseded.

## Application queue

`ta_Transition` with Scope `Application` and the application id as Target id.

| From | Action | To | Raised by |
|---|---|---|---|
| Unscreened | Triage | Strong evidence, Mixed, Unclear or Needs review | `ta_Screen` |
| Any screened queue or Hold | MoveToInterview | Interview | Recruiter, card or app; refused while a watchlist hit is undecided or confirmed (ADR 0012) |
| Any screened queue or Interview | PutOnHold | Hold | Recruiter, card or app; reason required |
| Hold | ReturnToReview | Needs review | App |
| Any except Unscreened | Retriage | Unscreened | Flow, when a new criteria version is locked |

Triage counts the must-haves of the locked criteria version the evidence was built from (Included in lock = Yes), not
only the ones the matching prompt returned: a locked must-have with no evidence item is "not assessed" and makes the
application Unclear. A version with no locked must-haves sends the application to Needs review.

After a new evidence version, `ta_Screen` applies `Transitions.TriageActions`: an Unscreened application (or one with
no queue) is triaged; one in Strong evidence, Mixed, Unclear or Needs review is retriaged then triaged; one in Interview
or Hold stays where a person put it, and only the evidence version records the triage result.

## Video interview status (ADR 0003)

`ta_Transition` with Scope `VideoInterview` and the video interview id as Target id. The log row carries the
application, and the video interview as its artifact.

| From | Action | To | Raised by |
|---|---|---|---|
| (no status) | Invite | Invited | Interview API, when a recruiter invites; needs the application in Interview and the requisition Interviewing (`Transitions.CheckInvite`) |
| Invited | Start | In progress | Interview API, when the candidate consents |
| In progress | Submit | Submitted | Interview API, after the last answer; sets Submitted at |
| Submitted | MarkReviewed | Reviewed | A reviewer on the staff side; sets Reviewed by and Reviewed at |
| Invited or In progress | Expire | Expired | Interview API, when the link expires unused or unfinished |
| Invited or In progress | Withdraw | Withdrawn | The candidate declining consent, or the recruiter withdrawing the invite |

A video interview never reaches a verdict: Reviewed means people have watched it. Ratings go on scorecards; Proceed,
Hold and Close stay with the queue and the outcome card.

There is no Reject action and no Rejected queue. An application leaves the process only through an Activity log row with `Kind = Outcome` and action `Close`, written from the outcome card by a person.

## Triage rules (in `ta_Screen`, after quote verification)

Only must-have criteria count. The Needs review conditions are checked first, then the three evidence rules in order; the rule that fired is stored in `Triage reason`.

| Rule | Queue |
|---|---|
| Every must-have is Met | Strong evidence |
| No must-have is Unclear, at least one is Partly met | Mixed |
| At least one must-have is Unclear and the parse succeeded | Unclear |
| Parse failed, no evidence items, or a must-have quote failed verification | Needs review |

Quote verification: the quote must appear verbatim in the redacted text after whitespace normalisation. A failed quote sets `Quote verified = No` and `Verdict = Unclear`, whatever the model said.

## Interview (ADR 0011)

| From | Action | To | Raised by |
|---|---|---|---|
| (no status) | Schedule | Scheduled | The recruiter in the app; needs the application in Interview and the requisition Interviewing (`Transitions.CheckSchedule`) |
| Scheduled | SubmitFeedback | Feedback submitted | The interviewer (app or card); needs an overall rating and feedback (`Transitions.CheckFeedback`) |
| Scheduled | Cancel | Cancelled | The recruiter in the app, with a reason |

A requisition moves from Interviewing to Decision pending with **AllFeedbackIn**, pressed by a person once every
interview that was not cancelled has its feedback (`Transitions.AllFeedbackIn`, checked by `ta_Transition`).
AllScorecardsIn stays for requisitions that still use scorecards.

