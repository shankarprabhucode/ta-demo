# Build step 4: market brief from live web research (ADR 0008)

What it proves: the market brief is built from figures found on the public web. Each figure is checked against the
source text it came from before the brief can cite it, and the recruiter acknowledges the brief in Teams or the app.
Nothing about candidates is read or sent.

`make build-env` builds all of this. This page says what it builds, what to do once by hand, and how to test it.

## What runs

There are two ways to ask for fresh market data. Both end in the same checks.

**From TA OS (Refetch on the Market tab).** This is the Requested action **Fetch market data**.
1. `TA - Fetch market data` (step 7) builds the query from the requisition's role title and location and
   the names of the latest criteria version's must-haves. Nothing else goes out (rule 8). It saves a **Market fetch**
   whose Research request is `prompts/agent/market-research.v1.txt` with that query filled in.
2. A **Copilot Studio workflow** (below, made by hand) sees the new Market fetch. It sends the Research request to
   the TA OS assistant through an agent node, and writes the answer into Research text. A cloud flow cannot do this
   itself: the assistant runs on the GitHub Copilot harness, which only Copilot Studio workflows can call.

**From Teams.** A person asks the assistant `Fetch market data for REQ-1000`.
- It calls **TA - Agent market research request** (step 10), which builds the same query and returns the research
  message.
- It searches the web and answers in that format.
- It then calls **TA - Agent save market research**, which saves a Market fetch with the answer in Research text.

**Then, either way:**
1. `TA - Auto build market brief` (step 7) sees Research text arrive on a fetch not yet checked, and picks **Build
   market brief** on the requisition.
2. `TA - Build market brief` takes the newest fetch not yet checked:
   - The prompt `TA Market fetch v1` turns the reply into data points (`schemas/market-fetch.v1.json`).
   - The kernel's `ta_VerifyMarket` keeps only the figures whose quote, value and source link are all in the reply,
     as **Market data points**. It records how many it kept and dropped, and why.
   - The prompt `TA Market brief v2` writes the findings from the kept figures; each cites one figure.
   - If no figure survives, the run stops and says so on the requisition's Last run. If the reply held no figures at
     all, it quotes the start of the reply. No brief is written.

## Once per environment, by hand

1. **The assistant** (`docs/build/05-teams-agent-cards.md`, section 3), published with **Web search** on, plus
   section 3c: the two tools and the instructions that say when to use them. This is enough for the Teams way.
2. **The workflow**, for Refetch in TA OS, if Copilot Studio offers Workflows in the tenant:
   1. copilotstudio.microsoft.com, environment TA-Dev > **Workflows** > **New workflow**. Name `TA OS market research`.
   2. **Trigger**: Microsoft Dataverse **When a row is added, modified or deleted**. Change type **Added**, Table
      **Market fetches**, Scope **Organization**, Filter rows `ta_researchrequest ne null`.
   3. **Add a step** > **Agent** > **An existing agent** > **TA OS assistant**. Message: the trigger's **Research
      request**.
   4. **Add a step** > Microsoft Dataverse **Update a row**. Table **Market fetches**, Row ID: the trigger's **Market
      fetch** id. **Research text**: the agent step's response.
   5. Save and **Publish**, so it is turned on.

   Without the workflow, Refetch saves a Market fetch that waits with no answer, and the Market tab's **Or ask in
   Teams** is the way.

## Test

1. On a requisition with locked criteria, click **Refetch** on the Market tab (needs the workflow), or ask the TA OS
   assistant in Teams `Fetch market data for <code>`.
2. Within a few minutes, a new brief version shows **Fetched <time> from TA OS assistant (workflow, web search)** (or Teams) and how many
   figures were kept and dropped. **Why dropped** lists each dropped figure and the reason.
3. The **Figures** table lists each kept figure with its value, skill or location, source link, the source's own
   sentence and date. Open three source links: each page should say what the sentence says.
4. Each finding names its source and links to it. A finding whose number differs from its source is flagged.
5. Record the check in `evals/results/<date>.md`: the requisition, the time it was fetched, kept and dropped counts,
   and for each source you opened, whether it matched.

## The outbound guard

The flow reads only the Requisition (name, location) and Criterion names; the grade is not sent, and saves exactly what it sent on
the Market fetch (Query). It never lists Candidate, Application or Resume rows. Web search sends that query to Bing,
outside the tenant's compliance boundary (ADR 0002). That is why the query is built in the flow and never typed by a
person.
