# ADR 0023: Sample market data where web research is not available

Date: 2026-12-06. Status: accepted (owner's decision). Amends ADR 0008.

## Context

ADR 0008 grounds the market brief on live web research by the Copilot Studio agent and removed the synthetic dataset.
An environment without Copilot Studio (the company Sandbox, at the time of writing) therefore has no market brief at
all: Fetch market data asks, and nothing answers. The owner asked for the brief to work on synthetic data there.

## Decision

A setting, `ta_MarketDataSource`: **Web research** (the default, ADR 0008 unchanged) or **Sample data**.

On Sample data, `TA - Fetch market data` does not ask the agent. It runs a prompt, `TA Market sample v1`, on the same
query (role, location, must-have criterion names; rule 8 is unchanged) and saves the answer as the Market fetch's
research text. From there nothing differs: `TA Market fetch v1` structures it, `ta_VerifyMarket` checks every figure
against that text, `TA Market brief v2` writes the brief, and the recruiter acknowledges it.

The figures are invented by the prompt. They are plausible, not real, and are labelled so wherever they show:

- every sentence starts with "Sample" or "The sample", every source name starts with "Sample", and every link is on
  `sample.example`, a reserved domain that leads nowhere;
- the Market fetch's source reads "Sample data (AI-written, not real market figures)";
- the Market page, the Brief's market row and the brief's Teams card say "Sample data, not real market figures".

## Alternatives

- **A fixed table by seniority and country.** Predictable, but the same figures for every role at a level, and a table
  to maintain. Rejected for a demonstration that has to look right for any role.
- **A search API in place of the agent.** A real fix for environments without Copilot Studio; needs a paid service,
  a connector and a DLP review. Left for its own ADR.

## Consequences

- The kernel's verification still runs, but on Sample data it proves only that the brief quotes the sample text
  faithfully, not that a figure is true. The label carries that.
- Sample data is for demonstration. A hiring decision on pay must not rest on it; the brief stays advisory either way.
- One prompt and one setting more; no table, column, flow or connector.
- Switching the setting back to Web research changes the next fetch only; an earlier sample brief keeps its label.
