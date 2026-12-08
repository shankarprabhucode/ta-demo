# Demo screenshots

Every GTAOS screen, for presentations. 1440 x 900 at 2x (2880 x 1800 pixels); `full/` has the same pages top to bottom
where a page is longer than the window.

They are taken from the app running locally in **demo mode** (`VITE_FAKE_DATA=demo`, `apps/ta-os/src/data/demo.ts`): the
same screens as the real app, on invented data. Nothing here comes from an environment, and no person or organisation in
them is real. The assistant's answers in 28 to 30 are written out in the demo data, since no prompt runs outside Power
Apps.

| File | Screen |
|---|---|
| 01-today | Today: decisions, candidates to screen, what waits on others |
| 02-requisitions | The requisition list |
| 03-new-requisition | New requisition form |
| 04-brief, 05-brief-criteria-and-market | A requisition's Brief setup |
| 06-job-description-ai-rewrite | The AI's rewrite of the job description, to approve |
| 07-criteria | Criteria locked automatically, the flagged one left out |
| 08-market-brief | Market research with its sources |
| 09-pipeline | The candidate pipeline; a new candidate being matched by itself |
| 10-candidate-journey | One candidate's six steps and fit summary |
| 11-ai-evidence | Why the AI matched a candidate this way: a quote per criterion |
| 12-resume-redacted | The redacted resume the AI reads |
| 13-recruiter-screen | The recruiter's screening form |
| 14-watchlist-match | A watchlist match to clear or confirm |
| 15-schedule-interview | Scheduling the interview |
| 16-candidate-in-interview, 17-record-outcome | Interview feedback and the hiring manager's outcome |
| 18-activity | The requisition's activity log |
| 19-all-candidates, 20-add-candidate | Candidates across requisitions; adding one by hand |
| 21-inbox, 22-inbox-watched-folders | Applications by email |
| 23-interviews | This week's interviews |
| 24 to 27 | Settings: watchlists, the Excel import with column mapping, screening questions, connections |
| 28 to 30 | Ask GTAOS: what is pending, a requisition's status, opening a requisition from a sentence |

To take them again: start the app with `VITE_FAKE_DATA=demo` on port 5180 (`npx vite apps/ta-os --port 5180`), then in a
folder with `puppeteer-core` installed run `OUT=<this folder>/ node tools/capture.mjs`. It drives the Chrome installed
on a Mac.
