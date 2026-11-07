# Build step 7: the TA OS code app

The TA team's screens are a React code app in `apps/ta-os/` (ADR 0004). The model-driven app stays as the back office.

- **Landing page** (no `reqId`): a left navigation with Dashboard, Inbox and Requisitions (`?page=` picks one).
- **Dashboard** (opens first), top to bottom:
  - A scope line (open requisitions; decisions waiting on people and the oldest age) with the My requisitions switch
    (recruiter or hiring manager), then one filter bar: recruiter, hiring manager, location, level and opened period. A
    filter that is set is drawn in the brand colour; the last filter is remembered in the browser only.
  - Counts: candidates in screening and in interview, decisions waiting on people and pending scorecards, each with its
    oldest age in days, and outcomes recorded (Proceed, Hold, Close). Decisions waiting turns amber when one has waited
    over 3 days; amber is used only for that.
  - Needs attention: a work queue of the decisions waiting, oldest first (up to 10), with tabs for all, hiring managers
    and recruiters; over 3 days is marked; a row opens the page where the decision is made.
  - Beside it, Pipeline (requisitions by stage, candidates by queue with empty queues left out) and Workload (candidates
    waiting for review per recruiter, decisions waiting per hiring manager; select a person to filter by them).
  - Requisitions to watch: tabs for the 5 with most candidates waiting for review, the 5 most recently opened, and those
    stalled (open, 14 days or more in one status), each with stage, days in stage, next decision and recruiter.
  - Beside it, Trends: requisitions opened per week (from the first week with one, within 8 weeks) and average days in
    the current status.
  - Bars are plain Fluent UI markup; no chart library. Ages come from `createdon` of the proposed version, the latest
    Transition row of the requisition or candidate, and pending scorecards' `createdon`. Rankings are of requisitions or
    workload only: no candidate scores, rankings or ratings, and nothing per interviewer. Same query as the list.
- **Inbox**: coming soon. A placeholder for application intake (LinkedIn External Apply to a TA OS page, Apply Connect
  through the ATS, or a demo mailbox with synthetic emails); nothing is connected and intake needs its own ADR.
- **Requisitions**: every requisition with status, level and location, hiring manager
  and recruiter, candidates and how many are in interview, what is waiting on people (the same rules as Home and the
  agent) and the opened date; Open, All or Closed and a search on code or role. Opening one puts its code, role and status, level,
  location, hiring manager and recruiter in the top bar with its tabs below; ‹ Home, beside Refresh, goes back to the page it was opened from.
- **Home** (`?reqId=`): status track, latest JD, criteria, brief and kit versions, candidate counts
  per queue, what is waiting on whom (the same rules as the agent's pending-decisions tool), the four AI actions
  (they set Requested action, as the back office does) and the Activity log as a timeline. Under the status track,
  the person's status step through `ta_Transition`: **All scorecards are in** (Interviewing to Decision pending, once
  no scorecard is pending) and **Close requisition** (from Decision pending, naming candidates without an outcome).
- **JD** (`?page=jd&reqId=`): job description versions; for an optimized one, the original and the rewrite side by side
  with removed and added paragraphs marked, the change summary and compliance notes; edit the rewrite before approving;
  Approve and Request changes run `TA - App JD decision`. Optimize JD (an AI action on Home, once criteria are locked)
  runs `TA - Optimize JD`.
