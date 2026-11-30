# ADR 0021: A fit summary on each candidate, and why it is not a score

Date: 2026-11-29. Status: accepted (2026-11-29, project owner: asked for a rank and fit score in screening, with a
reference from another product; chose "Option A", a fit summary with no rank, over a score and ranking). A screen
only: no table, flow, prompt or kernel rule. Rule 4 (evidence, not scores) stands unchanged.

## Context

The owner showed a "Fit score" card from another product: a letter grade, "you should highly consider moving this
candidate forward", and rows for job title, experience, location and skills. TA OS had the same information spread
over the pipeline card's bars, the queue, and the evidence page, and nothing that said it in one place.

Two ways were put to the owner. A score and a ranking would change rule 4, and scoring or ranking candidates is what
the rules on automated hiring tools are aimed at (a bias audit in New York City; high-risk under the EU AI Act). The
owner chose the summary.

## Decision

Each candidate gets a **Fit summary**, built in the app from what `ta_Screen` already wrote
(`apps/ta-os/src/domain/fitSummary.ts`):

- **The band**: the queue the kernel sorted the candidate into (Strong evidence, Mixed, Unclear, Needs review), with
  the kernel's own reason. Once a person has moved the candidate on, no band is shown.
- **Rows**: must-haves and nice-to-haves as "n of m met · k partly · j unclear", and how many quotes were found in
  the resume. Each row has one mark per criterion; the words say the same as the marks.
- **To check with the candidate**: the criteria not fully met, must-haves first.
- It is shown above the candidate's journey and on the evidence page, and the band is a chip on the pipeline card
  while the candidate waits for the recruiter.

What it never holds, and its tests refuse: a number or letter that grades the candidate, a place among other
candidates, a percentage, or advice on what to do with them. Pipeline cards stay in candidate ID order.

## Not built

- **Job title match and location match.** TA OS does not evaluate either: the match is against the locked criteria,
  and the resume is redacted before any prompt reads it. They become rows only if they become criteria.
- **A score and ranking** (the reference's grade and "move forward" line). It would need rule 4 reworded, a kernel
  rule for the number so it is repeatable, and the owner's explicit decision, as ADR 0020 had.
