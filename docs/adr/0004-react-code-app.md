# ADR 0004: TA team screens as a React code app

Date: 2026-11-05. Status: accepted (2026-11-06).

## Context

ADR 0001 and ADR 0002 make one model-driven app with custom pages the screen for every TA team task. Walking it
through on TA-Dev, the project owner found the experience poor: record forms and grids read as a CRM, the review
screens are canvas custom pages that feel slow, and the steps of a requisition are not visible as one flow. Theming
and form tidying help only at the margin.

ADR 0002 also left a gap: a status or queue edited directly on a model-driven form bypasses `ta_Transition`
(CLAUDE.md rule 10), and closing it needed custom pages with buttons.

Power Apps code apps let a single-page app written in React run inside Power Apps, with Entra sign-in, DLP,
Conditional Access and sharing handled by the platform, and Dataverse reached through generated services. Facts below
are from Microsoft Learn, read 2026-11-05:

- Overview, licensing and admin setting: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/overview
- Dataverse tables: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/connect-to-dataverse
- Dataverse actions and functions (Custom APIs): https://learn.microsoft.com/en-us/power-apps/developer/code-apps/how-to/add-dataverse-action-function
- CLI: https://learn.microsoft.com/en-us/power-apps/developer/code-apps/reference/cli

## Decision

- **The TA team's screens become one React code app**, `TA OS`, built with React, TypeScript and Fluent UI 2 on the
  `@microsoft/power-apps` client library (1.1.1 or later) and published into the `TA OS` solution with
  `pa app push --solution-id`. Screens: requisition home with its timeline, JD review and approval, criteria review
  and lock, market brief, screening queues, candidate evidence, interview kit, scorecards, side-by-side ratings, case
  file history.
- **Decisions only through the kernel.** The app never writes Requisition status or Candidate queue. Every decision
  button calls a Custom API (`ta_Transition`, `ta_Screen`) through `pa app add dataverse-api`; AI work is still
  started through the Requested action column and its flows. This closes the rule-10 gap ADR 0002 left on screen.
- **Reads and plain edits use generated table services** (`pa app add data-source --connector dataverse`), always
  with `select`. Editable rows carry their row version from read to write; where the generated service cannot send it,
  the write goes through a flow or Custom API that checks it, as the conventions require.
- **The model-driven app stays as the back office**: admin, troubleshooting, resume file upload and anything the code
  app cannot yet do. It is not in the demo path once a code-app screen replaces it.
- **Teams is unchanged.** Cards and the Copilot agent stay as in ADR 0002; their Open links point at the code app
  screen for the requisition or candidate (deep link with the record id) instead of the model-driven form.
- **The candidate video recorder is not part of this app.** Candidates are not tenant users and need no licence; the
  recorder is a separate React page on Azure, decided in ADR 0003. Both use Fluent UI 2 so they look like one product.
- **Source in the repo** under `apps/ta-os/` (Vite, React, TypeScript, ESLint, Vitest). `make check` adds the app's
  lint, type check and tests. Adding the folder to the CLAUDE.md layout is part of the first task.
- **Built one screen at a time.** The first screen is the screening queues, which proves Dataverse reads, a Custom API
  call (`ta_Transition` MoveToInterview and PutOnHold) and the deep link from the candidate card. The rest follow only
  if that screen works on TA-Dev.

## Consequences

- The UX is ours to design; screens follow the requisition's flow instead of table forms.
- The TA team can no longer change these screens in a designer; developers own the app as they own the kernel. The
  low-code ownership in ADR 0001 now covers flows, prompts, cards and the agent, not the screens.
- Every user of the app needs a Power Apps Premium licence, pay-as-you-go, an App Pass or auto-claim. This is the
  same requirement the model-driven app over Dataverse already has.
- An admin must turn on **Enable code apps** for TA-Dev (admin center, Environments, Settings, Product, Features),
  and later for the deployment environment.
- Limits that touch TA OS: file upload and download is preview, so resume upload stays in the model-driven app until
  it is not; no FetchXML; no polymorphic lookups (Activity log and kit tables use none); no Power Platform Git
  integration, which TA OS does not use. Row-version support in the generated services is not documented and is
  checked on the first screen.
- Moving the code app with `pac solution export` and `import` is not documented. The first screen must prove that a
  solution export from TA-Dev imports into a clean environment with the app working; until then `make build-env`
  also runs `pa app push`.
- App assets are served from a public endpoint without IP restriction; Conditional Access is the control. The app
  holds no secrets and no data of its own.

## Alternatives considered

- **Polish the model-driven app**: modern theme, tidied forms, more custom pages. Cheapest, but the CRM shape and
  the custom pages' speed stay, which is what the project owner rejected.
- **Plain React on Azure Static Web Apps calling the Dataverse Web API**: full freedom and shared hosting with the
  recorder, but we would build sign-in, token handling and Web API calls ourselves, and the app would sit outside the
  environment's DLP and sharing. More Azure and more code for little UX gain.
- **Power Pages single-page app**: built for external users; the TA team are internal tenant users, so it adds a
  portal and its licensing for no benefit.
