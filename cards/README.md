# Adaptive Card templates

Five cards, one per decision that shows "agent proposes, human approves". Everything else is an app screen.

| File | Who gets it | Decision |
|---|---|---|
| `criteria-review.json` | Hiring manager | Lock criteria or request changes |
| `market-brief.json` | Recruiter | Acknowledge the brief |
| `candidate-evidence.json` | Recruiter | Move to interview or put on hold |
| `kit-ready.json` | Hiring manager | Publish the kit or request changes |
| `record-outcome.json` | Hiring manager | Proceed, hold or close an application |

One notice, not a decision: `scorecard-assigned.json` goes to an interviewer when a pending scorecard is created for
them, with an **Open my scorecard** link to My scorecards in the TA OS code app. It is posted without waiting
(Post card in a chat or channel), carries no `Action.Submit`, and asks nothing of the card itself: ratings are entered
in the app, where drafts, the full rubric and the evidence rule are (ADR 0002, 2026-11-06).

## How a flow uses a template

1. Paste the JSON into the Teams action **Post adaptive card and wait for a response** (Flow bot, to a user).
2. Replace each `${placeholder}` with dynamic content. Lists (criteria, findings, evidence, questions) are built in the flow with a `Select` and `join()` into one Markdown string and placed in a single `TextBlock`.
3. On response, read `body/data` for the payload and `responder` for who clicked. The responder's object id is looked up in the User table; that user is the actor on the Activity log row.

Schema version 1.4, `Action.Submit` and `Action.OpenUrl` only.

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
| `RecordOutcome` | Activity log Outcome with decision and reason |

If a required comment or reason is missing, the flow reposts the card with `validationMessage` filled and waits again.

## Rendering rules

- Candidate cards show the candidate code only.
- Evidence lines show verdict, the quote in quotation marks and ✓ when verified. Unverified quotes appear as Unclear.
- No card totals, averages, sorts or suggests a reject.
- Every card starts with the requisition code.

Test a template in the Adaptive Cards designer (host: Microsoft Teams) with sample values from `evals/synthetic/`.
