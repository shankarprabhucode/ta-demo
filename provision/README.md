# Provision: build the TA OS environment from the repo

Twelve scripts that build the whole proof of concept in any Dataverse environment over the Web API. No pac CLI, no
secrets: sign-in is the browser, the tokens stay in memory. Every script is idempotent, so rerun after a failure.
For a new environment follow **`docs/build/00-new-environment.md`**: what an admin does first, the one command, and
what is left by hand.

```bash
make build-env ENV_URL=https://<org>.crm.dynamics.com ACCOUNT=you@tenant.onmicrosoft.com [DEMO=1] [FROM=<step>]
```

or one step at a time:

```bash
python3 provision/02_tables.py --env-url https://<org>.crm.dynamics.com
```

Find the environment URL in the Power Platform admin center (Environments > the environment > Environment URL) or in
make.powerapps.com under the gear icon > Session details > Instance url.

| Step | Script | Creates | Source of truth | Needs by hand first |
|---|---|---|---|---|
| | `dv.py` | shared sign-in, Web API client, choices, naming | `data-model/naming.md` | |
| | `model.py` | every table and column | `data-model/tables.md` | |
| 0 | `00_preflight.py` | nothing: reads the environment (type, group, connector policy hint), connections, AI Builder, .NET SDK | | prints ACTION lines for what an admin must do |
| 1 | `01_choices.py` | publisher, solution, 18 global choices | `dv.CHOICES` | |
| 2 | `02_tables.py` | 23 tables, columns, relationships, the Application, Hiring team, Inbox message and Video answer alternate keys | `model.TABLES`, `model.KEYS` | |
| 3 | `03_views_forms.py` | default view and main form per table, Case file subgrids | `FORMS`, `VIEWS`, `SUBGRIDS` | file columns on two forms |
| 4 | `04_app.py` | navigation and tables of the model-driven app | `NAV` | the empty app, if the API refuses to create it |
| 5 | (removed) | The synthetic market dataset went with ADR 0008: market data now comes from live web research when Build market brief runs | | |
| 6 | `06_prompts.py` | 6 AI Builder prompts, published, JSON output from `schemas/` | `prompts/*.v1.md` | |
| 9 | `09_kernel.py` | kernel plugin assembly (signed) and the Custom APIs `ta_Redact`, `ta_Screen`, `ta_Transition`; runs before step 7 | `kernel/` | the .NET 8 SDK on the machine (`brew install dotnet@8`) |
| 7 | `07_flows.py` | 11 button flows and the Dataverse connection reference (assigned automatically) | `flows/README.md` | a Microsoft Dataverse connection; the connector policy allowing "Perform an unbound action" |
| 10 | `10_agent.py` | 5 agent tools as Copilot Studio flows: requisition summary, pending decisions, create requisition, market research request, save market research (ADR 0008) | `cards/new-requisition.json` | the agent itself, by hand (`docs/build/05-teams-agent-cards.md`) |
| 11 | `11_cards.py` | 6 card flows, the daily reminders, 7 app flows (one, the assistant answer, runs a prompt from step 6), the Teams connection reference (assigned automatically) and the `ta_CodeAppUrl` environment variable | `cards/*.json` | a Microsoft Teams connection; the code app pushed (`docs/build/07-code-app.md`) for the candidate card to open it |
| 12 | `12_inbox.py` | Inbox intake (ADR 0007): `TA - Inbox intake` (every 5 minutes) and `TA - Inbox import`, and the Outlook connection reference `ta_outlook` (assigned automatically) | `docs/adr/0007-inbox-intake.md` | an Office 365 Outlook connection, signed in as the intake account |
| 13 | `13_solution.py` | the solution ready to export: the TA OS assistant (agent) in, this environment's `ta_CodeAppUrl` value, retired flows and unused connection references out | `docs/build/09-deploy.md` | the agent built (docs/build/05) |
| 8 | `08_demo_data.py` | demo requisition (opened by `ta_Transition`), JD v1, candidates and their applications with resumes; after matching and a kit, two candidates in Interview and synthetic scorecards. `--demo-state` also runs the AI buttons and seeds the decisions in between (logged as demo data) | `evals/synthetic/output` | without `--demo-state`: the clicks, then rerun step 8 for scorecards |
| | `build_env.py` | runs 0-6, 9, 7, 10, 11, 12, 8 in order, skips what needs a hand first, prints what is left | | |

## What a person does once per environment

All of it, in order, is in `docs/build/00-new-environment.md`: before the scripts (environment type, out of the
Default Environment Group, the two Dataverse actions allowed, AI Builder and Copilot Credits, a Dataverse and a Teams
connection, the .NET SDK) and after them (app shell if step 4 asks, file columns on two forms, the agent and its topic,
Teams). Step 0 checks the first half and prints what is missing.

Steps 6 and 7 write the JSON that AI Builder and the flow designer write themselves (prompt configuration, the
`aibuilderpredict_customprompt` and `aibuilderpredict_textrecognition` cards). Microsoft does not document it; the
shapes come from exported Microsoft sample solutions and public deploy scripts. `--dump "<name>"` on either script
prints what is in the environment when something needs adjusting.

## Deliberate shortcuts in the generated flows (POC)

- Card comments are optional, except the reason for moving a candidate or recording an outcome: a required box on the card, checked again by the flow. Cards are not reposted.
- A Status or Queue edited directly in the app bypasses `ta_Transition`; decisions made on cards do not (ADR 0002).
- Demo resumes are seeded already parsed and redacted from the synthetic manifest (`Redaction version = seed-manifest`);
  resumes parsed by the flow are redacted by `ta_Redact` (`Redaction version = kernel-…`).

Step 9 makes the strong-name key `kernel/TA.Kernel.Plugins/TA.Kernel.Plugins.snk` on its first run. It is git-ignored;
keep it, because Dataverse updates the assembly in place only while the key stays the same.

## Migrations for an environment built earlier

`provision/migrations/` holds one-off scripts for an environment built before a data model change. New environments
never need them. `0005_candidate.py` (ADR 0005) removes the old one-requisition Candidate table, which the person table
reuses the name of, and its candidate-side rows; then `make build-env ... FROM=2` rebuilds. It has `--dry-run`.

## Moving to another tenant

Run the same scripts against the new URL, or export the `TA OS` solution from a built environment and import it; the
solution carries tables, choices, views, forms, app, prompts and flows but not data, so run steps 5 and 8 afterwards.
