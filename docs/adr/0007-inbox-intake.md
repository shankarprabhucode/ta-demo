# ADR 0007: Inbox intake (applications from Outlook folders)

Date: 2026-11-08. Status: accepted (2026-11-08). Amended 2026-11-08: folder rules replace the format and default
requisition (see "Amendment").

## Context

Resumes reach TA OS one at a time: a recruiter uploads each file on the requisition's Candidates tab. In practice most
applications arrive by email:

- A recruiter who posts a job on LinkedIn gets an email per application in their own mailbox. Whether LinkedIn
  attaches the resume is not confirmed; a sample is needed.
- Careers mailboxes, job boards and referrals land in shared mailboxes.
- People file this mail in folders of their own choosing.

LinkedIn's Apply Connect API is open only to ATS partners, and phase 1 is independent of any ATS. Email is the
channel every recruiter already has.

Power Automate's "When a new email arrives" trigger fixes the mailbox and folder when the flow is designed. That
would mean one flow per folder, edited by a maker for every change.

## Decision

- **Watched folders are data.** A new table `ta_inboxsource` (Inbox source) has one row per folder:
  - Recruiter (user) and Mailbox (address): the recruiter's own or a shared mailbox.
  - Folder id and Folder (the path as picked).
  - Rules: what happens to each email (see "Amendment").
  - Active, Checked up to, Last run.

  It holds no requisition data, so it has no parental lookup. A recruiter may have any number of rows.
- **Recruiters set them up in the code app** (Inbox > Watched folders):
  - Choose My mailbox or type a shared address.
  - Pick a folder from the mailbox's real folders. The code app lists them through the Office 365 Outlook
    connector's "Send an HTTP request" (Microsoft Graph `mailFolders`) as the signed-in person.
  - Pause, resume or remove a folder at any time.
- **One scheduled flow, `TA - Inbox intake`, runs every 5 minutes.** For each active source it reads the messages
  received since Checked up to through the same Graph action, as the flow's connection. Graph gives exact times and
  takes the folder as a parameter. For each new email it:
  - Skips the email if an Inbox message already has its Internet message id. An alternate key on Message id
    enforces this.
  - Keeps the first PDF or image attachment: what AI Builder text recognition reads.
  - Works out the Applicant key: the `linkedin.com/in/` profile in the body, else the sender's address unless it is a
    no-reply or job-board address.
  - Matches a requisition by the source's rules. "Find the job title" means the one open requisition whose Posting
    title (a new optional Requisition column; the role title when empty) appears in the subject. Two matches or
    none: unmatched.
  - Writes an Inbox message row (`ta_inboxmessage`): subject, sender, received at, attachment, Applicant key, and a
    Requisition lookup (parental, empty until matched).
  - Sets its status last: Matched, Unmatched or No resume.
- **A second flow, `TA - Inbox import`, fires when an Inbox message becomes Matched:**
  - It finds the returning candidate through an earlier Inbox message with the same Applicant key, or adds a
    candidate.
  - It adds the application and the resume, and uploads the attachment. The upload starts the existing
    `TA - Auto parse resume`, so parsing and redaction run exactly as for an uploaded file.
  - It sets the status to Imported, Already applied (the alternate key on Application) or Failed, with the reason in
    Detail.
- **People handle the rest on the Inbox page:**
  - Assign: pick the requisition. This sets Matched, which runs the import. Try again does the same for Failed.
  - Dismiss.

  These writes are not status or queue decisions, so the app makes them directly. Application queue and requisition
  status still change only through `ta_Transition`.
- **The Applicant key stays on the Inbox message, never on Candidate:** a candidate remains a code with no personal
  data (ADR 0005).
- **Which mailboxes are readable.** The flow reads with its own connection (`ta_outlook`): its account's mailbox,
  shared mailboxes it has Full Access to, and folders others have shared with it. In the POC that account is the demo
  recruiter, who owns the flows. Another recruiter's own folders need folder sharing with that account. If the
  connector refuses delegated folders, the fallback is a copy of the intake flow per recruiter on their own
  connection.

