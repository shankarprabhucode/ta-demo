# ADR 0008: Live market data from web research

Date: 2026-11-09. Status: accepted (2026-11-09, project owner).

## Context

Phase 1 grounds the market brief on a curated synthetic dataset loaded into Dataverse (`provision/05_market_data.py`).
ADR 0002 lets the Copilot Studio agent search the web for labour-market questions, but keeps those answers in chat:
"not stored in Dataverse and are not market findings". CLAUDE.md lists external market data feeds as needing an ADR.

The project owner wants the brief built from live data instead: fetched from the internet, saved, shown with when it
was fetched, and fetched again on request, with the synthetic dataset removed (2026-11-09).

Two sources were considered:

- **A job-ads API** (Adzuna): structured JSON, open postings and advertised pay. It was rejected for the client's use: a
  developer tier with rate limits that would need a commercial agreement, and data from job ads only.
- **Web research by the TA OS agent**, which already has Grounding with Bing Search (ADR 0002). It is broad, but its
  answers are free text whose figures can be wrong or stale. The project owner chose it for now. Enterprise
  labour-market vendors (Lightcast, LinkedIn Talent Insights and the like) stay a phase 2 option with their own ADR.

Microsoft's documentation shows no single prompt that both searches the web and returns strict JSON. It warns that
forcing a JSON format can suppress citations. The Copilot Studio connector's "Execute Agent and wait"
(`ExecuteCopilotAsyncV2`) returns the agent's reply as text (`lastResponse`), with no separate citation field.

## Decision

Fresh market data comes from the **TA OS assistant in Teams**, the agent of ADR 0002, which already has web search. A
person asks it, for example "Fetch market data for REQ-1000" (**Refetch** on the Market tab shows that message, with
Copy). Each request makes a new fetch and a new brief version. Earlier fetches and briefs stay as history.

1. **Research.** The agent calls the tool **TA - Agent market research request** with the requisition code. The tool
   builds the research message itself, from the requisition's role title, level and location and the names of the
   latest criteria version's must-haves (rule 8), and returns it. The message is in
   `prompts/agent/market-research.v1.txt`. It asks for each figure on its own line: the sentence as the source states
   it, the source's name, its URL and its date. The agent searches the web and answers in that format.
   It then calls **TA - Agent save market research** with the requisition code and its whole answer. That tool saves
   a **Market fetch** row (new table) with the query (rebuilt in the flow, not taken from the chat), the reply and the
   time, and picks **Build market brief** on the requisition.
2. **Structure.** An AI Builder prompt, `TA Market fetch v1` (no tools, JSON output, `schemas/market-fetch.v1.json`),
   turns the reply into data points. Each has a metric, value, unit, currency, skill, location, source name, source
   URL, the source's date, and a verbatim quote from the reply. The flow validates it with Parse JSON.
3. **Save.** `TA - Build market brief` takes the newest Market fetch not yet checked, and adds the extracted JSON, the
   prompt version and the model to it. The fetch now holds:
   - the exact query and when it was fetched;
   - the agent's full reply;
   - the extracted JSON, and the prompt version and model.
4. **Verify.** A fourth Custom API, `ta_VerifyMarket` (kernel, unit-tested), checks each extracted data point
   against the agent's reply:
   - its quote appears in the reply (the resume quote verifier's normalisation);
   - its value appears among the numbers in the quote, allowing for formats such as `$134,000`, `134K` and `1.2M`;
   - its source URL appears in the reply;
   - its metric is known, and a pay figure has a currency.

   Only data points that pass become **Market data point** rows, linked to the fetch and to the requisition
   (parental). The fetch records how many were kept and dropped, and why.
5. **Brief.** `TA Market brief v2` writes findings from the verified data points only. Each finding cites one data
   point, which has its source link. Confidence is High only when two data points from different sources agree within
   10%; Medium for one source dated within the last 12 months; Low otherwise, or for a neighbouring location or level.
   If no data point survives verification, the flow stops and says so; it writes no brief.

The Market tab shows when the data was fetched, how many figures were kept and dropped, every data point with its
source link and date, and a **Refetch** button. A brief points to the fetch it was built from.

**The synthetic market dataset is removed:**
- step 5 and its loader;
- the CSV from `make synth`;
- the dataset rows in each environment, deleted only with the owner's say-so.

Market metric gains Average pay, Pay range low, Pay range high and Open roles: what web sources tend to quote.

## Rules that still hold, and what changes

- **Rule 8 holds and is stronger.** The outbound text is built in the flow from role, level, location and
  criterion names. It is no longer typed by a person, so no candidate data can be in it. It is stored on the fetch.
- **Rule 7 holds.** Every model call is an AI Builder prompt with a JSON schema, validated with Parse JSON. The
  research call is the Copilot Studio agent, not an AI Builder prompt. Its output is never used directly: it only
  becomes data through the fetch prompt and the kernel's verification.
- **Rule 5 holds.** Checking quotes and numbers is deterministic C# in the kernel, not a flow condition.
- **ADR 0002 is amended.** Web answers may now feed the brief, but only through this verified path. Answers in chat
  stay advisory and unsaved as before.
- **CLAUDE.md:** Market Intelligence, rule 8's last sentence, the Kernel section (four Custom APIs) and the "Not in
  phase 1" list are updated.

## Consequences

- **Briefs are no longer repeatable from the same inputs.** Web results change between runs. Each brief keeps its
  fetch (query, reply, extracted JSON, time), so what it was built from is on record.
- **Figures can be wrong even when verified.** Verification proves that a figure is what the agent's reply said its
  source said. It does not prove the source is right, and the agent could misquote a page. The screen shows each
  source link and date, and the brief stays advisory.
- **Cost.** Every fetch uses Copilot Credits (the agent) and AI Builder credits (two prompts).
- **Asked in Teams, not from a button.** The first design had the flow call the agent through the Copilot Studio
  connector ("Execute Agent and wait"). The first run on TA-Dev (2026-11-09) was refused: "This action doesn't
  support agents built with the GitHub Copilot harness", and the TA OS assistant is built on that harness. A second
  agent on the standard harness needs the classic Copilot Studio experience, which the trial tenant does not allow.
  So the research is started in one of two ways (amended 2026-11-09):
  - **Refetch in TA OS** (Requested action Fetch market data). A flow saves a Market fetch holding the research
    request, built in the flow. A Copilot Studio workflow, made by hand, sends it to the assistant through an agent
    node, which is Microsoft's supported way to call a GitHub Copilot harness agent from automation. The workflow
    writes the answer back. This needs Workflows in the tenant.
  - **Asking in Teams.** The assistant saves its answer through a tool.

  Either way, `TA - Auto build market brief` starts Build market brief when the answer arrives.
- **Setup.** The agent must be published, with web search on, and the two tools added to it with the instruction
  that says when to use them (`docs/build/05-teams-agent-cards.md`).
- **Deployment environment.** The tenant must allow web search for Copilot agents, as already noted in ADR 0002, and its owners
  must accept that role, level, location and skill names go to Bing.
- **Evals.** The synthetic eval for the brief is replaced by a manual check, recorded in `evals/results/`: one fetch
  per demo requisition, each kept data point opened at its source.
