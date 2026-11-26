# ADR 0014: Recruiter screening kit and form

Date: 2026-11-25. Status: accepted (2026-11-25, project owner: "Yes, build it"). Amends ADR 0011 (a level has a round
type; kit questions gain screening fields). Adds two tables, `ta_screeningquestion` and `ta_screeninganswer`, and a
kernel check, `ScreeningForm`, run by `ta_Transition` on SubmitFeedback. No new flow, connector or licence.

## Context

The TA team's requirements and fit-gap review (2026-11-25) found one gap inside its five pain points: recruiter
screening needs "a question kit and a form the recruiter fills in". TA OS had interview levels with one overall rating
and free-text feedback, so a "Recruiter screen" level could be planned, but no standard questions (notice period, pay,
location, availability) and no answer per question.

The owner accepted the plan on 2026-11-25, with three choices: answers in their own table rather than a JSON column;
the form in the app only (no Teams card yet); the screen does not block L1, the app only warns.

## Decision

### A recruiter screen is a round

Interview level gains **Round type** (choice: Interview, Recruiter screen). A new requisition is offered three
levels: Recruiter screen, L1 Technical, L2 Hiring manager. A requisition with levels and no screen is offered "Add a
recruiter screen first". The screen is scheduled like any interview (one interviewer, a date, `ta_Transition`
Schedule), and the person scheduling it is picked as its interviewer by default.

### Standard questions (`ta_screeningquestion`, new)

The TA team's standard list: question, Answer type (Text, Number, Yes or no, Date, Choice), Answer choices, Required,
Ordinal. Reference data with no requisition data, so no parental lookup (as `ta_watchlistentry`, ADR 0012). Written
only by the code app's **Screening questions** page, which offers nine suggested questions while the list is empty. A
managed solution carries no rows, so every environment starts from that offer.

### Round questions (Kit question, Kind Screening)

"Add standard screening questions" on a Recruiter screen round copies the standard list onto it as Kit question rows
with Kind **Screening**, the round's Interview level, and the new columns Answer type, Answer choices and Required. The
recruiter adds the role's own questions the same way. These rows have **no interview kit**: every kit reader filters on
the kit, so the criteria kit, its card, video interviews and probes are unchanged. Round questions can change at any
time; a question with answers cannot be removed.

This differs from the plan's "publishing the kit fixes the questions": tying them to a kit version would have lost them
on every new kit version and blocked requisitions whose kit is already published. Versioning comes from the answer
instead: each answer keeps the question as it was asked.

### Answers (`ta_screeninganswer`, new)

One row per question per screen: Requisition (parental), Application, Interview, Kit question, Answer type, Answer
(2000), Answered by, Answered at, Correlation id. Name is the question as asked. Alternate key Interview + Kit question.
The code app writes them while the interview is Scheduled; a blank answer removes the row. Answers are shown read only
on the screen's card on the candidate's Interviews tab, to every interviewer.

### Submit, checked in the kernel

The recruiter submits the screen with the usual overall rating and feedback. `ta_Transition` SubmitFeedback, after
`CheckFeedback`, runs `ScreeningForm.CheckAnswers` when the interview's level is a Recruiter screen: every required
question answered; a Number a plain non-negative number; Yes or no; a Date as YYYY-MM-DD; a Choice one of its choices.
It refuses with every problem listed. The app runs the same rules first, only to say why early (rule 5).

## Rules kept

- **Facts, not scores (rule 4).** No screen sorts, filters, ranks or totals candidates by an answer, pay or notice
  period included.
- **No prompt reads an answer (rules 7 and 8).** Answers are not redacted text and never leave Dataverse.
- **No personal data on the candidate (rule 1, ADR 0005).** The question dialog says never to ask for a name, email or
  phone number. Pay and notice period are the candidate's answers on one application and delete with the case file.
- **Status only through `ta_Transition` (rule 10).** The interview status is unchanged by saving answers.

## Consequences

- Two tables, four columns (Round type; Answer type, Answer choices, Required on Kit question) and one Question kind
  value. Kernel: `ScreeningForm` with 23 unit tests; `ta_Transition` reads the level, the round's questions and the
  interview's answers on SubmitFeedback for a screen only.
- The Teams feedback card does not show screening questions. A screen submitted from the card is refused by the kernel
  while required answers are missing; the recruiter fills the form in the app. A card version is later work.
- Release 1.0.7 carries the tables.
