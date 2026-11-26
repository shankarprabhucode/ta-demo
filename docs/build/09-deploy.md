# Build step 9: deploy TA OS into another environment (the demo environment)

TA OS travels as one **managed solution**, `TAOS`: tables, choices, the kernel plugin and its six Custom APIs, every
flow, the eight AI Builder prompts, the model-driven back office, the TA OS code app, the TA OS assistant (Copilot
Studio agent) with its tools, and the `ta_CodeAppUrl` environment variable. No data travels: no requisitions,
candidates or test rows (CLAUDE.md rule 1).

The deploying laptop needs Python only (standard library) and a browser for one sign-in; no Power Platform CLI. The
`provision/` scripts are not used for a deploy; they build a development environment from scratch.

Proven on 2026-11-20 with release 1.0.1 in a new, empty Sandbox (TA-Test, tatest.crm3) in TA-Dev's tenant: import,
26 of 32 flows on, then the synthetic demo requisition end to end (criteria extracted and locked through the kernel,
8 candidates matched and triaged, interview kit built and published, scorecards). Found on the way and handled: the
flows stay off until the flow owner has Power Automate Premium (part A step 3); the code app arrives with a new id,
which `make deploy` reads and sets; a re-import does not turn flows on, so `make deploy` does. Off as expected there:
the five agent tools (the tenant had no Copilot Credits) and Inbox intake (no Outlook connection).

## A. The target's admin, once (send them `09-environment-checklist.md`)

1. A **Sandbox** environment with a Dataverse database, English. Not Developer (flow-run and idle limits).
2. Its connector policy allows Microsoft Dataverse with the actions **Perform an unbound action** and **Perform a bound
   action**, Microsoft Teams, Office 365 Outlook (with **Send an HTTP request**, used by the Inbox), AI Builder and
   Copilot Studio. If the environment is in an environment group with an Advanced Connector Policy, the two Dataverse
   actions must be allowed there.
3. Licences and capacity: the account that owns the flows has **Power Apps Premium** (`make deploy` associates every
   flow with the TA OS app, so they are in-context flows the owner's Power Apps licence covers), or **Power Automate
   Premium**, or the environment is on a **pay-as-you-go** plan: every flow uses the premium Dataverse connector, and in
   a Sandbox they stay off without one of these.
   **AI Builder credits** and **Copilot Credits** allocated to the environment (the agent's tool flows need the latter).
   Every person who opens TA OS needs **Power Apps Premium** (or per-app): in a Sandbox the app otherwise stops at "You
   need a Power Apps license to use this app" (a Developer environment like TA-Dev never asks).
4. **Power Apps code apps** on in the environment (admin center > Environments > the environment > Settings > Product >
   Features > Power Apps code apps). Off in a new environment; the TA OS app then says the environment "does not allow
   this operation for this Code app".
5. The deploying person is **System Administrator** on the environment.

## B. Deploy (about 15 minutes)

1. **Laptop**: Python 3.9 or later. Nothing to install or sign in beforehand: the deploy opens the browser once.
   (`make release` on the source side still uses `pac`.)
2. **Connections**, in the target, signed in as the account the flows run as: Power Automate > Connections > New
   connection: **Microsoft Dataverse**, **Microsoft Teams**, **Office 365 Outlook**.
3. **The release**: `dist/TAOS_managed.zip`, made from TA-Dev with `make release ENV_URL=<TA-Dev url> VERSION=1.0.N`
   (each release a higher N). Hand the zip over with the repo, or make it on the deploying laptop.
4. **Deploy**: `make deploy ENV_URL=https://<org>.crm<n>.dynamics.com ACCOUNT=<you@tenant>`
   - signs in once in the browser, as a System Administrator of the target who owns the connections
   - finds the three connections and fills the deployment settings (with two of a kind it stops and asks for a settings
     file: copy `deploy/settings.template.json`, put the connection ids in, pass `SETTINGS=<file>`)
   - sets `ta_CodeAppUrl` to the TA OS app in the target, so every Teams card links to the target's app
   - imports the managed solution, turns on plug-ins and flows, publishes
   - associates every TA flow with the TA OS code app (the Flow admin API call behind
     `Add-AdminFlowPowerAppContext`), then turns on every flow that can run; a flow that cannot run stays off and says
     why (licence, capacity, connection). If the tenant blocks the sign-in, import the zip by hand (Solutions > Import
     solution), then in Power Automate > Solutions > TA OS > each flow: Associated apps > Edit > TA OS, then Turn on
   - checks the code app is there, then lists what is left by hand
   - after fixing a licence or connection: `make deploy ... CHECK=1` turns the rest on without importing again
5. Run it again for a newer release; it upgrades in place.

## C. By hand after the deploy (about 15 minutes)

1. **Agent**: Copilot Studio > TA OS assistant > Settings > Generative AI: web search on (market data, ADR 0008);
   Channels > Microsoft Teams > Turn on, then Publish.
2. **People**: add the demo users to the environment and give each **System Administrator** (POC, no access control:
   CLAUDE.md rule 6); share the TA OS app with them (make.powerapps.com > Apps > TA OS > Share).
3. **Teams**: cards arrive in each person's Workflows (Flow bot) chat. Pin TA OS as a website tab if wanted.
4. **Inbox** (optional): add the mailbox folders to watch in TA OS > Inbox; the Outlook connection's account must be
   able to open them.

## D. Check it (10 minutes)

| Do | Expect |
|---|---|
| Open TA OS (the link `make deploy` printed) | the requisition list, empty |
| New requisition with a demo-pack JD (`docs/demo/demo-pack/`) | criteria extracted; a criteria card in Teams with **Open in TA OS** going to this environment |
| Lock on the card | Activity tab: Transition and Decision rows with your name |
| Add a demo-pack resume, Run matching | Strong evidence / Mixed / Unclear with verified quotes |
| Ask the assistant in Teams "What is waiting on REQ-…?" | the pending decisions, with a link to this environment |

An Error row on the requisition's Activity tab names the step that failed.

## What does not travel, and why

- **Connections**: they belong to a person in a tenant; part B step 2.
- **The agent's Teams channel and its web search setting**: per environment; part C step 1.
- **Demo data**: synthetic, generated per environment if wanted (`provision/08_demo_data.py`); never TA-Dev's rows.
- **Users and roles**: part C step 2.
- **Watchlists and the standard screening questions**: reference data, so rows, not solution parts. Add them in the
  app under Settings; Screening questions offers the suggested list in one click while the list is empty.
