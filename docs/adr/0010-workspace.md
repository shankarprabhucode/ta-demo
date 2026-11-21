# ADR 0010: TA OS workspace: My day, Calendar, Tasks

Date: 2026-11-21. Status: accepted (2026-11-21, project owner). Amends ADR 0004.

## Context

TA OS opens on a list of the person's decisions ("Your work") and then works one requisition at a time. The project
owner wants it to be the talent-acquisition team's operating system and work-management tool: on opening it, a
recruiter should see the resumes in their inbox that need action, today's interviews, how their recent requisitions
stand and what is overdue; and there should be a calendar and a task list.

Two choices shaped this, both made by the project owner on 2026-11-21:

1. **Where interviews come from.** TA OS does not schedule interviews; people book them in Outlook and Teams. Options
   were to read each person's Outlook calendar, or to add an Interview table and have TA OS send the invitations.
   Chosen: **read the Outlook calendar**. Scheduling stays where it is today.
2. **Where personal tasks live.** Options were a new table, only the tasks TA OS can work out for itself, or Microsoft
   To Do. Chosen: **a new Task table**, next to the tasks TA OS works out.

## Decision

The code app gets three workspace pages beside the requisition pages: **My day** (the page it opens on),
**Calendar** and **Tasks**.

- **My day** shows, each with a count and the top items, each item opening where the work is done:
  - *Inbox, action required*: Inbox messages waiting for a person (Unmatched, No resume), and applications
    imported but not yet screened.
  - *Today's interviews*: today's events in the person's Outlook calendar that name a requisition or candidate code,
    and scorecards due today.
  - *Overdue*: decisions past their time limit (the existing limits in `domain/work.ts`), scorecards past their due
    date, and the person's own tasks past their due date.
  - *Act now*: the decisions that are the person's, as on the old home page.
  - *Requisitions*: the most recently active ones, with stage, candidate counts and what each waits on.
- **Calendar** shows the person's Outlook calendar, a week or a day at a time, read through the Office 365 Outlook
  connector the code app already uses for the Inbox (Microsoft Graph `/me/calendarView`). An event whose subject or
  body names a requisition code (`REQ-1000`) or a candidate code (`C-0001`) is shown as an interview, linked to that
  requisition and candidate. Task and scorecard due dates show on their day. TA OS writes nothing to the calendar.
- **Tasks** lists two kinds, together:
  - *Work out by TA OS*, never stored: decisions waiting on the person, their scorecards to submit, and Inbox
    messages needing a person. They close by themselves when the work is done.
  - *The person's own*: a new table, `ta_task`. Title, due date, priority (High, Normal, Low), status (Open, Done),
    owner (a system user), notes, and an optional requisition and application. Views: Today, Upcoming, Overdue, Done;
    filter by type (personal tasks, decisions, scorecards, Inbox emails) and by requisition. The page is called My tasks; a
    second view, Pending with hiring team, lists the decisions on the person's requisitions that wait on someone else, and
    My day's tile and card open it there. Done also lists the
    person's submitted scorecards, so Tasks replaces the old My interviews page and its menu item; an old link to
    it opens Tasks.

## Rules

- A task is never a decision. It never changes a requisition's status, an application's queue or a criterion; those
  stay with `ta_Transition` and the decision flows (rules 3 and 10).
- No numbers about candidates: My day counts work (messages, decisions, tasks), never candidates' quality (rule 4).
- `ta_task` follows rule 6 as far as it can: a task tied to a requisition has a parental Requisition lookup, so it is
  deleted with the case file. A personal task with no requisition is allowed; it holds no requisition data. Tasks
  carry `ta_correlationid` and are audited like every table.
- The calendar is read with the person's own Outlook connection and shows only what they can see in Outlook. Nothing
  from the calendar is stored in Dataverse.

## Consequences

- The solution gains one table, `ta_task`; no flows, connectors or licences. `make deploy` carries it.
- Finding interviews depends on the code being in the invitation. My day and Calendar say so; the suggested subject is
  `REQ-1000 · C-0001 interview`.
- The calendar needs an account with an Exchange Online mailbox that the Office 365 Outlook connector accepts
  (a test account without one cannot connect, as on TA-Test). Without it, My day and Tasks still work and the
  calendar says why it is empty.
- Phase 2 can add scheduling from TA OS (an Interview table and invitations) with its own ADR.
