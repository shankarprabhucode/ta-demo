# 00: A new TA OS environment, start to finish

Everything a person does once, in order, with the scripts in between. The scripts are in `provision/` and are safe to
rerun; when one stops, it says why and what to do. Built from what had to be fixed by hand on TA-Dev (2026-11-04).
On a Windows laptop, follow `00-new-environment-windows.md` for the laptop setup and commands.

## A. Before the scripts (admin, about 20 minutes)

1. **Create the environment** (Power Platform admin center > Manage > Environments > New): type **Sandbox** (or
   Production), with a Dataverse database, English, your region. Avoid **Developer**: about 750 flow runs a month,
   turned off after 30 idle days, and no Copilot Credits by default.
2. **Keep it out of the Default Environment Group** (Manage > Environment groups). That Microsoft-managed group carries
   an Advanced Connector Policy that blocks the Dataverse action flows use to call the kernel. If the environment was
   added to it, remove it with "Remove ACP" ticked.
3. **Allow the two Dataverse actions** in the environment's own policy: Security > Data and privacy > Advanced connector
   policies > **Environments** tab > the environment > Manage connectors > Microsoft Dataverse > Edit actions >
   **Perform an unbound action** and **Perform a bound action** On > Save (the allow list itself does not change).
4. **Capacity** (Licensing): allocate **AI Builder** credits and **Copilot Credits** to the environment (Licensing >
   Copilot Studio > Environments > the environment > Manage Copilot Credits). If the tenant pool is 0, start the
   Copilot Studio trial first (Microsoft 365 admin center > Billing > Purchase services).
5. **Connections**, signed in as the account the flows should run as: Power Automate (the new environment) >
   Connections > New connection > **Microsoft Dataverse** > Create; again for **Microsoft Teams**. The scripts find and
   assign them.
6. **On the Mac**: `brew install dotnet@8` (kernel build), `make setup` (Python tools). Keep
   `kernel/TA.Kernel.Plugins/TA.Kernel.Plugins.snk` if it exists; it is not in git.

## B. The scripts (about 30 minutes, mostly waiting)

```bash
make build-env ENV_URL=https://<org>.crm.dynamics.com ACCOUNT=you@tenant.onmicrosoft.com
```

Order: **0** pre-flight (changes nothing; every ACTION line is something from part A still missing) > 1 choices > 2
tables > 3 views and forms > 4 app > 6 prompts > **9** kernel > 7 button flows > **10** agent tools >
**11** card flows > 8 demo data. Add `DEMO=1` to the make line to bring the demo requisition to "ready to present"
(criteria locked with the flagged ones left out, brief acknowledged if web research was fetched first, two
candidates in Interview, kit published, scorecards), each seeded decision logged as demo data. Without it, those decisions are clicks for the presenter.

If a step stops: fix what it names, then `make build-env ... FROM=<step>`.

## C. After the scripts (by hand, about 20 minutes)

1. **App shell** (only if step 4 said it could not create the app): make.powerapps.com > Apps > New app > Model-driven,
   name `TA OS`, Save; rerun step 4.
2. **Check the file column**: open a Resume in the app; **Original file** should be under Application (step 3 places
   it). If it is missing, add it in the form designer (Resume > Forms > Information > + Table column) and Save and
   publish. The JD version form has no file column on purpose: the JD is pasted into Text.
3. **AI Builder**: open any prompt in AI Builder once and accept the trial or credit prompt if it asks.
4. **The agent** in Copilot Studio: `docs/build/05-teams-agent-cards.md` sections 3 and 3b (agent, two read-only tools,
   the New requisition topic, publish to Teams). Set the model to the default one; premium models use credits fast.
5. **Teams**: try a Website tab with the app URL (ADR 0002). Cards arrive in the Flow bot (Workflows) chat.
6. **Users**: set Hiring manager and Recruiter on the demo requisition to the demo accounts who should get the cards
   (empty means the requisition owner gets them).
7. **Demo user roles**: the POC has no access control (CLAUDE.md rule 6), so every demo account is a System
   Administrator on the environment. Power Platform admin center > Manage > Environments > the environment > Settings >
   Users + permissions > Users; for each demo account (recruiter, hiring manager, panel, TA lead, TA admin): select it >
   Manage security roles > tick **System Administrator** > Save. Without it a demo account opening the app gets
   "missing prvReadta_requisition privilege". A user appears in the list only after their first sign-in or after
   **Add user**.
8. **Code app**: build, push and share the TA OS code app and set the card link, `docs/build/07-code-app.md`.

## D. Check it works (10 minutes)

| Do | Expect |
|---|---|
| Run step 0 again | no ACTION lines |
| In the app, open REQ-1000 (or the new code) | status, JD v1, eight candidates |
| Pick Extract criteria | Last run says criteria vN; a criteria card arrives in Teams |
| Lock on the card | version Locked by you; Activity log Transition and Decision rows |
| Run matching | candidates spread over Strong evidence / Mixed / Unclear / Needs review; one evidence card each |
| Ask the agent "What is waiting on REQ-1000?" | a list of pending decisions with an Open in TA OS link |
| Agent: "new requisition", fill the form | "Created REQ-…", with you as hiring manager |
| Open the code app as the recruiter demo account | the requisition list loads; no privilege error |

Activity log rows of kind Error on the requisition explain any card or flow failure.
