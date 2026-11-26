# Adaptive Card templates

Six cards: five decisions that show "agent proposes, human approves", and the interview feedback each interviewer gives (ADR 0009, ADR 0011). Everything else is an app screen.

| File | Who gets it | Decision |
|---|---|---|
| `criteria-review.json` | Hiring manager | Lock criteria or request changes |
| `market-brief.json` | Recruiter | Acknowledge the brief |
| `candidate-evidence.json` | Recruiter | Move to interview or put on hold |
| `kit-ready.json` | Recruiter (ADR 0011) | Publish the kit or request changes |
| `interview-feedback.json` | Each interviewer, per scheduled interview | A recommendation (Move ahead, Hold, Reject) and the feedback, then submit (ADR 0011, ADR 0015) |
| `scorecard.json` | Each interviewer (older requisitions) | Rate each criterion with the evidence heard, then submit |
| `record-outcome.json` | Hiring manager | Proceed, hold or close an application |

`scorecard.json` is built in the flow: its `${criteriaBlocks}` is a list of containers, one per criterion of the kit,
each with a **Show questions** toggle (`Action.ToggleVisibility` inside the body) and two inputs, `rating_<criterion id>`
and `evidence_<criterion id>`, required for must-haves. Drafts and the full four-level rubric stay in the app (**Open
in TA OS**). `scorecard-not-saved.json` is a notice without a submit: it tells the interviewer why a card submit was
not saved (already submitted or reassigned in TA OS, or a rule not met).

## How a flow uses a template

1. Paste the JSON into the Teams action **Post adaptive card and wait for a response** (Flow bot, to a user).
2. Replace each `${placeholder}` with dynamic content. Lists (criteria, findings, evidence, questions) are built in the flow with a `Select` and `join()` into one Markdown string and placed in a single `TextBlock`.
3. On response, read `body/data` for the payload and `responder` for who clicked. The responder's object id is looked up in the User table; that user is the actor on the Activity log row.

Schema version 1.4, `Action.Submit` and `Action.OpenUrl` only (the scorecard's question toggles sit in the body).

## Payload

Every `Action.Submit` carries `cardId`, `reqId`, `artifact`, `artifactId`, `version`, `action`, `correlationId`, plus `applicationId` on candidate cards (the application: one candidate on one requisition, ADR 0005). Identifiers and version numbers only; no JD or resume text, no names.

## What the flow does with each action

| Action | Flow writes |
|---|---|
| `LockCriteria` | Activity log Decision; `ta_Transition` LockCriteria; criteria version Locked |
| `RequestChanges` | Activity log Decision with the comment; `ta_Transition` RequestChanges (criteria) or nothing else (kit) |
| `Acknowledge` | Activity log Decision; brief Acknowledged |
| `MoveToInterview` / `PutOnHold` | Activity log Decision; `ta_Transition` on the application (Scope Application) |
| `Publish` | Activity log Decision; kit Published |
| `SubmitScorecard` | Scorecard items (rating, evidence), notes, status Submitted; Activity log Decision |
| `RecordOutcome` | Activity log Outcome with decision and reason |

The reason on the candidate and outcome cards is a required input (`isRequired`), so Teams will not send Move to interview, Put on hold or Record outcome without it. The flow checks again; a click that still arrives without one changes nothing and gets `not-recorded.json`. The card is not reposted. `reminder.json` is the daily reminder notice (`TA - Daily reminders`).

## Rendering rules

- Candidate cards show the candidate code only.
- Evidence lines show verdict, the quote in quotation marks and ✓ when verified. Unverified quotes appear as Unclear.
- No card totals, averages, sorts or suggests a reject.
- Every card starts with the requisition code.

Test a template in the Adaptive Cards designer (host: Microsoft Teams) with sample values from `evals/synthetic/`.
