"""The data model: every table and column, as in data-model/tables.md. Used by the table, form, view and data steps."""

from __future__ import annotations

from dataclasses import dataclass

from dv import PREFIX, logical


@dataclass
class Col:
    display: str
    kind: str  # text, memo, choice, lookup, user, int, decimal, datetime, date, bool, file, autonumber
    arg: object = None
    parental: bool = False
    required: bool = False  # the form will not save without it (ApplicationRequired; flows and the API are not held to it)
    restrict: bool = False  # lookup only: the target cannot be deleted while a row points at it


def text(d: str, n: int, required: bool = False) -> Col:
    return Col(d, "text", n, required=required)


def memo(d: str, n: int) -> Col:
    return Col(d, "memo", n)


def choice(d: str, name: str) -> Col:
    return Col(d, "choice", name)


def lookup(d: str, table: str, parental: bool = False, required: bool = False, restrict: bool = False) -> Col:
    return Col(d, "lookup", table, parental, required=required, restrict=restrict)


def user(d: str) -> Col:
    return Col(d, "user")


def whole(d: str) -> Col:
    return Col(d, "int")


def dt(d: str) -> Col:
    return Col(d, "datetime")


REQ = lookup("Requisition", "Requisition", parental=True)
COMMON = [text("Correlation id", 64)]
PROMPTED = [text("Prompt version", 64), text("Model", 64)]
# The call to action and its result, on the two tables a person starts work from.
CTA = [choice("Requested action", "Requested action"), memo("Last run", 4000)]

