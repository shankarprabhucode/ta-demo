# ADR 0022: Candidates are matched as they arrive

Date: 2026-12-06. Status: accepted (owner's decision). Extends ADR 0019.

## Context

ADR 0019 made the brief's first steps run by themselves. Screening did not follow: a resume was parsed and redacted on
arrival, and then waited until someone pressed Run AI match on the requisition. Each press also matched every candidate
again, including the ones already matched to the same criteria. The owner asked that a candidate mapped to a
requisition be screened by the AI at once.

## Decision

While the setting `ta_AutoMatch` is Yes (the default):

1. **A resume that finishes parsing is matched.** `TA - Auto match` starts when a resume becomes Parsed on an application
   whose requisition has locked criteria, and matches that one application: the same prompt, the same quote
   verification and triage in `ta_Screen`, the same evidence version rows as Run matching.
2. **Criteria that get locked are matched against.** `TA - Auto match on lock` starts when a criteria version becomes
   Locked, and hands every application with a parsed resume to `TA - Auto match` (it sets the application's Current
   resume to its newest parsed resume, which is that flow's start). This covers candidates added before the lock and
   criteria reopened and locked again.
3. **Only what is missing.** Both match an application only when it has no evidence on the current criteria version for
   its newest parsed resume. Ten emails arriving together are ten prompt runs.
4. **Run AI match stays** on the pipeline as a person's re-run of everyone, and is what a person presses when the
   setting is No or an automatic run failed.

The two flows do not use the requisition's Requested action: that column carries the brief's chain (ADR 0019), and a
match must not wait for it or overwrite it. One builder in `provision/07_flows.py` makes the matching steps for Run
matching and `TA - Auto match`.

Only `TA - Auto match` matches, and it runs one at a time. The first build had the on-lock flow match too, and a
candidate whose resume was parsed in the same seconds as the lock was matched by both (seen on TA-Dev, 2026-12-06);
handing over removes that.

Nothing is decided: matching sorts a candidate into a review queue through `ta_Transition`, as it always has. A person
still screens, moves and records every outcome (rule 3 is untouched).

## Consequences

- Two flows more. A failure writes an Activity log row of kind Error on the requisition and the resume's Last run.
- The pipeline says candidates are being matched and follows it, instead of offering a button, while a resume parsed in
  the last few minutes has no evidence yet. After that it offers Run AI match, so a failed or switched-off automatic
  run never leaves a candidate stuck.
- Prompt runs happen without a click, as in ADR 0019: one per arriving resume.
- Several resumes arriving together are matched in turn, one flow run each, about ten seconds apiece.
