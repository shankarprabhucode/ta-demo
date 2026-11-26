# ADR 0016: The recruiter screen comes before Interview, with its answers on the application

Date: 2026-11-26. Status: accepted (2026-11-26, project owner: confirmed the rebuild plan's defaults, "Yes, start group
1"; default 2 was "make the kernel/table change so screening answers attach to the application, ADR first"). Amends
ADR 0014 (where the answers attach and when the screen happens) and ADR 0011 (one interview round, added on first use).
One column made optional and one alternate key replaced. No kernel change, no new table, flow, connector or licence.

## Context

The simplified design (`design/ta-os-design/`, screens L and D) puts the recruiter screen between the AI match and
Interview: the recruiter asks the standard and role questions, then moves the candidate to Interview or holds them. In
ADR 0014 a screen was an interview at a "Recruiter screen" level, and `ta_Transition` Schedule needs the application in
the Interview queue. So a screen could only be recorded after the move it is meant to inform, and its answers needed an
Interview row that could not exist yet.

The design also plans interviews by "a date, a time and an interviewer" with no rounds to set up.

## Decision

### Answers attach to the application

`ta_screeninganswer.ta_interview` becomes **optional**. An answer recorded at the Recruiter screen step has the
Requisition (parental), the Application and the Kit question, and no Interview. The alternate key Interview + Kit
question is replaced by **Application + Kit question**: one answer per question per application. Answers of screens
recorded under ADR 0014 keep their Interview and stay valid under the new key (an application had one screen).

The code app writes them from the Recruiter screen page (`saveApplicationAnswers`), on "Save for later" and again with
the decision. A blank answer removes the row. Name still keeps the question as it was asked.

### Where the questions live

Unchanged from ADR 0014: Kit question rows of Kind Screening on the requisition's Recruiter screen level, with no kit.
The level is now only the holder of those questions: it is added with the first role question on the Brief, or with
the first saved screen, and no interview is scheduled on it. The TA team's standard questions (Settings, Screening
questions) are copied onto the requisition's round the first time a screen is saved there, so every answer points at a
Kit question and keeps its wording. The page shows a question as "standard" when its text is on the standard list.

### The decision is the existing queue move

Move to interview, Hold and Return to review stay `ta_Transition` application moves, with the recruiter's name and a
required reason in the Activity log. Nothing about them changes in the kernel.

**The form does not block the move.** ADR 0014's owner choice stands ("the screen does not block L1, the app only
warns"): the page says how many required questions have no answer and the recruiter can still decide. So there is no
new kernel check; `ScreeningForm.CheckAnswers` still runs on SubmitFeedback for an interview at a Recruiter screen level,
which the app no longer creates.

The design's third decision, "Not a fit", is **not built**: it would be a rejection outside the recorded outcome (rule
3), and there is no queue for it. It needs its own decision.

### One interview round, added on first use

Scheduling asks for a date, a time and an interviewer. The interview is created on the requisition's first level that
is not a Recruiter screen; a requisition with none gets one level named "Interview" when its first interview is
scheduled. Requisitions that already have L1, L2 levels keep them, and their existing interviews still show; new
interviews go on the first of those levels. The rounds editor is no longer in the app.

## Rules kept

- **Facts, not scores (rule 4).** Nothing sorts, filters, ranks or totals candidates by an answer.
- **No prompt reads an answer (rules 7 and 8).**
- **Humans decide (rule 3).** The page records answers; the move is the recruiter's, with a reason.
- **Status and queue only through `ta_Transition` (rule 10).** Saving answers changes no status or queue.
- **Deterministic where it matters (rule 5).** No rule moved out of the kernel: the form was a warning before
  Interview already, and it still is.

## Consequences

- `provision/model.py`: Screening answer's Interview lookup `required=False`; key "Application question" replaces
  "Interview question". Step 2 (`02_tables.py`) now also updates a lookup's required level and removes a retired key,
  so an existing environment is brought in line by running step 2 again.
- An environment that has not had step 2 run since this ADR still marks Interview as business required and still has
  the old key. Business required is enforced by forms, not by the Web API the code app writes through, and a key does
  not constrain rows whose Interview is empty, so answers are expected to save there; the app reads before it writes,
  so one row per question holds without the new key. This was not verified on TA-Dev (the step needs a sign-in). A
  decision with no answers typed writes no answer rows at all.
- The Teams feedback card and the kernel's SubmitFeedback check are unchanged.
- A screen recorded under ADR 0014 (an interview with answers) still shows as an interview on the candidate's journey;
  its answers are not shown on the new Recruiter screen page, which reads the application's own.