TABLES: dict[str, tuple[int, list[Col]]] = {
    # display name: (Name max length, columns)
    "Requisition": (
        200,
        [
            Col("Requisition code", "autonumber", "REQ-{SEQNUM:4}"),
            choice("Status", "Requisition status"),
            user("Hiring manager"),
            user("Recruiter"),
            # holds the grade band (A to F, with a sub-level where there is one, e.g. B2); the code app labels it Grade.
            # the market brief looks up its data by role title and, when given, this value, and records the location in its query
            text("Level", 50),
            text("Location", 100, required=True),
            # the requisition's number in the TA team's ATS, when it has one; the Requisition code stays TA OS's own
            text("ATS requisition ID", 50),
            # the job title as posted (LinkedIn, the careers site): Inbox intake matches an email's subject to it (ADR 0007)
            text("Posting title", 200),
            lookup("Current criteria version", "Criteria version"),
            lookup("Current JD version", "JD version"),
            dt("Opened at"),
            dt("Closed at"),
            *CTA,
            *COMMON,
        ],
    ),
    "Activity log": (
        200,
        [
            REQ,
            lookup("Application", "Application"),
            choice("Kind", "Log kind"),
            text("Action", 100),
            text("Artifact", 50),
            text("Artifact id", 64),
            whole("Artifact version"),
            text("From value", 100),
            text("To value", 100),
            user("Actor"),
            memo("Comment", 4000),
            choice("Source", "Action source"),
            dt("Occurred at"),
            *COMMON,
        ],
    ),
    "JD version": (
        200,
        [
            REQ,
            whole("Version"),
            text("Kind", 20),
            choice("Version status", "Version status"),
            memo("Text", 100000),
            Col("Source file", "file", 32768),
            lookup("Based on JD version", "JD version"),
            lookup("Criteria version", "Criteria version"),
            memo("Change summary", 4000),
            *PROMPTED,
            user("Approved by"),
            dt("Approved at"),
            *COMMON,
        ],
    ),
    "Criteria version": (
        200,
        [
            REQ,
            whole("Version"),
            choice("Version status", "Version status"),
            lookup("JD version", "JD version"),
            user("Locked by"),
            dt("Locked at"),
            *PROMPTED,
            *COMMON,
        ],
    ),
    "Criterion": (
        400,
        [
            REQ,
            lookup("Criteria version", "Criteria version"),
            whole("Ordinal"),
            choice("Criterion type", "Criterion type"),
            memo("Definition", 2000),
            memo("Evidence rule", 2000),
            text("Source quote", 1000),
            choice("Flag", "Criterion flag"),
            text("Flag reason", 1000),
            Col("Included in lock", "bool"),
        ],
    ),
    # The person (ADR 0005): a code and nothing else. No Requisition lookup, because it holds no requisition data.
    "Candidate": (
        50,
        [
            Col("Candidate code", "autonumber", "C-{SEQNUM:4}"),
            text("External ref", 100),  # the ATS candidate id, phase 2
            # The watchlist check of the person (ADR 0012, 0013): written by the kernel, decided once by a person.
            choice("Watchlist status", "Watchlist status"),
            memo("Watchlist hits", 10000),
            dt("Watchlist checked at"),
            choice("Watchlist decision", "Watchlist decision"),
            text("Watchlist reason", 1000),
            user("Watchlist decided by"),
            dt("Watchlist decided at"),
            # Set when a resume parses or on Check open requisitions: starts TA - Match open requisitions (ADR 0013).
            dt("Fit requested at"),
            memo("Last run", 4000),
            *COMMON,
        ],
    ),
    # One candidate on one requisition: everything screened, interviewed or decided belongs here.
    "Application": (
        50,
        [
            Col("Application code", "autonumber", "APP-{SEQNUM:4}"),
            REQ,
            lookup("Candidate", "Candidate", required=True, restrict=True),
            choice("Queue", "Queue"),
            lookup("Current evidence version", "Evidence version"),
            lookup("Current resume", "Resume"),  # the newest parsed resume, set by Parse resume
            # the recruiter who owns this candidate, one of the requisition's recruiters; set in the app, empty until then
            user("Recruiter"),
            # The watchlist check (ADR 0012): written by the kernel (ta_Redact, ta_CheckWatchlist), decided by a person.
            choice("Watchlist status", "Watchlist status"),
            memo("Watchlist hits", 10000),
            dt("Watchlist checked at"),
            choice("Watchlist decision", "Watchlist decision"),
            text("Watchlist reason", 1000),
            user("Watchlist decided by"),
            dt("Watchlist decided at"),
            *COMMON,
        ],
    ),
    # People on a requisition besides its primary hiring manager and recruiter (ADR 0006). Cards and reminders still go
    # to the primary; team members see the same work in the app. Roles are labels, not permissions.
    "Hiring team member": (
        200,
        [
            REQ,
            Col("User", "user", required=True),
            choice("Team role", "Team role"),
            *COMMON,
        ],
    ),
    # A mailbox folder Inbox intake reads (ADR 0007): configuration, no requisition data, so no parental lookup.
    # Any number per recruiter, in their own mailbox or a shared one.
    "Inbox source": (
        200,
        [
            Col("Recruiter", "user", required=True),
            text("Mailbox", 320, required=True),
            text("Folder id", 400, required=True),
            text("Folder", 400),  # the folder's path as the recruiter picked it, for display
            # what happens to each email (schemas/inbox-rules.v1.json): rules top to bottom, then "otherwise"
            memo("Rules", 10000),
            Col("Active", "bool"),
            dt("Checked up to"),
            memo("Last run", 4000),
            *COMMON,
        ],
    ),
    # One email Inbox intake read (ADR 0007). Its Requisition is set when it is matched or assigned; until then it
    # belongs to no case file. Holds the sender and subject, so synthetic mail only (rule 1).
    "Inbox message": (
        400,
        [
            lookup("Inbox source", "Inbox source"),
            REQ,
            lookup("Candidate", "Candidate"),
            lookup("Application", "Application"),
            text("Message id", 400),
            dt("Received at"),
            text("Sender", 320),
            text("Applicant key", 200),  # LinkedIn profile or sender address: how a returning applicant is recognised
            Col("Attachment", "file", 32768),
            choice("Inbox status", "Inbox status"),
            text("Detail", 1000),
            *COMMON,
        ],
    ),
    "Resume": (
        100,
        [
            REQ,
            lookup("Application", "Application"),
            Col("Original file", "file", 32768),
            memo("Parsed text", 1048576),
            memo("Redacted text", 1048576),
            memo("Redaction map", 100000),
            choice("Parse status", "Parse status"),
            text("Parse error", 1000),
            text("Redaction version", 64),
            *CTA,
            *COMMON,
        ],
    ),
    "Evidence version": (
        200,
        [
            REQ,
            lookup("Application", "Application"),
            lookup("Criteria version", "Criteria version"),
            lookup("Resume", "Resume"),  # the resume matching read
            whole("Version"),
            choice("Triage queue", "Queue"),
            text("Triage reason", 1000),
            *PROMPTED,
            text("Verifier version", 64),
            *COMMON,
        ],
    ),
    "Evidence item": (
        200,
        [
            REQ,
            lookup("Evidence version", "Evidence version"),
            lookup("Criterion", "Criterion"),
            choice("Verdict", "Verdict"),
            choice("Model verdict", "Verdict"),
            memo("Quote", 2000),
            Col("Quote verified", "bool"),
            text("Rationale", 1000),
        ],
    ),
    "Interview kit": (
        200,
        [
            REQ,
            lookup("Criteria version", "Criteria version"),
            whole("Version"),
            choice("Version status", "Version status"),
            user("Published by"),
            dt("Published at"),
            *PROMPTED,
            *COMMON,
        ],
    ),
    # A level of interview the recruiter plans for a requisition: L1 Technical, L2 Hiring manager, HR (ADR 0011).
    "Interview level": (
        100,
        [
            REQ,
            whole("Ordinal"),
            whole("Length minutes"),
            text("Focus", 500),
            # Recruiter screen: the round whose interview carries the screening form (ADR 0014).
            choice("Round type", "Round type"),
            *COMMON,
        ],
    ),
    "Kit question": (
        400,
        [
            REQ,
            lookup("Interview kit", "Interview kit"),
            lookup("Criterion", "Criterion"),
            choice("Kind", "Question kind"),
            lookup("Application", "Application"),
            lookup("Evidence item", "Evidence item"),
            # The level the question is asked at (ADR 0011); empty: every level.
            lookup("Interview level", "Interview level"),
            text("Gap reason", 500),
            whole("Ordinal"),
            text("Rubric below bar", 1000),
            text("Rubric partly meets", 1000),
            text("Rubric meets", 1000),
            text("Rubric exceeds", 1000),
            # Screening questions only (Kind Screening, on a Recruiter screen level, no kit; ADR 0014).
            choice("Answer type", "Answer type"),
            memo("Answer choices", 1000),  # one per ";" or line, for Answer type Choice
            Col("Required", "bool"),
        ],
    ),
    "Scorecard": (
        200,
        [
            REQ,
            lookup("Application", "Application"),
            lookup("Interview kit", "Interview kit"),
            user("Interviewer"),
            text("Scorecard status", 20),
            dt("Due at"),
            dt("Submitted at"),
            memo("Overall notes", 4000),
            *COMMON,
        ],
    ),
    "Scorecard item": (
        400,
        [
            REQ,
            lookup("Scorecard", "Scorecard"),
            lookup("Criterion", "Criterion"),
            choice("Rating", "Rating"),
            memo("Evidence heard", 2000),
        ],
    ),
    # One interview of one application at one level, with one interviewer and a date (ADR 0011). TA OS sends no
    # invitation. The status only through ta_Transition; the rating and feedback are the interviewer's alone.
    "Interview": (
        200,
        [
            REQ,
            lookup("Application", "Application", required=True),
            lookup("Interview level", "Interview level", required=True),
            user("Interviewer"),
            dt("Scheduled at"),
            choice("Interview status", "Interview status"),
            lookup("Interview kit", "Interview kit"),
            choice("Overall rating", "Rating"),  # interviews submitted before ADR 0015 only
            # The interviewer's recommendation (ADR 0015): never a decision, never counted or ranked.
            choice("Recommendation", "Recommendation"),
            memo("Feedback", 4000),
            dt("Submitted at"),
            *COMMON,
        ],
    ),
    # A one-way video interview of one application (ADR 0003). Written only by the interview API; its status only by
    # ta_Transition. The candidate's one-time link token is never stored, only its SHA-256 hash.
    "Video interview": (
        200,
        [
            REQ,
            lookup("Application", "Application", required=True),
            lookup("Interview kit", "Interview kit"),  # the exact published version the questions come from
            choice("Video interview status", "Video interview status"),
            text("Token hash", 64),
            dt("Expires at"),
            text("Notice version", 32),
            dt("Consented at"),
            dt("Submitted at"),
            user("Reviewed by"),
            dt("Reviewed at"),
            memo("Review comment", 2000),
            *COMMON,
        ],
    ),
    # One question of a video interview and the candidate's recorded answer. The recording stays in Blob Storage; only
    # its path is here. Proctoring events are the browser's raw events; Flags are what the kernel's Proctoring made of
    # them (schemas/proctoring-events.v1.json, schemas/proctoring-flags.v1.json). No score and no count.
    "Video answer": (
        200,
        [
            REQ,
            lookup("Video interview", "Video interview"),
            lookup("Kit question", "Kit question"),
            whole("Ordinal"),
            text("Prompt path", 400),
            text("Recording path", 400),
            dt("Prompt served at"),
            dt("Answer started at"),
            dt("Answer ended at"),
            memo("Proctoring events", 1048576),
            memo("Flags", 100000),
            *COMMON,
        ],
    ),
    # One web research run for a requisition's market brief (ADR 0008): what was asked, the agent's reply, what the fetch
    # prompt extracted, and what ta_VerifyMarket kept. Written by TA - Build market brief and ta_VerifyMarket.
    "Market fetch": (
        200,
        [
            REQ,
            lookup("Criteria version", "Criteria version"),
            text("Query", 1000),
            dt("Fetched at"),
            text("Source", 100),  # where the research came from: the TA OS agent's web search
            # The message the Copilot Studio workflow sends the agent (Fetch market data); empty for research asked in Teams.
            memo("Research request", 10000),
            memo("Research text", 100000),
            memo("Extracted", 100000),
            whole("Kept"),
            whole("Dropped"),
            memo("Dropped reasons", 4000),
            text("Verifier version", 64),
            *PROMPTED,
            *COMMON,
        ],
    ),
    # A market figure kept by ta_VerifyMarket from a fetch, with its source link, date and the source's own sentence.
    "Market data point": (
        300,
        [
            REQ,
            lookup("Market fetch", "Market fetch"),
            text("Role", 100),
            text("Level", 50),
            text("Location", 100),
            text("Skill", 100),
            choice("Metric", "Market metric"),
            Col("Value", "decimal"),
            text("Currency", 3),
            text("Unit", 50),
            text("Source name", 200),
            text("Source URL", 1000),
            memo("Quote", 2000),
            Col("As of", "date"),
            *COMMON,
        ],
    ),
    "Market brief": (
        200,
        [
            REQ,
            lookup("Criteria version", "Criteria version"),
            lookup("Market fetch", "Market fetch"),  # the web data it was built from (ADR 0008)
            whole("Version"),
            choice("Version status", "Version status"),
            text("Query summary", 1000),
            user("Acknowledged by"),
            dt("Acknowledged at"),
            *PROMPTED,
            *COMMON,
        ],
    ),
    "Market finding": (
        400,
        [
            REQ,
            lookup("Market brief", "Market brief"),
            choice("Category", "Finding category"),
            choice("Confidence", "Confidence"),
            lookup("Source data point", "Market data point"),
            text("Citation", 300),
        ],
    ),
    # A person's own task (ADR 0010), written by the code app; never a decision. Tied to a requisition, it goes with the
    # case file (parental lookup); a personal task has none and holds no requisition data.
    "Task": (
        300,
        [
            REQ,
            lookup("Application", "Application"),
            user("Owner user"),
            dt("Due at"),
            choice("Priority", "Task priority"),
            choice("Task status", "Task status"),
            memo("Notes", 4000),
            dt("Completed at"),
            *COMMON,
        ],
    ),
    # An open requisition a candidate may fit (ADR 0013): the matching prompt on the candidate's resume and that
    # requisition's locked must-haves, verified and sorted by the kernel (ta_VerifyFit). A suggestion: a recruiter adds
    # the candidate or dismisses it. Belongs to the suggested requisition's case file.
    "Requisition match": (
        200,
        [
            REQ,
            lookup("Candidate", "Candidate"),
            lookup("Source application", "Application"),
            lookup("Resume", "Resume"),
            lookup("Criteria version", "Criteria version"),
            choice("Triage queue", "Queue"),
            text("Triage reason", 1000),
            memo("Evidence", 20000),
            choice("Match status", "Match status"),
            *PROMPTED,
            text("Verifier version", 64),
            *COMMON,
        ],
    ),
    # An employer or university the TA team does not accept (ADR 0012), loaded from its watchlists in the code app.
    # Reference data, no requisition data, so no parental lookup. The kernel checks every redacted resume against it.
    "Watchlist entry": (
        400,
        [
            choice("List", "Watchlist"),
            memo("Also known as", 2000),  # alternate names, one per ";" or line
            text("Entry type", 100),  # Company or Institution, as the list says
            memo("Address", 2000),
            text("City", 100),
            text("State", 100),
            text("Colour code", 50),
            text("DNH status", 50),
            text("Listed at", 50),  # the list's own timestamp, as written
            text("Serial", 20),
            *COMMON,
        ],
    ),
    # The TA team's standard recruiter screening questions (ADR 0014), copied onto a requisition's Recruiter screen
    # round from the code app. Reference data, no requisition data, so no parental lookup.
    "Screening question": (
        400,
        [
            choice("Answer type", "Answer type"),
            memo("Answer choices", 1000),
            Col("Required", "bool"),
            whole("Ordinal"),
            *COMMON,
        ],
    ),
    # One answer the recruiter recorded on a recruiter screen (ADR 0014). Name keeps the question as it was asked.
    # A fact from the call, never a score: no screen sorts or ranks candidates by it, and no prompt reads it.
    # Recorded on the application at the Recruiter screen step, before any interview (ADR 0016): Interview is set only
    # on answers of screens recorded as interviews under ADR 0014.
    "Screening answer": (
        400,
        [
            REQ,
            lookup("Application", "Application", required=True),
            lookup("Interview", "Interview"),
            lookup("Kit question", "Kit question", required=True),
            choice("Answer type", "Answer type"),
            memo("Answer", 2000),
            user("Answered by"),
            dt("Answered at"),
            *COMMON,
        ],
    ),
}


