# ADR 0019: The steps run by themselves between a person's decisions

Date: 2026-11-28. Status: accepted (2026-11-28, project owner: "we want to make the entire process more asynchronous
or autonomous", "I should be able to create a requisition on Teams chat or interface and the entire process should be
autonomous", then "proceed with the build part 1"). Changes the 2026-11-03 decision that every AI step is a button.
Amends ADR 0018 (the in-app assistant was read-only). Part 1 of three: this ADR covers the requisition's first steps
and creating one from the chat. Candidates (matching without a button) and a Teams form without Copilot Studio are
later parts and need their own go-ahead.

## Context

A requisition's first steps were already half automatic: saving a job description started Extract criteria, and
research arriving started Build market brief. Between them a person had to press Fetch market data, and nothing
showed the steps as one thing: each had its own running note on its own page, so people kept checking.

The rule that people make every decision is not changed by this ADR. (ADR 0020, the next day, changes it for the
criteria lock, by a setting.)

## Decision

### The chain

Job description in → file read → criteria extracted → market research asked for → brief built. No click between.

- **The new link.** `TA - Extract criteria`, as its last step, presses **Fetch market data** instead of clearing
  Requested action, when the requisition has no Market fetch yet. A requisition that has been researched before is
  not researched again by a re-extraction; Refetch stays a person's button.
- **Still buttons.** Every AI step keeps its button, as "run again".
- **Where it stops.** At each decision: approve the JD, lock the criteria, acknowledge the brief. Nothing here locks,
  approves, acknowledges, moves a candidate or records an outcome.
- **Market research still needs the assistant** (ADR 0008): the Copilot Studio workflow, or a person asking in Teams.
  Where neither answers, the chain shows the step as waiting on the assistant after 6 minutes, and the criteria are
  ready for review all the same.
- **Cost.** A job description now spends AI Builder credits, and a research request, without a button press.

### One view of progress

`apps/ta-os/src/domain/progress.ts` says where the chain is, from what the flows already write: Requested action,
Last run, and which versions exist. No new column, table or flow. It is shown:

- on the **Brief**, on the rows of Brief setup (running, needs a look, and what is happening now; a strip of its
  own until 1.0.19);
  the page reads again every 10 seconds while the chain is at work, for up to 20 minutes;
- on **Requisitions**, as "Processing" or "Needs a look" in the Next step column;
- on **Today**, as an "AI at work" card;
- in the **chat**, as a live card after a requisition is created or research is started there.

A step that failed shows what its flow wrote in Last run. The state is said in words, not by colour alone.

### Creating a requisition from the chat

- The person describes it ("Open a requisition for a cloud architect in Pune, grade C2"), with or without the job
  description pasted in. Prompt `TA Assistant answer v3` returns the title, grade and location it was given, and
  nothing it was not; the app drops a grade the form would refuse.
- The chat shows a **draft**: those fields, the hiring manager and recruiter (the person asking, until changed), and
  the job description (pasted, or a file). A message over 400 characters is taken as the job description.
- **Create requisition** saves it: the same call and the same checks as the New requisition page. Nothing is created
  by asking. Then the chain runs and the chat follows it.
- Without the prompt (no credits, refused, wrong shape) the draft is offered empty.

### Starting market research from the chat

"Fetch market data for REQ-…" is matched by the app's fixed rules, never sent to the prompt, and answered with a
**Fetch market data** button. The click sets the same Requested action as Refetch on the Market page. It is refused
while another action runs, and before there are criteria.

## Consequences

- From a pasted job description to "ready for review" needs no further clicks where the assistant answers.
- The in-app chat now writes, in two ways, each on a person's click: a new requisition, and a research request.
  It still decides nothing.
- Each new requisition costs one research request without anyone choosing to spend it.
- The chain is read from Last run's wording ("Fetch market data: …", "… FAILED at …"). A flow that changes that
  wording has to keep `domain/progress.ts` in step; its tests name the phrases.
- The Teams assistant creates a requisition from a form card and the in-app chat from a draft; both end in the same
  chain.
