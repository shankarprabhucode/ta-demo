# ADR 0015: Interviewer recommendation, and the interview kit made optional

Date: 2026-11-25. Status: accepted (2026-11-25, project owner: "go ahead and make all of these changes"); amended the
same day (see "No interview kit for interviewers"). Amends ADR
0011 (the overall rating becomes a recommendation; interviews no longer need a kit) and ADR 0014 (the recruiter screen
ends with the same recommendation). Rewords non-negotiable rule 4.

## Context

After ADR 0014 the owner asked what the interview kit is for, and said what L1, L2 and other interviewers should give:
"simple feedback/comment text box and 2-3 radio options like move ahead, hold, reject". The four-level overall rating
(Below bar, Partly meets, Meets, Exceeds) against a kit's rubric was more than interviewers will fill in, and a
requisition could not schedule any interview, the recruiter screen included, until an AI-drafted kit was published.

## Decision

### A recommendation instead of a rating

Interview gains **Recommendation** (choice: Move ahead, Hold, Reject). For every round, the recruiter screen
included, the interviewer gives a recommendation and written feedback, in the app or on the Teams feedback card.
`ta_Transition` SubmitFeedback (`Transitions.CheckFeedback`) now needs a recommendation and feedback.

- It is a **recommendation, not a decision.** The hiring manager still records the outcome (Proceed, Hold, Close)
  with a reason. "Reject" from an interviewer rejects no one (rule 3).
- Recommendations are shown **side by side, per round, as words**: never counted ("2 of 3 say move ahead"),
  totalled, averaged or ranked, across interviews or candidates (rule 4).
- Overall rating stays on Interview, read only, for interviews submitted before this ADR, and shows there.

### The interview kit is optional

- Scheduling an interview no longer needs a published kit. Interview's kit lookup is set when one is published,
  empty otherwise.
- When there is a kit, its questions for the round and the candidate's probes show as optional guidance: folded on
  the app's feedback form, behind "Show the interview questions" on the card. Without one, the interviewer sees only
  the recommendation and the feedback box.
- An outcome no longer needs a kit: `TA - App record outcome` takes an empty kit id and records the outcome once per
  application against the empty id.
- The requisition's **Interview kit** tab is renamed **Interviews**. It shows, in order: the rounds (with the recruiter
  screen and its screening form), then **Interview questions (optional)**, the AI-drafted kit. The workflow step on
  the requisition's Overview is renamed Interview questions and says it is optional.

### Teams feedback card

`cards/interview-feedback.json` replaces the rating with **Your recommendation** (Move ahead, Hold, Reject) and drops
the kit version. The click payload carries `recommendation` (the choice value) and `feedback`; `schemas/card-payload.json`
adds `recommendation` and keeps `rating` for cards posted before this change. `TA - Card interview feedback` writes
`ta_recommendation` and looks up the kit's questions only through a placeholder id when the interview has none.

## No interview kit for interviewers (amendment, 2026-11-25)

The owner then asked to remove the optional interview questions: "we don't want interview kit for interviewers". So:

- The requisition's **Interviews** tab shows only the rounds and the recruiter screen's form. The kit page (questions,
  rubrics, probes, Publish kit) is gone from the app, and Role has no Interview questions link.
- Overview no longer lists an Interview questions step, offers Build interview kit, or asks anyone to publish a kit.
- The interviewer's feedback form and the Teams feedback card show no questions: only the recommendation and the
  feedback. New interviews carry no kit.
- **The criteria lock now presses Optimize JD** (card and app), instead of Build interview kit, whose success used to
  press Optimize JD. `TA - Build interview kit`, its prompt and the kit tables stay in the solution, unused; existing
  kits stay readable in the back office. Removing them is a later clean-up, with the owner's OK.

## Rule change (CLAUDE.md)

- **Rule 4**: "Interviewer ratings are entered by humans: one overall rating with written feedback per interview"
  becomes "Interviewers give a recommendation (Move ahead, Hold, Reject) with written feedback per interview; it is a
  recommendation, never a decision. Recommendations are never counted, totalled, averaged or ranked, across interviews
  or candidates (ADR 0015)."

## Consequences

- One choice and one column, no table. Kernel: `Transitions.Recommendations`, `CheckFeedback` on the recommendation.
- A card posted before release 1.0.8 and submitted after it has no recommendation: the flow cannot write it and the
  interviewer is told it was not recorded; they give it in the app. Reschedule an open interview to repost its card.
- The legacy scorecards (ADR 0009) are unchanged and still need a kit; they are no longer created.