- **Criteria** (`?page=criteria&reqId=`, the criteria card's Edit link): review, edit before the lock, JD source
  sentences highlighted; Lock and Request changes run `TA - App criteria decision`.
- **Market** (`?page=market&reqId=`, the brief card's Open link): the exact query sent (role, level, location,
  criterion names only), findings by category with confidence and the data point each one cites; Acknowledge runs
  `TA - App brief acknowledge`.
- **Interview kit** (`?page=kit&reqId=`, the kit card's Open link): questions by criterion with their four-level
  rubric, probes per candidate; edit before publishing; Publish and Request changes run `TA - App kit decision`.
- **My scorecards** (`?page=scorecards&reqId=`): the signed-in interviewer's own scorecards; per criterion the kit's
  questions and this candidate's probes, a rating (nothing preselected) with the rubric line beside each level, and the
  evidence heard (required for any rating); Save draft, then Submit, after which the scorecard is read-only. Never
  shows other interviewers' ratings. Scorecards are written by people, directly, as in the back office.
- **Ratings** (`?page=ratings&reqId=`), also: Add interviewer creates a pending scorecard on the published kit (one per
  interviewer, candidate and kit); a pending one without ratings can be removed. submitted scorecards side by side per criterion, never totalled; pending ones
  shown empty; Record outcome runs `TA - App record outcome`.
- **Screening queues** (`?reqId=&candidateId=`, the candidate card's link): candidates by queue, the evidence for each
  must-have with its verbatim quote, and Move to interview, Put on hold and Return to review, each through
  `ta_Transition`.

## Once per environment, by hand

1. Power Platform admin center, Manage, Environments, the environment, Settings, Product, Features: turn on
   **Enable code apps**, Save.
2. Node.js 22 and the Power Apps CLI on the machine: `npm install --global @microsoft/power-apps-cli`.
3. `pa auth login` and sign in as an environment admin.

## Build and push

From `apps/ta-os/`:

```
npm ci
npx pa app init --non-interactive --environment-id <environment-id> --display-name "TA OS"   # new environment only
npm run build
npx pa app push --non-interactive --solution-id <TA OS solution id>
```

`pa solution list` shows the solution id. `power.config.json` holds the environment and app id of TA-Dev; for another
environment run `pa app init` there, then refresh the generated services:

```
npx pa app add data-source --non-interactive --connector dataverse --table ta_requisition   # likewise ta_candidate, ta_evidenceversion, ta_evidenceitem, ta_criterion, ta_activitylog, ta_jdversion, ta_criteriaversion, ta_marketbrief, ta_interviewkit, systemuser
npx pa app add dataverse-api --non-interactive --api-name ta_Transition                     # and WhoAmI
npx pa app list-flows                                                                         # then, for each TA - App flow:
npx pa app add flow --non-interactive --flow-id <flow id>
```

`src/generated/` and `.power/` are generated and committed so `make check` can type-check without an environment.
Never edit them by hand.

Push prints the play URL, `https://apps.powerapps.com/play/e/<environment-id>/app/<app-id>?…`.

## Teams card link

Store the play URL (the part before `?`) so the candidate card's Open button goes to Screening queues with the
requisition and candidate selected:

```
.venv/bin/python provision/11_cards.py --env-url https://<org>.crm.dynamics.com --code-app-url "<play URL>"
```

It writes the `ta_CodeAppUrl` environment variable and regenerates the card flows. While the variable is empty the
button opens the candidate form in the model-driven app. Then rerun step 10 so the agent's "Open in TA OS" links go to
the requisition's Home in the code app:

```
.venv/bin/python provision/10_agent.py --env-url https://<org>.crm.dynamics.com
```

## Share

Share the app with the demo users: make.powerapps.com, Apps, TA OS, Share; or `npx pa app share`. Every user needs
Power Apps Premium, pay-as-you-go, an App Pass or auto-claim. On TA-Dev (a Developer environment) the demo accounts
ran the app once shared (2026-11-06). Each demo account also needs the System Administrator role on the environment
(`00-new-environment.md`, C7); without it the app shows "missing prvReadta_requisition privilege".

## Run locally

- `VITE_FAKE_DATA=1 npm run dev`: the screens on synthetic data in a plain browser, no environment needed.
- `npx pa app run`: the app against Dataverse; open the Local Play URL it prints in the browser profile signed in to
  the tenant.

## Check

Open the play URL as the recruiter demo account, choose the demo requisition, select a candidate in a screened queue,
Move to interview. The candidate moves to Interview and the requisition's Activity log has a Transition row with
action MoveToInterview, the recruiter as actor and Source App. Put another on hold without a reason: the dialog
refuses until a reason is entered.
