# ADR 0006: Hiring team (more than one recruiter or hiring manager on a requisition)

Date: 2026-11-08. Status: accepted (2026-11-08).

## Context

A requisition has one Hiring manager and one Recruiter: two user lookups on `ta_requisition`. In practice a role
often has a co-hiring manager, a second recruiter or a coordinator. Applicant tracking systems (Greenhouse, Workday
Recruiting, Lever) keep a primary recruiter and hiring manager, who get the decisions and notifications, plus a hiring
team around them who can see and work the requisition.

The architecture sends one card per decision, addressed to one role, and the daily reminder flow nudges that person.
Sending a card to several people would mean several cards for one decision, each to be updated once one person acts.

## Decision

- **The two lookups on Requisition stay, as the primary hiring manager and primary recruiter.** Cards, reminders and
  the Copilot agent's "who acts" still name the primary person. No flow or card changes.
- **New table `ta_hiringteammember` (Hiring team member):** Requisition (parental, so it deletes with the case
  file), User (system user, required), Team role (choice: Hiring manager, Recruiter, Coordinator), Correlation id.
  Name is `<user> as <role> on <requisition code>`. An alternate key on Requisition + User + Team role refuses a
  person twice in the same role. The primary people are not repeated in it.
- **Written by the app** with its generated Dataverse services, like applications and scorecards (adding a team
  member is not a status or queue decision). In the back office the team is a subgrid on the requisition's Overview.
- **Work that waits on a role waits on the whole team in the app:** "Mine", the Recruiter and Hiring manager filters
  and "Waiting on you" match a requisition where the viewer is the primary or on the team in that role. Workload
  tables count primary people only, so a requisition is not counted twice. Coordinators see the requisition under
  "Mine" and act on nothing a role owns.
- **Roles are labels, not permissions**, as everywhere in phase 1. Who may decide is phase 2 access control.

## Consequences

- One more table, one more global choice (Team role) and one more data source in the code app. No migration:
  existing requisitions have an empty team.
- Prompts, schemas, cards, transitions and the kernel do not change.
- Phase 2 can map team membership to Dataverse teams or ATS hiring-team data without another model change.
- Sending a decision card to every team member would need a further ADR.
