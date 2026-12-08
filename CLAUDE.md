# CLAUDE.md — Recruitment Agents MVP (TA OS, phase 1)

This file is read at the start of every Claude Code session. Keep it current.
It describes **phase 1 only**. Do not add components that are not listed here; propose them instead.

## What we are building

Four cooperating AI agents that help a talent-acquisition team, delivered inside Microsoft Teams and independent of any ATS:

1. **JD Optimization** — takes an existing job description, extracts testable criteria (must-have / nice-to-have, each with a definition, evidence rule and source line), flags problem criteria, and suggests an optimized, compliant JD.
2. **Market Intelligence** — advisory market brief for a role (talent availability, pay guidance, scarce skill combinations), every finding sourced and labelled with confidence. It is grounded on live web research (ADR 0008): the TA OS agent searches the web, a prompt structures the reply, the kernel verifies every figure against it, and the verified figures are saved with their source links and fetch time. Where the agent cannot run, a setting (`ta_MarketDataSource` = Sample data) has a prompt write illustrative figures instead, labelled "Sample data, not real market figures" wherever they show (ADR 0023).
3. **Screening** — parses resumes, redacts personal data, checks each locked criterion with a verbatim resume quote, verifies quotes in code, and sorts candidates into review queues. This runs by itself when a resume is parsed and when criteria are locked, by a setting, `ta_AutoMatch`, default Yes (ADR 0022); Run AI match on the pipeline is a person's re-run. The recruiter then screens each candidate: standard and role questions, with the answers kept on the application, and a move to Interview or Hold with a reason (ADR 0014, 0016). Every resume is also checked in code against the TA team's employer and university watchlists; a hit is flagged on the candidate for a person to clear or confirm (ADR 0012). On entry, a candidate is also matched against the other open requisitions; the matches are verified suggestions a recruiter acts on (ADR 0013). No scores, no rejections.
4. **Interviews** — once the recruiter moves a candidate to Interview, an interview is scheduled with a date, a time and an interviewer on the requisition's one interview round (ADR 0011, ADR 0016); the interviewer gets the form in Teams and recommends Move ahead, Hold or Reject (shown as Proceed, Hold, Do not proceed) with written feedback, shown side by side (ADR 0015). There is no interview kit for interviewers: the AI-drafted questions and rubrics are no longer built or shown (ADR 0015). The hiring manager records the outcome with a reason.

People make every decision except, by a setting, the first criteria lock (ADR 0020). Agents propose; humans approve.

The purpose of phase 1 is a working, demonstrable proof of concept: one requisition taken end to end through all four agents, with every artifact versioned and every decision logged. It is deliberately small: one environment, one solution, no access control, the fewest tables, flows and cards that show the loop. The TA team builds and owns the low-code parts; developers own the kernel and the code app.

## Architecture (do not change without an ADR)

Built on Microsoft Power Platform in the TA team's existing environment. Azure is used for two things only: billing (on TA-Dev the agent's Copilot Credits are billed pay-as-you-go to an Azure subscription through a Power Platform billing plan, ADR 0002) and one-way video interviews (ADR 0003: a Static Web App, a Function App, one Storage account and Application Insights, built in slices). Nothing else goes to Azure without an ADR.

