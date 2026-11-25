# TA OS: what the deployment environment's platform team needs to provide

TA OS is a Power Platform solution: Dataverse tables, Power Automate flows, AI Builder prompts, a Copilot Studio
agent in Teams, a model-driven app and a Power Apps code app. It holds synthetic data only in the test environment.
Deployment is one managed solution import (`docs/build/09-deploy.md`). Please confirm each line before the deploy.

Where to check: the **Power Platform admin center** (admin.powerplatform.microsoft.com, "PPAC" below), the
**Microsoft 365 admin center** (admin.microsoft.com, "M365") and the **Teams admin center** (admin.teams.microsoft.com).
Menu names move a little between releases.

**Shortcut.** Once the deploying person can sign in to the environment, run the read-only check (from the repo or the
deploy kit). It reports OK, NOTE or ACTION for lines 1, 3, 4, 5, 6 and 13; after the deploy, `make deploy ... CHECK=1`
checks that the flows are on and the app opens.

```bash
make preflight ENV_URL=https://<org>.crm.dynamics.com ACCOUNT=<their sign-in>
```

| # | Item | Why TA OS needs it | Blocks the demo if missing | How to check | OK when |
|---|---|---|---|---|---|
| 1 | A **Sandbox** environment with a Dataverse database, English; region of your choice | All tables and flows live there | Yes | PPAC → **Manage → Environments** → the environment | **Type** is Sandbox and an **Environment URL** (`https://<org>.crm….dynamics.com`) is shown |
| 2 | The deploying person is **System Administrator** on it | Solution import, plug-in registration | Yes | The environment → **Settings → Users + permissions → Users** → the person → **Manage security roles** | **System Administrator** is ticked |
| 3 | Connector policy allows **Microsoft Dataverse** including the actions **Perform an unbound action** and **Perform a bound action** | Flows call the decision kernel (Custom APIs) through these actions; nothing changes status without it | Yes | PPAC → **Security → Data and privacy → Data policies** (older: **Policies → Data policies**) → each policy covering the environment → Dataverse → **Configure connector → Connector actions**; also **Manage → Environment groups** | Dataverse is in **Business** and both actions are allowed; no Microsoft-managed environment group blocks them (this blocked the test environment's flows) |
| 4 | Connector policy allows **Microsoft Teams** | Decision cards and reminders in the Workflows (Flow bot) chat | Yes | Same data policies | **Microsoft Teams** is in **Business**, the same group as Dataverse |
| 5 | Connector policy allows **AI Builder** and **AI Builder credits** allocated to the environment | Criteria extraction, matching, interview kit, market brief, resume reading | Yes | Data policies, then PPAC → **Licensing → Capacity add-ons** (or **Resources → Capacity → Add-ons**) | AI Builder is in Business; credits are allocated to the environment, or the tenant's seeded credits are available |
| 6 | **Copilot Studio** allowed and **Copilot Credits** allocated | The TA OS assistant in Teams | For the assistant | PPAC → **Licensing → Copilot Studio → Manage capacity** (or the environment's **Copilot Credits**) | A non-zero number allocated; with zero the assistant answers "This environment is out of credits" |
| 7 | **Web search** (generative answers with Bing) allowed for Copilot Studio agents | Live market data (ADR 0008): the agent researches pay and availability on the web; only role, level, location and skill names leave the tenant | For market data | PPAC → **Copilot** (or the environment's **Settings → Product → Features**); M365 → **Copilot → Settings** for a tenant policy | Web search for agents is on for the environment |
| 8 | **Power Apps code apps** allowed in the environment | The TA OS screens are a code app | Yes | The environment → **Settings → Product → Features** | **Power Apps code apps** is **On** |
| 9 | A **Power Apps Premium** (or per-app) licence for each demo user | Dataverse tables and the code app are premium; without it the app stops at "You need a Power Apps license to use this app" (seen on 2026-11-20) | Yes | M365 → **Users → Active users** → each demo user → **Licenses and apps**; **Billing → Your products** for seats | **Power Apps Premium** (or per-app) is ticked for every demo user |
| 9a | A **Power Apps Premium** licence for the account that owns the flows (line 13; `make deploy` associates the flows with the TA OS app, so they run in its context), **or** **Power Automate Premium**, **or** the environment linked to a **pay-as-you-go** billing plan | Every flow uses the premium Dataverse connector; in a Sandbox, without one of these, the import succeeds but 23 flows stay off ("MissingAdequateQuotaPolicy"); seen on 2026-11-20 | Yes | M365 → the flow account → **Licenses and apps**; **or** PPAC → **Licensing → Pay-as-you-go plans** | Power Apps Premium or Power Automate Premium is ticked, **or** the plan's status is **Enabled** (*DisabledBySubscription* means its Azure subscription is disabled: reactivate it in the Azure portal) |
| 9b | **Copilot Studio capacity** (Copilot Credits, or pay-as-you-go) allocated to the environment | The agent's five tool flows will not turn on without it ("insufficient Copilot Studio capacity") | For the assistant | As line 6, or the plan in 9a | Credits allocated, or the plan **Enabled** with Copilot Studio on |
| 10 | **Office 365 Outlook** allowed, with its **Send an HTTP request** action, and the flow account has a licensed **Exchange Online** mailbox | Applications arriving by email into watched folders (ADR 0007); a test account without a real mailbox cannot create the connection | Only for email intake | Data policies for Office 365 Outlook; M365 → the flow account → **Licenses and apps** and the **Mail** tab | Outlook is in Business; **Exchange Online** is ticked and the account can open outlook.office.com |
| 11 | Teams: the **Workflows** app (Flow bot) and **website tabs** allowed | Cards arrive there; TA OS can be pinned as a tab | Cards: yes | Teams admin center → **Teams apps → Manage apps** → **Workflows**, then **Website**; **Permission policies** and **Setup policies** | Both are **Allowed** and no policy blocks them for the demo users |
| 12 | The demo users added to the environment with **System Administrator** | Phase 1 has no access control by design; roles arrive in phase 2 with their own decision record | Yes, unless phase-2 roles are brought forward | As line 2, for each demo user; **+ Add user** if one is missing | Every demo user is listed with **System Administrator** |
| 13 | An account the flows run as (a named person or a service account) that can create the three connections | Flows act as that account | Yes | That account signs in to make.powerapps.com → the environment → **Connections** | It can create the **Microsoft Dataverse**, **Microsoft Teams** and **Office 365 Outlook** connections, each **Connected** |

Nothing else is deployed: no Azure resources (video interviews are a later slice), no SharePoint, no external APIs
beyond the web search in line 7.
