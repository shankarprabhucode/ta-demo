TA OS: DEPLOY ON A LAPTOP (Windows or Mac) - the runbook
=======================================================

You need: this kit (ta-os-deploy-kit.zip, unzipped), Python 3.9 or later, internet, and an account that is
System Administrator on the target environment. About 45 minutes the first time. No repo, git or make.
Everything in the kit is synthetic (no real candidate data).

What gets deployed: one managed solution "TA OS" - tables, the decision kernel (plug-in and four Custom APIs),
32 flows, 11 AI Builder prompts (older versions kept beside the ones the flows use), the back-office app, the TA OS code app, and the TA OS assistant (Copilot Studio).
No data comes with it.


PART 1 - BEFORE THE DAY (ask the environment's admin; 09-environment-checklist.md has the reasons)
----------------------------------------------------------------------------------------------
[ ] 1. The environment exists, with Dataverse, and you know its URL: https://<org>.crm<n>.dynamics.com
       (Power Platform admin center > Manage > Environments > the environment > Environment URL)
[ ] 2. Your account is System Administrator on it.
[ ] 3. Connector policy allows Microsoft Dataverse, including the actions "Perform an unbound action" and
       "Perform a bound action"; Microsoft Teams; AI Builder; Copilot Studio; Office 365 Outlook (optional).
       A Developer environment in a company tenant is often put in an environment group with a strict policy:
       check that group too.
[ ] 4. Power Apps code apps ON: admin center > Environments > the environment > Settings > Product > Features
       > Power Apps code apps.
[ ] 5. Licences: whoever opens TA OS has Power Apps Premium (or per-app), the flow account included: the deploy
       associates every flow with the TA OS app, so no Power Automate Premium is needed. (A Developer environment
       does not ask for these from its owner; a Sandbox does.)
[ ] 6. AI Builder credits for the environment; Copilot Credits too if the assistant is to work.


PART 2 - THE LAPTOP (10 minutes)
--------------------------------
1. Power Platform CLI. Open Command Prompt (Windows) and run ONE of:
       winget install Microsoft.PowerAppsCLI
   or, with .NET 10 or later:
       dotnet tool install --global Microsoft.PowerApps.CLI.Tool
   Close and reopen Command Prompt, then check:   pac help
   (.NET 8 is too old for the dotnet tool route; the winget installer brings its own runtime.)
2. Python:   python --version    (3.9 or later; on a Mac use python3)
3. Unzip ta-os-deploy-kit.zip to a folder, e.g. C:\ta-os-kit, and open Command Prompt there:
       cd C:\ta-os-kit
4. Sign pac in to the environment (a browser opens; sign in with the System Administrator account):
       pac auth create --environment https://<org>.crm<n>.dynamics.com
       pac org who                  -> shows the environment name and id: check it is the right one


PART 3 - CONNECTIONS (5 minutes, in the browser, as the account the flows will run as)
--------------------------------------------------------------------------------------
make.powerautomate.com > top right, pick THE TARGET ENVIRONMENT > Connections > + New connection:
   [ ] Microsoft Dataverse         > Create
   [ ] Microsoft Teams             > Create
   [ ] Office 365 Outlook          > Create   (optional: only for applications arriving by email)
Create one of each. With two of the same kind the deploy stops and asks which (see Part 7).


PART 4 - DEPLOY (10-15 minutes)
-------------------------------
Windows:   deploy.cmd https://<org>.crm<n>.dynamics.com you@company.com
Mac:       ./deploy.sh https://<org>.crm<n>.dynamics.com you@company.com

What it prints, in order:
   environment     the URL and id                         (wrong one? stop: pac auth select)
   connection      ta_dataverse / ta_teams -> your connections; ta_outlook "none" is fine
   app link        ta_CodeAppUrl -> https://apps.powerapps.com/play/e/.../app/...
   importing       several minutes; then "importing again to set it" (the app's id is new here)
   (browser opens once: sign in again - this associates the flows with the app and turns them on)
   associated      TA flows with the TA OS app        (so your Power Apps Premium licence covers them)
   turned on       one line per flow
   stays off       a flow that cannot run, with Microsoft's reason
   flows           e.g. "26 on, 6 off"
   still by hand   the list for Part 5

Expected "stays off":
   TA - Inbox intake                 no Outlook connection (fine if email intake is not used)
   TA - Agent ... (5 flows)          "insufficient Copilot Studio capacity": Copilot Credits needed (Part 1, 6)
Anything else that stays off: read its reason. "MissingAdequateQuotaPolicy" = licence (Part 1, 5);
"ApiPolicyConnectorActionViolation" = connector policy (Part 1, 3). Fix, then turn the rest on:
       deploy.cmd https://<org>.crm<n>.dynamics.com you@company.com check
If that sign-in is blocked by the company, do it by hand for each flow:
   make.powerautomate.com > Solutions > TA OS > Cloud flows > the flow > Associated apps > Edit > TA OS > Save,
   then Turn on.


PART 5 - BY HAND AFTER THE DEPLOY (10 minutes)
----------------------------------------------
[ ] Open TA OS: the "app link" URL the deploy printed (also make.powerapps.com > Apps > TA OS > Play).
    "does not allow this operation for this Code app"  -> Part 1, 4, then wait 5 minutes.
    "You need a Power Apps license"                    -> Part 1, 5.
[ ] Share TA OS with the demo people (make.powerapps.com > Apps > TA OS > ... > Share) and make each a
    System Administrator on the environment (admin center > Environments > Settings > Users > the user >
    Manage security roles). Phase 1 has no access control by design.
[ ] The assistant (only with Copilot Credits): copilotstudio.microsoft.com > the environment > TA OS assistant
    > Settings: web search on > Channels > Microsoft Teams > Turn on > Publish.
[ ] Teams: cards arrive in each person's "Workflows" chat (the Flow bot).


PART 6 - CHECK IT WORKS (10 minutes)
------------------------------------
[ ] TA OS opens and shows an empty requisition list.
[ ] New requisition: title "AWS Connect Engineer", level Senior, a location, and paste the JD from
    docs\demo\demo-pack\1 - AWS Connect Engineer\  -> within a few minutes the criteria appear, and a criteria
    card arrives in Teams. Its "Open in TA OS" opens THIS environment's app.
[ ] Lock the criteria on the card -> the requisition's Activity tab shows Transition and Decision rows.
[ ] Add two resumes from the same demo-pack folder on the Candidates tab -> parsed and redacted by themselves.
[ ] Run matching -> Strong evidence / Mixed / Unclear, each verdict with a verified quote.
An Error row on a requisition's Activity tab names the step that failed.


PART 7 - IF SOMETHING GOES WRONG
--------------------------------
"pac ... not found"                 reopen Command Prompt after installing; check: pac help
"could not read the environment id" pac auth create --environment <url> again; pac auth list shows profiles
"2 ... connections"                 copy deploy\settings.template.json to my.json, put the right ConnectionId
                                    in it (make.powerautomate.com > Connections > the connection: the id is in
                                    the address bar), then:  python scripts\deploy.py --env-url <url>
                                    --account <you> --settings my.json
Import fails on a missing dependency the environment lacks AI Builder or Copilot Studio components: ask the
                                    admin to confirm both are available in it
Re-running                          safe: the same release imports again over itself
A newer release                     replace dist\TAOS_managed.zip in the kit (make release, make deploy-kit)
                                    and run deploy.cmd again: it upgrades in place