# Alternate keys: table -> [(key display name, column display names)].
KEYS: dict[str, list[tuple[str, list[str]]]] = {
    # One application per candidate per requisition.
    "Application": [("Requisition candidate", ["Requisition", "Candidate"])],
    # A person is on a requisition's team once per role.
    "Hiring team member": [("Requisition user role", ["Requisition", "User", "Team role"])],
    # An email is read once, however many sources see it.
    "Inbox message": [("Message id", ["Message id"])],
    # One answer per question position of a video interview.
    "Video answer": [("Interview ordinal", ["Video interview", "Ordinal"])],
    # One answer per screening question per application (ADR 0016).
    "Screening answer": [("Application question", ["Application", "Kit question"])],
}

# Alternate keys an earlier version created that step 2 removes: table -> [key display name].
RETIRED_KEYS: dict[str, list[str]] = {
    # One answer per question per screen interview (ADR 0014), replaced by "Application question".
    "Screening answer": ["Interview question"],
}


def col_spec(table: str, display: str) -> Col:
    for col in TABLES[table][1]:
        if col.display == display:
            return col
    raise KeyError(f"{table}.{display} is not in model.TABLES")


def relationship_name(table: str, col: Col) -> str:
    """Schema name of the one-to-many relationship behind a lookup column, as 02_tables.py creates it."""
    referencing = logical(table)
    referenced = "systemuser" if col.kind == "user" else logical(str(col.arg))
    strip = len(PREFIX) + 1
    short_referenced = referenced[strip:] if referenced.startswith(PREFIX + "_") else referenced
    return f"{PREFIX}_{short_referenced}_{referencing[strip:]}_{logical(col.display)[strip:]}"[:100]
