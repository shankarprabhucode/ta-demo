# ADR 0018: An in-app assistant chat, until the assistant is in Teams

Date: 2026-11-27. Status: accepted (2026-11-27, project owner: asked for a stand-in for chatting with the TA OS
assistant, confirmed the plan with "go ahead", then asked for a chat button and panel in place of the page, then for AI Builder to write the answers: "go ahead for
this chat"). Temporary. Adds to ADR 0002 (chat is the Copilot Studio agent) and
ADR 0017 (the top bar); changes neither. One screen, one prompt and one flow: no table, column, connector or kernel rule.

Amended by ADR 0019 (2026-11-28): the chat can open a new requisition from a draft and start market research, each
on a person's click; the prompt is `TA Assistant answer v3`. "Reads only" below is as it was in 1.0.17. Since 1.0.20 the panel opens from
**Ask TA OS** in the top bar, not from a button at the bottom right (ADR 0017's amendment).

## Context

Chat is one Copilot Studio agent published to Teams (ADR 0002). In a company environment the release can be imported
and every flow turned on while the agent still cannot be published: the person deploying has no Copilot Studio
licence, or the environment has no Copilot Credits. The requisition loop works there, but nobody can show the chat.

Three of the agent's five tools only read or write the case file (pending decisions, requisition summary, start a
requisition). The other two are web research for the market brief (ADR 0008), which nothing but the agent can do.

## Decision

The code app gets a chat button at the bottom right of every page. It opens a chat panel, **Assistant**. (Release
1.0.15 had it as a page in the top bar and 1.0.16 as the button and panel, both answering by fixed rules and marked
Simulated; from 1.0.17 an AI Builder prompt writes the answers.) The conversation is kept while the panel is closed
and is not stored anywhere.

- **Who answers.** The AI Builder prompt `TA Assistant answer v1` (`prompts/assistant-answer.v1.md`), with the JSON
  output of `schemas/assistant-answer.v1.json`. It has no tools and no knowledge sources.
- **How it is called.** The app calls the flow `TA - App assistant answer` (Power Apps trigger, like the app's five
  decision flows). The flow runs the prompt, validates the output with Parse JSON against the schema, and answers
  the app. This keeps rule 7: the model call is an AI Builder prompt, called and validated by a flow. There is no
  result row to carry `prompt_version` and `model`, so the flow returns both and the chat shows the prompt's name
  on each AI answer.
- **What the prompt reads.** One input, built in `apps/ta-os/src/domain/assistant.ts` from reads the app already
  makes: the open requisitions (at most 30) with status, versions of the JD, criteria and market brief, candidates
  by code under their queue, pending decisions and the last run. People are tokens (`[P1]`), never names, also
  inside the question and the earlier turns; the app puts the names back on the screen. No resume text, no
  evidence, no screening answers, no interview feedback.
- **What it refuses.** A labour-market or pay question never reaches the prompt: the app's fixed rules answer "This
  needs the Teams assistant" first, and the prompt is told the same. It never quotes or invents a market figure;
  only figures `ta_VerifyMarket` verified reach a brief (ADR 0008).
- **No scores.** The facts hold none, and the prompt is told never to score, rank, compare or recommend candidates.
- **Reads only.** Neither the chat nor the flow writes a row. Links open the pages where people decide; status and
  queue still change only through `ta_Transition`. The app builds links only from requisition codes that are in the
  facts, so an invented code opens nothing.
- **When the prompt cannot answer.** No credits, a refused run (AI Builder's input filter refuses text that tries to
  instruct it), or an answer that is not the agreed shape: the chat answers by the fixed rules of 1.0.16 and says
  why under the reply.
- **Not Teams.** The panel uses the app's own design; it does not copy the Teams interface or its branding.
- **Off with one switch.** `IN_APP_ASSISTANT` in `domain/assistant.ts`. False removes the button and the panel.

## Consequences

- The chat can be shown in an environment without Copilot Studio, on that environment's own data, with real AI.
- It needs AI Builder credits, and each question is one prompt run.
- Display names of colleagues stay in the app; the prompt sees tokens. Requisition titles and locations do reach it.
- The flow has no requisition, so a failure cannot write an Error row on a case file; it shows in the flow run
  history and under the chat reply.
- The market brief stays empty where the agent is not published: this chat does not close that gap.
- The chat's wording and the agent's can drift. `provision/10_agent.py` stays the source for the agent's own answers.
- Eval: `evals/run_assistant.py` runs the prompt on 17 questions over synthetic facts; results in `evals/results/`.
- **To remove:** once the agent is published to Teams in the environment used for demonstrations, set the switch to
  false, build and release. Retire the flow and the prompt, and delete the panel, its rules and this ADR's entry in
  CLAUDE.md, when no environment needs them.
