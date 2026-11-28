# ADR 0018: A simulated assistant chat, until the assistant is in Teams

Date: 2026-11-27. Status: accepted (2026-11-27, project owner: asked for a stand-in for chatting with the TA OS
assistant, confirmed the plan with "go ahead", then asked for a chat button and panel in place of the page). Temporary. Adds to ADR 0002 (chat is the Copilot Studio agent) and
ADR 0017 (the top bar); changes neither. A screen only: no table, column, flow, prompt, connector or kernel rule.

## Context

Chat is one Copilot Studio agent published to Teams (ADR 0002). In a company environment the release can be imported
and every flow turned on while the agent still cannot be published: the person deploying has no Copilot Studio
licence, or the environment has no Copilot Credits. The requisition loop works there, but nobody can show the chat.

Three of the agent's five tools only read or write the case file (pending decisions, requisition summary, start a
requisition). The other two are web research for the market brief (ADR 0008), which nothing but the agent can do.

## Decision

The code app gets a chat button at the bottom right of every page. It opens a chat panel, **Assistant**, marked
**Simulated** in its heading and on every reply. (Release 1.0.15 had it as a page in the top bar; 1.0.16 made it the
button and panel, with the same rules.) The conversation is kept while the panel is closed and is not stored.

- **What it answers.** What is pending (for the viewer, or on a named requisition), the status of a requisition or the
  list of open ones, and starting a requisition (it opens the app's New requisition form).
- **How.** Fixed rules in `apps/ta-os/src/domain/assistant.ts` match the typed question to one of those; the answer is
  built from the same reads and the same decision rules as Today and the requisition list. No model is called, so
  rule 7 (every model call is an AI Builder prompt) is not in play.
- **What it refuses.** A market or pay question, or anything it does not recognise, gets "This needs the Teams
  assistant". It never quotes or invents a market figure; only figures `ta_VerifyMarket` verified reach a brief.
- **Reads only.** It writes nothing. Its links open the pages where people decide; status and queue still change only
  through `ta_Transition`.
- **No scores.** Candidates are listed by code under their queue, in the queues' own order. Nothing is counted across
  candidates, compared or ranked.
- **Not Teams.** The panel uses the app's own design; it does not copy the Teams interface or its branding.
- **Off with one switch.** `SIMULATED_ASSISTANT` in `domain/assistant.ts`. False removes the button and the panel.

## Consequences

- The chat can be shown in an environment without Copilot Studio, on that environment's own data.
- The market brief stays empty there until the agent is published: this chat does not close that gap.
- The chat's wording and the agent's can drift. The pending rules are already shared with Today, and
  `provision/10_agent.py` stays the source for the agent's own answers.
- **To remove:** once the agent is published to Teams in the environment used for demonstrations, set the switch to
  false, build and release. Delete the panel, its rules and this ADR's entry in CLAUDE.md when no environment needs it.