- **Screens:** one React code app, `TA OS` (React, TypeScript, Fluent UI 2 on `@microsoft/power-apps`), in the `TA OS` solution and opened in the browser from Teams links (ADR 0002, ADR 0004). People see the product as **GTAOS** (since 1.0.23): the app's name, its screens, the Teams cards and the assistant's wording say GTAOS, and the top bar's button is **Ask GTAOS**; the solution (`TAOS`, shown as TA OS), the `ta_` prefix, the flow, prompt and connection names, the repo and these docs keep TA OS. It reads Dataverse through generated services and makes every decision through the kernel's Custom APIs; it never writes status or queue. It is built to the simple design (ADR 0017): the top bar has **Today** (the viewer's decisions and scorecards, candidates to screen, what waits on others, this week's interviews), **Requisitions**, **Candidates**, **Inbox** and **Settings** (Watchlists, Screening questions, Connections); a requisition has **Brief** ("Brief setup": the job description, criteria, market research and pipeline as four rows, the one that needs someone open), **Candidates** (the pipeline: New, Recruiter screen, Interview, Outcome, over the existing queues) and **Activity**; a candidate opens on a six-step journey whose steps open task pages (watchlist match, AI evidence, recruiter screen, interview form, outcome). Design tokens live in `apps/ta-os/src/tokens.ts`. The person's Outlook calendar is read only. While the assistant cannot be published to Teams in an environment, the top bar also has **Ask GTAOS**, which opens **Assistant**, an in-app chat panel: an AI Builder prompt (`TA Assistant answer v4`, called through the flow `TA - App assistant answer`) answers questions about open requisitions from facts the app sends with people as tokens; it never answers a market question, never ranks candidates, decides nothing, and falls back to fixed rules when the prompt cannot run; on a person's click it can open a new requisition from a draft and start market research (ADR 0019); one switch, `IN_APP_ASSISTANT`, removes it (ADR 0018). The requisition's first steps run by themselves between decisions (ADR 0019): job description read, criteria extracted, market research asked for, brief built; the Brief, the Requisitions list, Today and the chat show where that chain is. Personal tasks (`ta_task`), the rounds editor and the legacy scorecard grid are no longer in the app; their data stays. The model-driven app over the case file tables stays as the back office (admin, troubleshooting, resume upload). Entra single sign-on comes from Power Apps.
- **Chat:** one Copilot Studio agent published to Teams. It answers questions about a requisition, lists pending decisions, and starts a requisition from the New requisition form (ADR 0002). It may use web search for labour-market questions only, never with candidate data. Answers in chat stay advisory; when asked to fetch market data for a requisition, it saves its web research through a tool, and only figures the kernel verifies feed the market brief (ADR 0008). Its actions call Power Automate flows; it never writes Dataverse directly and holds no logic.
- **Cards:** Adaptive Cards posted by Power Automate ("post a card and wait for a response") for five decisions: criteria lock, market brief acknowledgement, application queue move, kit publish, outcome; kit publish goes to the recruiter; and a sixth, the interview feedback (recommendation and feedback), filled in on the card by each interviewer (ADR 0009, ADR 0011, ADR 0015). JD approval, interview planning and the side-by-side view are app pages. One card per decision, addressed to one role, carrying the requisition id and artifact version in its action payload. Cards update in place after the action.
- **Case file:** Dataverse tables in one solution, `TA OS`. A candidate is the person (`ta_candidate`, a code, no personal data) and an application is one candidate on one requisition (`ta_application`); everything screened, interviewed or decided belongs to the application (ADR 0005). A requisition has one primary hiring manager and one primary recruiter, who get its cards and reminders, and an optional hiring team of further hiring managers, recruiters and coordinators (`ta_hiringteammember`, ADR 0006). Applications can also arrive by email: recruiters choose any folders in their own or shared mailboxes (`ta_inboxsource`), a scheduled flow reads them into `ta_inboxmessage` and adds the candidate, application and resume (ADR 0007). Every artifact is versioned (criteria v1, v2…) as new rows, never edited after lock. Shortlisted applications can take a one-way video interview (`ta_videointerview`, `ta_videoanswer`, ADR 0003), written only by the interview API. Interview levels (`ta_interviewlevel`) and interviews (`ta_interview`, one per application per level, with an interviewer, a date and the feedback) are planned by the recruiter (ADR 0011). A Recruiter screen level's questions are Kit question rows of kind Screening, copied from the TA team's standard list in `ta_screeningquestion` (reference data, no requisition lookup, written only by the code app's Screening questions page); the recruiter's answers live in `ta_screeninganswer`, one per question per screen (ADR 0014). The employer and university watchlists live in `ta_watchlistentry` (ADR 0012): reference data with no requisition lookup, written only by the code app's Watchlist page; the kernel writes the check result and the decision on the candidate (ADR 0013). Matches of a candidate against other open requisitions live in `ta_requisitionmatch` (ADR 0013), parental to the suggested requisition. Personal tasks live in `ta_task` (ADR 0010): written by the code app, never a decision, with a parental Requisition lookup when tied to one. Each artifact table is written by exactly one agent's flows. Downstream rows carry a lookup to the exact upstream version they were built from.
- **Kernel:** one C# Dataverse plugin assembly exposing six Custom APIs: `ta_Redact` (redaction of parsed resume text, then the watchlist check), `ta_Screen` (quote verification then triage), `ta_Transition` (status, queue and video interview status changes; on a recruiter screen's SubmitFeedback it checks the screening form, ADR 0014), `ta_VerifyMarket` (checks each web market figure against the agent's reply, ADR 0008), `ta_CheckWatchlist` (checks a candidate's resume against the employer and university watchlists and records a person's decision on a hit, ADR 0012, 0013) and `ta_VerifyFit` (verifies and sorts a candidate's match against an open requisition, ADR 0013). The interview API references the same pure library for `Proctoring` (ADR 0003). All deterministic logic lives here, in a pure class library with no Dataverse dependency, wrapped by thin plugin classes. Flows call the Custom APIs; nothing else implements these rules.
- **Supervisor:** a status column on Requisition plus one Activity log table. Every status change goes through `ta_Transition`, which checks the allowed transitions (a table in kernel code), writes the status and the log row in one call. One daily flow posts reminders for pending decisions.
- **Events:** Dataverse row triggers ("row added or modified") fire one flow per consumer. Each trigger has a column filter so a flow fires once per event. Flow retry policy handles transient failure; a run that still fails writes an Activity log row of kind Error, shown on the requisition in the app. Trigger payloads carry identifiers and versions, never text.
- **AI:** AI Builder custom prompts with JSON output for extraction, flagging, JD rewrite, market brief, evidence matching, questions and probes. AI Builder document processing for resume parsing. Prompt outputs are validated in the calling flow with Parse JSON against the schema in `schemas/`. The evidence-matching prompt has no actions or tools.
- **Identity and access:** Entra single sign-on from Teams. In the POC every demo user is a system administrator on the environment. No security roles, business units, teams or column security. The role names (hiring manager, recruiter, panel, TA lead) are labels in the demo script, not permissions. Access control is phase 2 and needs an ADR.
- **Storage:** original resumes in a Dataverse file column; redacted text in a separate column, which is the only text any prompt reads. JD versions and published JDs live in Dataverse and are exported from the app.
- **ALM:** solutions exported with the Power Platform CLI and unpacked into the repo as source. GitHub Actions builds and tests the kernel, runs the solution checker, and validates schemas. Deployment to the TA environment is manual import in phase 1.
- **Telemetry:** flow run history and Dataverse auditing on every case-file table. Every row written by an agent carries `ta_correlationid`.
- **Environment:** the TA team's existing Power Platform environment (Power Apps, Dataverse, Copilot Studio, AI Builder). Launch environment to be confirmed.

Not in phase 1 (do not add without an ADR): security roles, business units, column security, idempotency ledgers, dead-letter tables, any Azure resource beyond ADR 0003's, Azure AI Speech, Azure Face, Presidio, Document Intelligence, Service Bus, AI Search, SharePoint, market data feeds other than ADR 0008's web research and ADR 0023's labelled sample data, org-chart sync, ATS adapters, automated eval pipeline.

## Repository layout

```
apps/
  ta-os/            React code app for the TA team's screens (ADR 0004)
  video-interview/  interview site: candidate and staff pages (ADR 0003, slice C)
  video-interview-api/ Azure Functions API and Bicep infrastructure (ADR 0003, slice B)
solutions/
  ta_os/            the one solution as unpacked source (pac solution unpack): tables, choices, env variables, Custom APIs, flows, prompts, app, Copilot Studio agent
kernel/
  TA.Kernel/        pure logic: Redact, VerifyQuotes, Triage, Transition, Proctoring, MarketVerifier, Watchlist, ScreeningForm
  TA.Kernel.Plugins/ Custom API plugin wrappers (framework Dataverse requires)
  TA.Kernel.Tests/  xUnit tests, redaction recall test against synthetic set
data-model/         table definitions, ERD, allowed transitions
prompts/            versioned copies of AI Builder prompts: <agent>/<name>.v<N>.md
schemas/            JSON schemas for every prompt output and every card action payload
cards/              Adaptive Card JSON templates, one per decision
flows/              design doc per flow: trigger, consumer, idempotency key, retries
evals/              synthetic generator (Python), datasets, thresholds.yaml, results/<date>.md
docs/adr/           architecture decision records
docs/demo/          demo script and presenter notes
.github/workflows   kernel build + test, solution checker, schema validation
```

## Non-negotiable rules

1. **No real personal data, ever.** Use only synthetic resumes and JDs generated by `evals/synthetic/`. Never paste, fetch or load real candidate or employee data into any environment. Never put real names, emails or phone numbers in fixtures or test rows.
2. **No secrets in code or solutions.** Use environment variables and connection references. No keys, connection strings or credentials in flows, plugins or the repo.
3. **Humans decide.** No flow, prompt or plugin may reject a candidate, send an offer, or change a locked criterion without a recorded human action. One exception, by the owner's decision (ADR 0020): while the setting `ta_AutoLockCriteria` is Yes (the default), the extraction flow locks the criteria it drafted, leaving out everything the AI flagged, and the lock is recorded as automatic with no person named; a person reopens them to change anything. Nothing else is decided without a person.
4. **Evidence, not scores.** Screening outputs `met | partly_met | unclear` plus a verbatim quote. A quote that fails verification in `ta_Screen` is downgraded to `unclear`. Never produce numeric candidate scores or rankings. Interviewers give a recommendation (Move ahead, Hold, Reject) with written feedback per interview; it is a recommendation, never a decision. Recommendations are never counted, totalled, averaged or ranked, across interviews or candidates (ADR 0015). Recruiter screening answers are facts, never scores: nothing sorts, ranks or filters candidates by them, and no prompt reads them (ADR 0014). A candidate's **fit summary** (ADR 0021) adds the evidence up in words (the kernel's band, counts of verdicts, what is left to check) and is not a score: no number, grade, order or advice.
5. **Deterministic where it matters.** Redaction, quote verification, triage, watchlist matching and state transitions are C# in the kernel, fully unit-tested — never a prompt, a Power Fx expression or a flow condition.
6. **Access control is out of scope for the POC.** Every table holding requisition data has a parental Requisition lookup so a case file deletes as one unit. Candidate holds no requisition data and has none. Security roles, teams and column security arrive together in phase 2 with an ADR; do not add them piecemeal.
7. **Every model call** is an AI Builder prompt with a JSON output schema; the prompt name carries its version; the flow validates the output with Parse JSON and records `prompt_version` and `model` on the result row; resume/JD text is passed as an input parameter inside a clearly delimited block. The evidence-matching prompt has no tools.
8. **Market Intelligence** never sends candidate or employee data outbound; the market flow builds its query from the requisition's role, location and criterion names only (the grade stays out), never reads a candidate or resume table, and stores the exact query on its market fetch. The query is built in the flow, never typed by a person, and only verified figures reach the brief (ADR 0008). Sample data (ADR 0023) is built from the same query, is verified against its own text only, and is labelled as not real.
9. **Interviewers give every rating and every piece of feedback.** The interview agent never rates, summarizes into a verdict, or analyses the content of transcripts, audio or video. The only automated processing of a video interview is light proctoring events (tab switches, full screen, displays, face count), turned into flags in the kernel; flags inform a reviewer and never reject, rank or score (ADR 0003).
10. **Status and queue changes only through `ta_Transition`**, each with an audit row. No flow, app or API sets the requisition status, application queue, video interview status or interview status column directly.

