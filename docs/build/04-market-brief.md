# Build step 4: market brief from live web research (ADR 0008)

What it proves: the market brief is built from figures found on the public web. Each figure is checked against the
source text it came from before the brief can cite it, and the recruiter acknowledges the brief in Teams or the app.
Nothing about candidates is read or sent.

`make build-env` builds all of this. This page says what it builds, what to do once by hand, and how to test it.

## What runs

1. A person asks the **TA OS assistant** in Teams: `Fetch market data for REQ-1000`. **Refetch** on the Market tab
   shows that message, with Copy. A cloud flow cannot call this agent, because it is on the GitHub Copilot harness.
2. The assistant calls **TA - Agent market research request** (step 10). That tool builds the query from the
   requisition's role title, level and location and the names of the latest criteria version's must-haves. Nothing
   else goes out (rule 8). It returns `prompts/agent/market-research.v1.txt` with that query filled in.
3. The assistant searches the web and answers with one line per figure: the source's sentence, its name, URL and
   date. It then calls **TA - Agent save market research**. That tool saves a **Market fetch** row (the query,
   rebuilt in the flow; the reply; the time) and picks **Build market brief** on the requisition.
4. `TA - Build market brief` (step 7) takes the newest fetch not yet checked:
   - The prompt `TA Market fetch v1` turns the reply into data points (`schemas/market-fetch.v1.json`).
   - The kernel's `ta_VerifyMarket` keeps only the figures whose quote, value and source link are all in the reply,
     as **Market data points**. It records how many it kept and dropped, and why.
   - The prompt `TA Market brief v2` writes the findings from the kept figures; each cites one figure.
   - If no figure survives, the run stops and says so on the requisition's Last run. If the reply held no figures at
     all, it quotes the start of the reply. No brief is written.

   Picked on Overview with no new research saved, it stops and says to ask the assistant in Teams.

## Once per environment, by hand

The assistant (`docs/build/05-teams-agent-cards.md`, section 3), published with **Web search** on, plus section 3c:
the two tools and the paragraph of instructions that says when to use them.

## Test

1. On a requisition with locked criteria, ask the TA OS assistant in Teams `Fetch market data for <code>` (the
   Market tab's **Refetch** shows the message).
2. Within a few minutes, a new brief version shows **Fetched <time> from TA OS assistant (Teams, web search)** and how many
   figures were kept and dropped. **Why dropped** lists each dropped figure and the reason.
3. The **Figures** table lists each kept figure with its value, skill or location, source link, the source's own
   sentence and date. Open three source links: each page should say what the sentence says.
4. Each finding names its source and links to it. A finding whose number differs from its source is flagged.
5. Record the check in `evals/results/<date>.md`: the requisition, the time it was fetched, kept and dropped counts,
   and for each source you opened, whether it matched.

## The outbound guard

The flow reads only the Requisition (name, level, location) and Criterion names, and saves exactly what it sent on
the Market fetch (Query). It never lists Candidate, Application or Resume rows. Web search sends that query to Bing,
outside the tenant's compliance boundary (ADR 0002). That is why the query is built in the flow and never typed by a
person.
