# ADR 0002: How TA OS appears in Teams

Date: 2026-11-04. Status: accepted (the Website tab result is still to be recorded).

## Context

ADR 0001 and CLAUDE.md put the model-driven app in Teams as a pinned tab. Microsoft retired model-driven apps in
Teams: both the tab app and the personal app stopped working on 1 May 2026, and new ones can no longer be added
([tab](https://learn.microsoft.com/en-us/power-apps/teams/embed-model-driven-teams-tab),
[personal app](https://learn.microsoft.com/en-us/power-apps/teams/embed-model-driven-teams-personal)). The app keeps
working in the browser. Building TA-Dev also showed that the tenant's Microsoft-managed "Advanced Connector Policy"
blocks the Dataverse action flows use to call Custom APIs until it is allowed for the environment.

## Decision

- **Screens stay in the browser.** The model-driven app is opened from Teams links: every card has an Open/Edit
  button, every agent answer ends with an Open in TA OS link. A Teams Website tab with the app URL is tried; if it
  loads, it is the tab, and if not, nothing else depends on it.
- **Decisions happen in Teams.** The five decision cards (`provision/11_cards.py`) are posted by the Flow bot to one
  person when an artifact becomes Proposed or a candidate is triaged. Every click writes an Activity log row with the
  person who clicked, changes the artifact, and moves status or queue through `ta_Transition`. AI flows create their
  artifact as Draft and mark it Proposed as their last step, so a card never shows half-written work. `Advance` may
  target Criteria locked so the card's Lock goes through the kernel.
- **The agent answers and starts requisitions.** It has three tools (`provision/10_agent.py`): two read-only
  (requisition summary, pending decisions) and one writer, the New requisition form (`cards/new-requisition.json`),
  which creates a Draft requisition with the requester as hiring manager and its JD version 1. Scope addition agreed
  with the project owner on 2026-11-04. The agent still holds no logic and never writes Dataverse itself; candidates are
  not created from Teams because a card cannot carry a resume file and resumes must not sit in a chat log unredacted.
- **Agent billing.** The agent runs on Copilot Credits, which a Developer environment does not get and the tenant had
  none of. On TA-Dev they are billed pay-as-you-go to Azure subscription 1 through the Power Platform billing plan
  `PowerPlatformbillingplan` (2026-11-04), allocation 0, overage notification at 80%. About 2.4 credits per question
  in testing. This is billing only: no Azure resource is created, and every other part of TA OS (app, AI buttons,
  kernel, cards) uses AI Builder and Power Automate, not Copilot Credits. A separate Microsoft 365 Copilot spending
  policy for Cowork and similar services exists in the tenant; TA OS does not use it.
- **Web search in the agent (advisory).** Added 2026-11-05 at the project owner's request. The agent may use
  Copilot Studio web search (Grounding with Bing Search) for general labour-market questions only: pay ranges,
  availability and skill demand for a role, level and location. Its instructions forbid putting candidate names,
  resume content, scorecards or any personal data in a search, keep requisition and candidate questions on the TA OS
  tools, and require web answers to be cited and labelled advisory. Web answers stay in the chat: they are not stored
  in Dataverse and are not market findings. The market brief stays grounded on the curated dataset, so it is
  versioned, sourced and repeatable (CLAUDE.md rule 8 and "external market data feeds" are unchanged for the brief).
- **Scorecard notice (added 2026-11-06, project owner's choice).** When a pending scorecard is created, the Flow
  bot posts the interviewer a notice card with a link to that scorecard in the TA OS code app (ADR 0004). It is not a
  sixth decision card: it carries no submit action, and ratings are entered only in the app. Filling the scorecard on
  the card was considered and rejected: no drafts, the rubric would be cut to fit the card size limit, the
  evidence-for-every-rating rule could not be checked on the card, and the rating rules would exist in two places.
  Superseded 2026-11-19 by ADR 0009: interviewers now fill the scorecard on a Teams card.
- **Connector policy.** The environment's own Advanced Connector Policy allows Dataverse "Perform an unbound action"
  and "Perform a bound action". The environment is kept out of the Microsoft-managed Default Environment Group.

## Consequences

- Reviewers who only use Teams can do every decision and ask about any requisition; reviewing criteria in detail,
  unticking criteria and reading evidence in full still opens the app in the browser.
- A queue or status edited directly in the app still bypasses `ta_Transition` (CLAUDE.md rule 10). Decisions made on
  cards do not. Closing the app path needs the custom review pages with buttons that call `ta_Transition`.
- Card comments are optional in the POC; the repost-with-validation loop in `cards/README.md` is not built.
- The deployment environment needs the same connector-policy allowance before go-live.
- Agent usage costs money per question on TA-Dev; an Azure budget alert on the subscription is the cost guard. The
  deployment environment needs Copilot Credits allocated (licences or a billing plan) before the agent can run.

- Web search sends the user's question to Bing, outside the tenant's compliance boundary. The guard is the agent's
  instructions, which a model follows but cannot be enforced in code; demo users must not type candidate details into
  market questions. Web answers vary between runs, so the demo shows them as live and advisory, never as the brief.
  The deployment tenant must allow web search for Copilot agents, and its owners must accept the data path, before it is
  switched on there.

## Alternatives considered

- A canvas app, which Teams still embeds: a rebuild of every screen for the tab alone.
- The Dynamics 365 Teams app: covers Dynamics 365 apps, not a custom model-driven app on this licence.
- Running the kernel as plugin steps on row events instead of Custom APIs called from flows: avoids the connector
  policy entirely, kept as the fallback if a tenant refuses to allow the action.
- Web results feeding the market brief flow: needs a search API (the standalone Bing Search API is retired; its
  replacement needs an Azure resource) or a licensed market-data connector, and gives briefs that cannot be repeated.
  Left for phase 2. **Superseded by ADR 0008 (2026-11-09):** the brief is now built from the agent's web research
  through a verified path, and each brief keeps the fetch it was built from.
