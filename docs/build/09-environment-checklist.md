# TA OS: what the deployment environment's platform team needs to provide

TA OS is a Power Platform solution: Dataverse tables, Power Automate flows, AI Builder prompts, a Copilot Studio
agent in Teams, a model-driven app and a Power Apps code app. It holds synthetic data only in the test environment.
Deployment is one managed solution import (`docs/build/09-deploy.md`). Please confirm each line before the deploy.

| # | Item | Why TA OS needs it | Blocks the demo if missing |
|---|---|---|---|
| 1 | A **Sandbox** environment with a Dataverse database, English; region of your choice | All tables and flows live there | Yes |
| 2 | The deploying person is **System Administrator** on it | Solution import, plug-in registration | Yes |
| 3 | Connector policy allows **Microsoft Dataverse** including the actions **Perform an unbound action** and **Perform a bound action** | Flows call the decision kernel (Custom APIs) through these actions; nothing changes status without it | Yes |
| 4 | Connector policy allows **Microsoft Teams** | Decision cards and reminders in the Workflows (Flow bot) chat | Yes |
| 5 | Connector policy allows **AI Builder** and **AI Builder credits** allocated to the environment | Criteria extraction, matching, interview kit, market brief, resume reading | Yes |
| 6 | **Copilot Studio** allowed and **Copilot Credits** allocated | The TA OS assistant in Teams | For the assistant |
| 7 | **Web search** (generative answers with Bing) allowed for Copilot Studio agents | Live market data (ADR 0008): the agent researches pay and availability on the web; only role, level, location and skill names leave the tenant | For market data |
| 8 | **Power Apps code apps** allowed in the environment | The TA OS screens are a code app | Yes |
| 9 | A **Power Apps Premium** (or per-app) licence for each demo user | Dataverse tables and the code app are premium; without it the app stops at "You need a Power Apps license to use this app" (seen on 2026-11-20) | Yes |
| 9a | A **Power Automate Premium** licence for the account that owns the flows (line 13), **or** the environment linked to a **pay-as-you-go** billing plan | Every flow uses the premium Dataverse connector; in a Sandbox, without this, the import succeeds but 23 flows stay off ("MissingAdequateQuotaPolicy"); seen on 2026-11-20 | Yes |
| 9b | **Copilot Studio capacity** (Copilot Credits, or pay-as-you-go) allocated to the environment | The agent's five tool flows will not turn on without it ("insufficient Copilot Studio capacity") | For the assistant |
| 10 | **Office 365 Outlook** allowed, with its **Send an HTTP request** action, and the flow account has a licensed **Exchange Online** mailbox | Applications arriving by email into watched folders (ADR 0007); a test account without a real mailbox cannot create the connection | Only for email intake |
| 11 | Teams: the **Workflows** app (Flow bot) and **website tabs** allowed | Cards arrive there; TA OS can be pinned as a tab | Cards: yes |
| 12 | The demo users added to the environment with **System Administrator** | Phase 1 has no access control by design; roles arrive in phase 2 with their own decision record | Yes, unless phase-2 roles are brought forward |
| 13 | An account the flows run as (a named person or a service account) that can create the three connections | Flows act as that account | Yes |

Nothing else is deployed: no Azure resources (video interviews are a later slice), no SharePoint, no external APIs
beyond the web search in line 7.