## Amendment (2026-11-08): folder rules

The first version had a Format per folder (LinkedIn application or Email with resume) and an optional Default
requisition. People could not see what Format did; it only chose where the Applicant key came from. And one folder
often holds more than one kind of mail.

- **Format goes.** The Applicant key is worked out from the email itself, as above.
- **Default requisition goes.** Each source has **Rules** instead (`ta_rules`, JSON, `schemas/inbox-rules.v1.json`).
  Each rule is "Subject, Sender or Body contains <text> → outcome". The rules are checked top to bottom, and the first
  match wins. "Every other email" gives the outcome when none matches. An outcome is one of four:
  - a requisition, while it is open; a closed one leaves the email under Needs you, with the reason;
  - find the job title in the subject (the matching above);
  - Needs you;
  - Ignore: the email is never recorded, only counted in Last run. Notification mail in a watched folder stays out
    of the Inbox.

  The code app edits the rules, and refuses a rule without text, a requisition outcome without an open requisition,
  and a set that ignores every email. At most 20 rules, 200 characters of text each. A source with no rules matches
  every email by job title, which is what a source without a default requisition did before.
- **Still deterministic.** A rule is a "contains" check in the flow. It reads only mail metadata and the body, and
  decides only where an email goes, never anything about a candidate.
- **The old columns stay on TA-Dev for now.** The Format and Default requisition columns and the Inbox format choice
  are no longer in `provision/model.py`, so new environments do not get them. On TA-Dev they stay, unused, until
  someone agrees to delete them. No source on TA-Dev had a default requisition, so there was nothing to migrate.

## Rules that still hold

- **Rule 1:** phase 1 watches only demo mailboxes that receive synthetic applications. The Inbox message holds the
  sender and subject, so real mail must never reach a source in phase 1.
- **Rule 3:** intake never rejects anyone. An email it cannot place waits for a person, and Dismiss is a person's
  action. Ignore is a rule a person writes for mail that is not an application, such as notifications. The email stays
  in the mailbox, since intake only reads mail. Last run counts what was ignored, so a rule that catches applications
  shows up.
- **Rule 7:** no model call is added. Matching is deterministic. It runs in the flow because it reads only metadata
  (subject, sender, body and the folder rules) and decides nothing about a candidate.

## Consequences

- Adds two tables (Inbox source, Inbox message), one choice (Inbox status), one column (Requisition
  Posting title) and one connection reference (`ta_outlook`, Office 365 Outlook, a standard connector with no DLP
  exception).
- The code app gains an Office 365 Outlook data source and an Inbox page.
- Provisioning gains step 12 (`provision/12_inbox.py`).
- The LinkedIn profile link is a best guess at the format until a real application email is checked, with its personal details blanked.
  If LinkedIn sends no attachment, those emails land as No resume, and the recruiter downloads the resume from
  LinkedIn and adds it by hand.
- Word resumes land as No resume, as text recognition cannot read them.
- Up to 50 emails per folder per run. A fuller folder continues from the last email read in the next run.
- Follow-up emails to candidates and recruiters are a separate module with its own ADR.

## Amendment, 2026-12-06: Refresh checks Outlook now

The Inbox page's Refresh only re-read what the 5-minute flow had already brought in, so a person who had just sent or
seen an application waited up to 5 minutes. Refresh now calls a third flow, `TA - App check inbox` (Power Apps trigger,
no inputs), which runs the same steps as `TA - Inbox intake` (one builder in `provision/12_inbox.py` makes both) and
answers the app with the number of new emails it kept. The page says what was found and reads the list again.

- The 5-minute flow stays as the background path.
- An email both flows see is kept once, by its message id; two runs reading the same email in the same second could keep
  it twice, which a person would dismiss. Accepted at POC volumes.
- The app waits for the flow's answer; a check that takes longer than the platform allows (about two minutes) shows as
  "could not be checked", and the emails still arrive by the schedule.
- Needs the same `ta_outlook` connection as the intake, and stays off without it.

