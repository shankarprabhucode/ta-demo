# ADR 0003: One-way video interviews with light proctoring

Date: 2026-11-05. Status: accepted (2026-11-09), with the amendments below.

## Amendments on acceptance (2026-11-09)

ADRs 0005, 0006 and 0007 came after this one was written. Where they differ, this section wins.

1. **Application, not Candidate (ADR 0005).** A video interview belongs to one candidate on one requisition. Video
   interview has an Application lookup and no Candidate lookup. "A candidate in the Interview queue" means an
   application in the Interview queue.
2. **Sending the link.** The recruiter still sends the one-time link themselves; TA OS sends no email in this ADR.
   Since ADR 0007, TA OS holds an applicant's address on the Inbox message they applied from. Emailing the link from
   TA OS belongs to the Follow-ups module, with its own ADR.
3. **Reviewers (ADR 0006).** Anyone on the requisition's hiring team, or its primary hiring manager or recruiter, may
   review. Ratings stay on the existing scorecards, one per interviewer per criterion, never totalled.
4. **Status transitions.** The kernel adds a third scope, `VideoInterview`, to the allowed-transition table. Its
   actions are Invite, Start, Submit, MarkReviewed, Expire and Withdraw (see `data-model/transitions.md`). Invite also
   needs the application in the Interview queue and the requisition Interviewing, checked in the kernel.
5. **No flag count.** Video answer keeps the events and the flags, not a Flag count column: a number per answer
   invites sorting candidates by it. The site shows each flag at its time.
6. **Build in slices**, each one approved and tested:
   - A: kernel and tables, no Azure.
   - B: Azure resources and the interview API.
   - C: the candidate site.
   - D: staff review.

## Context

The project owner wants TA OS to run a first-round video interview: a candidate opens a link, hears five recorded
question prompts one at a time, and records a video answer to each, with checks that the candidate is not getting
outside help. Interviewers then watch the answers and rate them.

Three things in CLAUDE.md stand in the way:

- Phase 1 has no Azure resources. Candidates are not users in the tenant and have no Power Apps licence, so neither
  the model-driven app nor the code app (ADR 0004) can be their screen, and large video files do not belong in
  Dataverse file columns.
- Rule 9 says the interview agent never analyses transcripts, audio or video.
- Rule 1 allows only synthetic personal data, and a recording of a face and voice is personal data that cannot be
  synthesised for a live demo.

The project owner chose Azure, light proctoring, audio files as the question prompts, and review both in TA OS and on
the interview site (2026-11-05).

## Decision

### Flow

1. **Invite.** A candidate in the Interview queue is invited from the staff side of the interview site (Entra sign-in,
   linked from the candidate in TA OS). The recruiter picks the questions from the requisition's published interview
   kit, five by default, and attaches an audio prompt to each; prompts are reused for later invites on the same kit.
   The site creates the Video interview and its Video answer rows, moves the interview to Invited through
   `ta_Transition`, and shows a one-time candidate link once. The recruiter sends the link to the candidate
   themselves: the Candidate table holds no contact details, by design, and TA OS sends no email.
2. **Candidate session.** The link opens the candidate side of the site. No account. The candidate reads the notice
   (what is recorded, what is checked, who sees it, how long it is kept, how to ask for an alternative format) and
   consents, or declines, which withdraws the invite. A camera and microphone check follows. For each question the
   prompt plays once, then think time, then a timed answer recorded in the browser (MediaRecorder) and uploaded in
   chunks straight to Blob Storage. One attempt per question. The server records when each prompt was served and
   refuses uploads after the time limit plus a grace period.
3. **Review.** Interviewers open the staff side from TA OS, watch each answer through a short-lived read link, and
   see proctoring flags on the answer's timeline. They rate on the existing scorecards, one per interviewer per
   criterion (ADR 0001, rule 4). A reviewer marks the interview Reviewed, with an optional comment; that is the only
   decision taken on the site. Proceed, Hold and Close stay on the outcome card.

### Light proctoring

- **Signals, all from the browser:** page hidden or window blurred, full screen left, more than one display
  (Chromium only), and a face count from an on-device face detector (MediaPipe, model served from our own site).
  Only event types and timestamps leave the browser: no face images, embeddings or biometric templates are made or
  stored. No identity check, no gaze tracking, no voice analysis.
