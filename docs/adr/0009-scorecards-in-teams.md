# ADR 0009: Scorecards in Teams

Date: 2026-11-19. Status: accepted (2026-11-19, project owner). Amends ADR 0002.

## Context

Interviewers live in Teams. Today a new pending scorecard posts them a notice card with a link, and they rate in the
TA OS code app (ADR 0002, "Scorecard notice", 2026-11-06). The project owner wants interviewers to fill the scorecard
in Teams itself: "this is very important".

ADR 0002 rejected a scorecard card for four reasons:

1. A card has no drafts.
2. The rubric would be cut to fit the card size limit.
3. The rule "every rating has the evidence heard" could not be checked on the card.
4. The rating rules would exist in two places.

## Decision

The scorecard notice becomes a **scorecard card**: the sixth card, and the first one filled in by an interviewer
rather than a decision by the hiring manager or recruiter.

- `TA - Card scorecard` replaces `TA - Notify scorecard assigned`. It fires on the same event, a pending scorecard
  with an interviewer, and posts `cards/scorecard.json` to that interviewer ("Post adaptive card and wait for a
  response").
- The card has one block per criterion of the kit's criteria version, must-haves first:
  - the criterion, marked Must have or Nice to have;
  - the rubric's "meets" line;
  - a **Show questions** toggle with the kit's questions and this candidate's probes;
  - **Rating** (1 Below bar, 2 Partly meets, 3 Meets, 4 Exceeds) and **Evidence heard**.
  Then **Overall notes** and **Submit scorecard**, with **Open in TA OS** beside it.
- On submit the flow:
  - reads the scorecard again and writes nothing if it is no longer Pending (submitted in the app, or reassigned);
  - checks the same two rules as the app: every must-have rated, and every rating with the evidence heard;
  - if a rule fails, writes nothing and posts the interviewer a notice naming what is missing, with the link;
  - otherwise creates or updates one scorecard item per criterion, sets the notes, status Submitted and Submitted at,
    and writes an Activity log row of kind Decision (action `SubmitScorecard`, source Card, actor = the responder).
- Setting Submitted fires `TA - Card record outcome` exactly as a submit in the app does.

How the four reasons are met:

1. **Drafts** stay in the app. The card is for interviewers who rate in one go; **Open in TA OS** is on the card.
2. **Rubric**: the card shows the "meets" line and the questions behind a toggle. The full four-level rubric stays in
   the app. Interviewers rate against the kit, which they have before the interview.
3. **Evidence rule**: must-have ratings and their evidence are required fields on the card (Teams checks them before
   sending), and the flow checks every rating has evidence before writing anything.
4. **Two places**: the rules are two lines, written in the app (`domain/scorecards.ts`) and in the flow. The flow
   doc names both, and a change to one must change the other.

Rules that do not change: interviewers give every rating (rule 9); nothing is totalled, averaged or ranked (rule 4);
an interviewer sees others' ratings only in the app, after submitting their own; the card shows no one else's ratings.

## Consequences

- Teams cards: six (criteria lock, brief acknowledgement, queue move, kit publish, scorecard, outcome). CLAUDE.md's
  Cards line is updated.
- **One submit.** A card cannot save a draft or be edited after submitting. A scorecard submitted on the card is
  final, as in the app.
- **30 days.** A flow run waits at most 30 days for a response. After that the card stops accepting a submit; the app
  still works.
- **Card size.** Teams cards are limited to about 28 KB. Each criterion block is under 1.5 KB with its questions, so a
  kit of up to about fifteen criteria fits. If a kit is larger, the questions should leave the card first.
- **Stale check.** The flow refuses a submit only when the scorecard is no longer Pending. A draft saved in the app
  meanwhile is overwritten by the card's submit, which is the later and final action.
- `TA - Notify scorecard assigned` is turned off on rebuild (not deleted), so an environment built before this ADR
  does not post two cards.
