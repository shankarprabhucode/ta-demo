# ADR 0020: Criteria are locked automatically, by a setting

Date: 2026-11-29. Status: accepted (2026-11-29, project owner: "auto lock the criteria step.. if any changes
required we can go and edit.. but no human intervention for now", then "Yes, build it" to the plan with its three
defaults). Changes non-negotiable rule 3 for one decision, the criteria lock, and only while the setting is on.
Amends ADR 0019 (which kept the lock with a person).

## Context

ADR 0019 made the steps run by themselves between a person's decisions. The first of those decisions, locking the
criteria, held up everything behind it: the JD rewrite, and screening. The owner wants a requisition to go from a job
description to a point where candidates can be screened with nobody involved, and to correct the criteria afterwards
when they need it.

A lock is the hiring manager saying "screen against these". Doing it without them is a real change to what the
product promises, so it is recorded as what it is, it leaves out what the AI itself flagged, it can be undone by a
person, and it can be switched off.

## Decision

- **The setting.** Environment variable `ta_AutoLockCriteria`, "Lock criteria automatically", default **Yes**. Set its
  current value to No in an environment and the hiring manager locks on the card or in the app, as before.
- **Who locks.** With the setting on, `TA - Extract criteria` locks the version it drafted, as its last steps. The
  version is never Proposed, so no criteria card is sent.
- **Recorded as automatic, with no person.** Locked by stays empty. `ta_Transition` records the LockCriteria step
  with no actor and the comment "locked automatically; no person locked them", and a Decision row from Source Flow
  says the same and lists what was left out. Nobody is named as having decided something they did not.
- **The kernel's rule.** `Transitions.IsAutomaticLock`: a LockCriteria step may go without a person only when the
  newest criteria version is Locked with nobody named, no person is named on the call, and the caller is a flow.
  The app and the cards can still only record a person's lock. Every other decision still needs its person.
- **Flagged criteria are left out.** Every criterion the prompt flagged (vague, untestable, discriminatory,
  inflated) gets Included in lock = No, which is how the manual lock starts. A requirement flagged discriminatory is
  never locked in unless a person puts it back.
- **Changing them afterwards.** A locked version is still never edited. **Reopen criteria** on the newest locked
  version (`TA - App reopen criteria`) copies it as the next version, Proposed, for a person to edit and lock in the
  usual way; the requisition goes back to Criteria review where the kernel allows it. The automatic version stays,
  for what was screened against it. Reopen is offered on any newest locked version, a person's too.
- **What runs after it.** The lock was what started the JD rewrite, so the extraction flow now presses Optimize JD,
  and the rewrite presses Fetch market data when it finishes on a requisition never researched (ADR 0019's link,
  moved one step later). Without the setting, extraction goes on to market research as in ADR 0019.
- **On screen.** The Criteria page and the Brief say "locked automatically"; the Brief follows the rewrite as a
  running step.

## What does not change

Approving the optimized JD, acknowledging the market brief, moving a candidate to Interview or Hold, and recording an
outcome are a person's, each named. No flow rejects a candidate. Evidence, not scores.

## Consequences

- From a job description to locked criteria and a rewritten JD needs nobody. Screening can run against criteria no
  person has read.
- What the AI flags wrongly is left out without anyone seeing it, and what it fails to flag is locked in. The Reopen
  path and the Activity row are how a person finds and corrects either.
- "n of 4 steps done" on the Brief counts an automatic lock as done.
- The kernel no longer enforces a person behind every lock: it enforces that an automatic one is recorded as such.
  The setting is read by the flow, not the kernel.
- Rule 3 in CLAUDE.md is reworded to name this exception.