## Conventions

- Dataverse: publisher prefix `ta_`. Tables, columns, flows and prompts are named in `data-model/naming.md`. Every editable table keeps Dataverse's row version; flows compare the version they read with the one the card or screen carried and refuse stale writes.
- Users are referenced by Dataverse system user, which maps to the Entra object ID, never by email.
- Kernel: C#, nullable enabled, analyzers on, xUnit. Pure logic in `TA.Kernel` has no reference to Dataverse SDKs. Plugins are thin wrappers that map Custom API parameters to kernel calls.
- Code app: React, TypeScript strict, Fluent UI React v9, ESLint, Vitest. Reads use generated Dataverse services with `select`; every decision calls a Custom API, never a table update of status or queue. No numeric scores or rankings on any screen.
- Prompts: never edit a released AI Builder prompt; create `<name> v<N+1>`, save a copy under `prompts/`, and update the flow to call it.
- Schemas: every prompt output and card action payload has a JSON schema in `schemas/`; the flow's Parse JSON step uses that schema verbatim.
- Cards: templates in `cards/` with placeholders; action payload always includes `reqId`, `artifact`, `version`, `action`.
- Flows: one trigger, one consumer, one idempotency key, documented in `flows/`. Flows run under the recruiter demo account in the POC.
- Synthetic data: Python 3.11, `ruff`, fixed seed, planted personal data recorded in a manifest for the recall test.
- Commits: small, one task per commit, message starts with the Developer WBS ID, e.g. `3.4.2: ta_Transition custom API`.

