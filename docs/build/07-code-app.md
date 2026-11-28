# Build step 7: the TA OS code app

The TA team's screens are a React code app in `apps/ta-os/` (ADR 0004). The model-driven app stays as the back office.

The screens follow the UX redesign hand-off (taos-handoff: SPEC.md, design-tokens.json, mockups). Colours, chips, the
rating control and the sticky action bar come from `src/theme.ts` and `src/components/ui/`; one blue (#0F5FAE) for the
current stage and the one primary button. Dates read "Nov 6, 4:17 PM"; events read as sentences; no raw JSON, event
names or markdown on screen. Ratings are never totalled, averaged or ranked; screening shows evidence, never a score.

- **No Power Apps bar**: `power.config.json` has `appSettings.showHeader: false` (`pa app set-setting --show-header
  false`), so the player's purple header with Share, settings and full screen is hidden for everyone. Share the app from
  make.powerapps.com instead. Set it back to `true` and push to show it again.
- **Top bar** (every page): TA OS, Dashboard · Requisitions · Candidates · Interviews, and "Viewing as {name} · {roles}". Roles are
  worked out per requisition from its hiring manager, recruiter and scorecards. They are labels, not permissions
  (CLAUDE.md rule 6): a person acting on someone else's decision sees whose it is, and the action is logged under their
  own name.
- **Dashboard** (opens first, `?page=dashboard`): Your work. Act now lists the decisions the viewer can make (oldest
  first, each with an SLA chip: neutral, Due today, Overdue · n days; limits in `SLA_DAYS`, `src/domain/work.ts`).
  Waiting on others is grouped by requisition and says what blocks it (pending scorecards, from whom, earliest due, older
  kit). Requisitions you recruit for. Beside it: Governance alerts (scorecard on an older kit, an interviewer on a
  candidate outside Interview, an outcome without a reason), Pipeline by stage, candidates by queue. Scope: requisitions
  where the viewer is recruiter or hiring manager; everyone else sees all open ones, with a note.
- **Requisitions** (`?page=requisitions`): every requisition with stage, people, queue counts, what waits and when it
  opened; Open, All or Closed, search, and the filters that used to be on the dashboard.
- **Candidates** (`?page=candidates`): every candidate (the person, ADR 0005) once by code, with each application:
  requisition, stage, queue, time in queue, scorecard status (received of assigned, never ratings) and outcome; Open,
  All or Closed, filters by queue and requisition, search by code, sort by ID or longest in queue. Opening an
  application opens its record on that requisition's Candidates tab. Uses the same query as the Dashboard.
- **Video interviews** (ADR 0003): on a requisition's Candidates tab, a Video column with each application's latest
  video interview status, and a Video interview section on the candidate. It shows the status, kit version, dates,
  review comment, and each answer's question and flagged moments (for example "No face 0:30–0:36"), never a count.
  Withdraw invite (Invited or In progress, with a reason) calls `ta_Transition`. Inviting, watching and marking
  reviewed are on the interview site (slices B to D).
- **Interviews** (`?page=interviews`): the viewer's scorecards across requisitions; opening one opens the scorecard.
- **Inbox** (`?page=inbox`, ADR 0007): four tabs. Needs you (Unmatched, No resume and Failed, with Assign, Try again
  and Dismiss), Brought in (matched, imported, already applied, with Open candidate), Dismissed (with Assign for one
  that has a resume) and Watched folders (Watch a folder: My mailbox or a shared address, a folder picked from the
  mailbox's real folders through the Office 365 Outlook data source, and its rules; Edit rules, Pause, Resume,
  Remove). A rule is "Subject, Sender or Body contains <text> → a requisition, find the job title in the subject,
  Needs you, or Ignore", checked top to bottom, then "Every other email". Assign sets the requisition and Matched,
  which starts `TA - Inbox import`.
- **Adding and editing** (what people create in the back office, `docs/build/06`): **New requisition** on Dashboard and
  Requisitions (role title, level, location, hiring manager, recruiter, JD pasted or uploaded; created, opened to Draft
  through `ta_Transition`, and the JD saved, which starts `TA - Auto extract criteria`). An uploaded JD (PDF, PNG, JPG
  or BMP up to 20 MB, the formats AI Builder text recognition reads; Word saved as PDF first) goes in Source file with
  no text, and `TA - Auto read JD file` reads it into the text; a `.txt` file is read in the browser into the pasted
  text instead. Until the file is read the Job description tab shows "Reading <file>". **Edit details** on the requisition
  header (never the stage). **Hiring team** on the header (ADR 0006): add a hiring manager, recruiter or coordinator,
  remove one, or make one primary; the primary people get the cards, the team sees the same work in Mine, the filters
  and "Waiting on you". **Delete** only while Draft, after typing the code; it removes the case file (parental
  lookups). **New JD version** on Job description (pasted or uploaded, as above; the auto-extract flow numbers and names it). **Upload new
  resume** and **Remove application** on a candidate's record; removal only while Unscreened with no scorecard and no
  outcome (`removeBlocker`), otherwise Hold or a Close outcome with a reason. Criteria, briefs, evidence, kits and
  activity stay flow-written.
- **Requisition header**: back link, code and name, stage chip, level · location · opened · hiring manager · recruiter
  (you), Refresh, and the tabs Overview · Job description · Criteria · Market · Screening · Candidates · Interview kit ·
  Ratings · Activity. Six stages everywhere (Draft, Criteria, Screening, Interviewing, Decision, Closed), mapped from the seven
  stored statuses for display only (`src/domain/stages.ts`).
- **Overview** (`?reqId=`): lifecycle rail; a Next stage banner when the requisition can move on (the status step
  through `ta_Transition`: Move to Decision, Close requisition); Next actions, every open decision once (yours that are ready first, then others', then what is blocked and on what); Hiring workflow, a numbered
  checklist in the order a recruiter walks it (Job description, Criteria, Market brief, Screening, Interview kit): each
  step says where it stands in a sentence (Done, Needs your review, Ready for AI, Not yet), who decided and when, and
  offers one next thing to do, an AI run or the person's review (`domain/workflow.ts`); recent activity with a filter.
- **Job description** (`?page=jd&reqId=`): the original JD as it came in: an uploaded PDF drawn page by page with
  pdf.js (canvases, not a frame; Download offers the file), pasted text exactly as typed; an AI rewrite rendered
  (markdown headings and lists), or Compare with the version it was built from, word by word; what was removed; one tagged change list (Compliance, Scope, Clarity); history; Approve
  JD and Request changes in the bottom bar run `TA - App JD decision`.
- **Criteria** (`?page=criteria&reqId=`): Protected-ground wording in the JD first, found by fixed rules in
  `domain/bias.ts`, not the AI (age, sex, family status, citizenship or origin, disability, creed, and asks for a photo),
  each line marked as covered by a flagged criterion or to be changed in the JD; it shows even when extraction missed a
  line or the AI's answer was filtered. Then review, edit and add criteria before the lock (an added one has no source
  sentence and goes into the lock unless switched off); each card quotes its source sentence from the JD; criteria
  left out of the lock marked on the card with the reason; Lock and Request changes run
  `TA - App criteria decision`.
- **Market** (`?page=market&reqId=`): inputs behind View inputs; figures as tiles from the source data points; findings
  by category with one source line; a sentence whose number disagrees with its source is flagged; confidence shown only
  when it varies. Acknowledge runs `TA - App brief acknowledge`.
- **Screening** (`?page=queues&reqId=&applicationId=`): a matrix, one column per must-have with Met, Partly or Unclear,
  grouped by queue with the recruiter's decisions first; Why opens the evidence rule, what was found and the verified
  quote. Select candidates, give a reason, then Move to Interview or Hold: one `ta_Transition` call per candidate, each
  logged with the reason. Sort by decision or ID only. The board stays as a second view.
- **Candidates tab** (`?page=candidates&reqId=&applicationId=`): one row per candidate's application, each column with
  its action (`domain/candidateGrid.ts`): Screening (Run matching while not matched, else View evidence), Stage (queue,
  time in it, Move with a reason through `ta_Transition`), Recruiter (`ta_application.ta_recruiter`, assigned from the
  requisition's recruiters), Interviewers & kit (each interviewer's kit sent, overdue or submitted; Add interviewer
  sends the published kit, offered only in Interview), Video, Outcome (Record outcome once every scorecard is in). The
  row's next step is its highlighted button. Opening one replaces the list with the candidate's
  own page: Back to candidates, n of m with previous and next, a header with the queue, video and outcome chips, Upload
  new resume and Remove, then five tabs:
  - **Overview**: each criterion's verdict, the video interview at a glance, interviewers with kit version and due
    date, the outcome and reason, and the candidate's applications on other requisitions.
  - **Screening**: the evidence version and each criterion with the verified quote, and this candidate's queue moves
    (Move to interview, Put on hold, Return to review), each with a reason through `ta_Transition`.
  - **Video interview**: as below.
  - **Ratings**: as described under Ratings below.
  - **Activity**: this application's activity.
  **Add candidate** uploads a resume: a new candidate, an application and a resume, written by the app; the upload
  starts `TA - Auto parse resume`. **Add existing candidate** picks someone who applied elsewhere: a new application
  here with a copy of their newest resume, read and screened again against this requisition's criteria. A second
  application for the same candidate is refused (alternate key).
- **Interview kit** (`?page=kit&reqId=`): questions by criterion with the rubric behind a toggle, probes per candidate, a
  warning when pending scorecards are on an older kit; before the kit is published, edit or delete any question or
  probe and add a question on a criterion (its four rubric levels in the same form); Publish and Request changes run `TA - App kit decision`.
- **Ratings** (the candidate page's Ratings tab; `?page=ratings&reqId=` opens the first candidate in Interview without
  an outcome on it): Add interviewer; submitted scorecards side by side with score tiles and Agree, Within 1 or Differ (tinted on a must-have); pending scorecards
  listed apart, removable from a menu after confirming; every scorecard kept whatever kit it was issued on, flagged when
  older. Record outcome needs Proceed, Hold or Close and a reason, and runs `TA - App record outcome`.
- **Scorecard** (`?page=scorecards&reqId=&scorecardId=`, from Interviews): the 1–4 rating control with the chosen
  level's rubric, all four behind a toggle, a jump list of criteria, n of m rated, evidence required for every rating, a
  banner when a newer kit is published; Save draft and Submit in the bottom bar. Never shows other interviewers'
  ratings.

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
npx pa app list-flows                                                                         # then, for each TA - App flow (six, the assistant answer among them):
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
