# Data model (POC)

One Dataverse solution, `TA OS`, prefix `ta`. Twenty-three tables. No security roles, business units, Dataverse teams or column security (the Hiring team table, ADR 0006, is labels only): every demo user is a system administrator on the environment. Access control is phase 2.

Read in this order: `naming.md`, `tables.md`, `transitions.md`, `erd.md`.

## Principles that survive the simplification

- **One requisition, one case file.** Every table has a `Requisition` lookup with parental behaviour, so deleting a demo requisition removes everything under it.
- **Versions, not edits.** Criteria, JD, evidence, kit and brief are new rows per version. Downstream rows point at the exact upstream version they came from.
- **Status only through the kernel.** `ta_Transition` is the only writer of Requisition status and Application queue. Nothing else is enforced, but the app and flows never set those columns.
- **Evidence, not scores.** Verdict plus verbatim quote plus a verified flag. No number anywhere on a candidate or application.
- **One log.** Every transition, decision, outcome and reminder is a row in `Activity log`. That is the audit trail for the demo.
- **Synthetic only.** Resumes and JDs come from `evals/synthetic/`.

## Build order

1. Publisher and the `TA OS` solution.
2. Global choices (`naming.md`).
3. Tables in the order listed in `tables.md`, parental Requisition lookup on each.
4. No market data to load: Build market brief fetches it from the web each time (ADR 0008).
5. Kernel Custom APIs, then flows, then the app.