## How to work in this repo

- **Plan first.** For any task larger than a single flow or function, write a short plan (solutions, tables, flows, kernel files, tests, risks) and wait for approval before editing.
- **Tests first** for everything in the kernel.
- **Verify before claiming done:** run `make check` (kernel build and tests, solution checker, schema validation, ruff on evals, code app lint, type check and tests). For prompt changes, run the synthetic eval set in the environment and record the result in `evals/results/`. Report the actual output, including failures.
- **Stay in scope.** Don't add agents, tables, premium connectors or licences not in the current task. Propose them instead.
- **Ask before** changing architecture, adding a connector that needs a DLP exception, adding access control, or deleting tables or data.
- When unsure about a Dataverse, Power Automate, AI Builder or Copilot Studio detail, check the current Microsoft docs rather than guessing; note the doc URL in the PR description.

## Commands

```
make setup          # dotnet SDK check, pac CLI check, Python venv for evals, pre-commit
make preflight      # read-only checks of an environment before a build (ENV_URL=..., ACCOUNT=...)
make build-env      # build an environment end to end: ENV_URL=... ACCOUNT=... [DEMO=1] [FROM=<step>]; see docs/build/00-new-environment.md
make check          # kernel build + tests, solution checker, schema validation, ruff, code app checks
make kernel-test    # xUnit incl. redaction recall against synthetic manifest
make solution-pull  # export solutions from the TA environment and unpack into solutions/
make solution-push  # pack and import solutions into the TA environment
make release        # managed TAOS zip from the source environment into dist/: ENV_URL=... [VERSION=1.0.N]
make deploy         # import the release into another environment, flows on, checks: ENV_URL=... ACCOUNT=... [CHECK=1]; docs/build/09-deploy.md
make deploy-kit     # dist/ta-os-deploy-kit.zip: release + deploy.cmd + runbook, for a laptop without the repo (docs/build/10-deploy-on-a-laptop.md)
make synth          # generate synthetic JDs and resumes
make evals          # print the manual eval checklist and open the results template
```

(If a command doesn't exist yet, creating it is part of the first sprint.)

## Definition of done (every task)

- Code or solution reviewed; `make check` passes; kernel coverage held or improved
- New tables and screens walked through once with the demo accounts
- Flows carry `ta_correlationid`; failures visible in flow run history and the Activity log
- Prompts and schemas versioned; synthetic eval run recorded if prompt behaviour changed
- Solution imported into the TA environment; `data-model/`, `flows/` or `cards/` docs updated
- No secrets; no real personal data