- **Flags are computed in the kernel**, not in the browser: a new pure `Proctoring` class in `TA.Kernel` turns the
  raw events of an answer into flags with fixed, unit-tested thresholds (for example no face for more than 5 seconds,
  two or more faces for more than 2 seconds, any tab switch). The interview API runs it when an answer is uploaded.
- **Flags inform, they never decide.** No flag, count or combination rejects, ranks or scores a candidate, and there
  is no cheating score. A flag is shown with its time so the reviewer can watch that moment and judge it.

### Rule 9, narrowed

Rule 9 becomes: the interview agent never rates, summarises into a verdict, or analyses the content of transcripts,
audio or video. The only automated processing of a recording is the proctoring events above, which describe how the
session was taken, not what was said. No transcription, no speech or facial analysis of answers.

### Components

| Part | Choice |
|---|---|
| Interview site | One React + TypeScript + Fluent UI 2 single-page app on Azure Static Web Apps (Standard, for tenant-only Entra sign-in on the staff side). Candidate pages need only the link token. Source in `apps/video-interview/`. |
| Interview API | Azure Functions (C#, .NET 8 isolated, Flex Consumption) linked to the site. References `TA.Kernel` for `Proctoring`; calls `ta_Transition` for every status change. Source in `apps/video-interview-api/`. |
| Recordings and prompts | One Storage account, private containers, no public access, no shared keys. Uploads and playback use user-delegation SAS scoped to one blob and minutes long. Blob paths are `<requisition>/<video interview>/…`. Lifecycle policy deletes recordings 90 days after upload. |
| Monitoring | Application Insights. Every API call logs the interview's correlation id; failures also write an Activity log row of kind Error. |
| Identity | The Function's managed identity reaches Storage. It reaches Dataverse as an application user through an app registration that trusts the managed identity (federated credential), so no client secret exists. This is checked on the first build; if Dataverse cannot use it, the fallback is a certificate in Key Vault, which needs an amendment to this ADR. |
| Region and billing | One resource group in the same geography as the TA environment, on the Azure subscription already used for Copilot Credits (ADR 0002), with a budget alert. |

### Tech stack

Versions and prices are confirmed against current Microsoft docs on the first build and recorded in its PR.

| Layer | Choice |
|---|---|
| Site framework | React and TypeScript built with Vite; Fluent UI React v9 (Fluent 2), shared with the code app of ADR 0004; React Router; TanStack Query for API calls. |
| Recording | Browser `getUserMedia` and `MediaRecorder`, no library. WebM in Chromium and Firefox, MP4 in Safari. |
| Upload | `@azure/storage-blob`: each chunk is staged as a block with a write-only SAS and the blob is committed at the end of the answer, so a dropped connection loses one chunk, not the answer. |
| Proctoring signals | Page Visibility API, window focus and blur, Fullscreen API, `screen.isExtended` (Chromium only), and the `@mediapipe/tasks-vision` face detector with its model file served from the site. |
| Site tests | Vitest and Testing Library; Playwright end to end with Chromium's fake camera and microphone, so CI needs no device. |
| Hosting and sign-in | Azure Static Web Apps, Standard plan, with a tenant-only Entra provider. Route rules make `/i/*` (candidate pages, link token only) anonymous and require sign-in on `/staff/*`. No MSAL in the site. |
| API | Azure Functions, .NET 8 isolated worker, Flex Consumption, linked to the site. References `TA.Kernel`. `Microsoft.PowerPlatform.Dataverse.Client` with `Azure.Identity` for Dataverse; `Azure.Storage.Blobs` for user-delegation SAS. Tokens are 256-bit random values; only their SHA-256 hash is stored. xUnit tests. |
| Storage | Containers `prompts` and `recordings` (`<requisition>/<video interview>/<answer>`). Shared-key access off; CORS allows only the site's origin; lifecycle rule deletes recordings after 90 days. |
| Playback | The browser's own `<video>` element with a short-lived read SAS. No transcoding: Azure Media Services is retired and current browsers play both WebM and MP4. |
| Infrastructure | Bicep under `apps/video-interview-api/infra/`, deployed by a new `provision/` step so `make build-env` still builds an environment end to end. |
| CI/CD | GitHub Actions: build, lint and test on every push; deploy with OIDC federated sign-in to Azure (no stored credentials) and the Static Web Apps deploy action. |
| Monitoring | Application Insights through the Functions integration; every call logs the interview's correlation id. |
| Not used | Azure AI Speech, Azure Face, Azure Communication Services, Media Services, SignalR, Key Vault: they bring transcription, biometrics or live calls, which this ADR rules out, or store secrets that do not exist. |

### Data model

Two new tables, both with a parental Requisition lookup so a case file still deletes as one unit. Both are written
only by the interview API.

- **Video interview** (`ta_videointerview`): Requisition, Candidate, Interview kit (the exact version), Video
  interview status, Token hash (SHA-256; the token itself is never stored), Expires at, Notice version, Consented at,
  Submitted at, Reviewed by, Reviewed at, Correlation id.
- **Video answer** (`ta_videoanswer`): Requisition, Video interview, Kit question, Ordinal, Prompt path, Recording
  path, Prompt served at, Answer started at, Answer ended at, Proctoring events (JSON), Flags (JSON), Flag count,
  Correlation id.

New global choice **Video interview status**: Invited, In progress, Submitted, Reviewed, Expired, Withdrawn. Its
allowed transitions are a table in the kernel next to Requisition status and Candidate queue, and only
`ta_Transition` writes it (rule 10). Inviting needs the candidate in the Interview queue and the requisition in
Interviewing; the Requisition status chain is unchanged.

A flow on Video interview deleted calls the API to delete that interview's blob prefix, because Dataverse cascade
delete does not reach Blob Storage.

### Demo data

Demo recordings are made by named demo users who agree to it, never by real candidates. They are deleted after the
demo, and the lifecycle policy deletes any that remain. This is an exception to rule 1 for video only, granted by the
project owner; resumes and other candidate data stay synthetic.

## Consequences

- Phase 1 now has Azure resources: a Static Web App, a Function App, a Storage account and Application Insights.
  CLAUDE.md's architecture, "Not in phase 1" list, rule 9 and repository layout are updated when this ADR is
  accepted. `make check` adds the site's lint, type check and tests and the API's build and tests; `make build-env`
  gains a provision step for the Azure resources.
- The kernel grows by `Proctoring` and a third transition table; tests come first, as for the rest of the kernel.
- Screening stays blind to personal data, but video interviews show the candidate's face and voice, as a live
  interview would. Reviewers rate per criterion against the kit's rubric to limit bias; nothing is totalled.
- Light proctoring is easy to defeat (a second device out of camera view, a helper behind the camera). It raises the
  effort of cheating and gives reviewers something to look at; it is not proof and must not be presented as proof.
- Consent, the notice text, the retention period and the alternative-format route need the client's legal approval
  before any real candidate uses this. AI used in hiring is high-risk under the EU AI Act, and video recording of
  candidates is regulated in some places (for example the Illinois Artificial Intelligence Video Interview Act).
- The video tables are written by the interview API, not by a flow; the "written by exactly one agent's flows" rule
  reads as "by exactly one writer" for them.
- MediaRecorder output differs by browser (WebM in Chromium and Firefox, MP4 in Safari); the player handles both and
  the site states the supported browsers.
- Cost on TA-Dev is about ten dollars a month at demo volumes, mostly the Static Web Apps Standard plan: no
  Speech, Face or other AI services are used.

## Alternatives considered

- **Power Pages for the candidate side, video in Dataverse file columns:** no Azure, but Dataverse file storage is
  the most expensive place to keep video, streaming playback is poor, and the browser recording and proctoring code
  would be the same custom JavaScript anyway.
- **AWS (S3, Lambda, Rekognition):** equally capable, but a second cloud and a second identity system next to Entra
  and Power Platform.
- **Heavy proctoring (identity match, gaze tracking, second-voice detection) with Azure Face and Speech:** stronger
  signals, but biometric processing, Face API limited-access approval, more legal exposure and more false flags. The
  project owner chose light; heavy can follow with its own ADR.
- **Emailing the link from a flow:** needs a candidate email in Dataverse, which the Candidate table deliberately
  does not hold, and an outbound mail connector. The recruiter sending the link keeps contact details out of TA OS.
