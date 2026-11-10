"""The designed screens: a form laid out for the work, its subgrid views, choice colours and a tidy Related menu.

Step 3 gives every table a generic form (all columns in one section). A table listed in DESIGNS gets its main form
rebuilt from the spec instead: a header, tabs in the order the work happens, sections with friendly labels, and
subgrids that use their own views (sorted newest first, with the columns that matter). Rerunning rebuilds it from the
spec, so the spec is the source of truth and hand edits to a designed form are overwritten.

Also here: colours for the choices people scan (status, queue, version status), the Requisitions list view, and the
child tables hidden from a requisition's Related menu (detail tables, still reachable from their parent).
"""

from __future__ import annotations

import uuid
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field

from dv import CHOICES, Dataverse, choice_value, logical
from model import col_spec, relationship_name

TEXT, CHOICE, LOOKUP, DATETIME = (
    "{4273EDBD-AC1D-40d3-9FB2-095C621B552D}",
    "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}",
    "{270BD3DB-D9AF-4782-9025-509E298DEC0A}",
    "{5B773807-9FB2-42db-97C3-7A91EFF8ADFF}",
)
CLASSID = {
    "text": TEXT,
    "autonumber": TEXT,
    "memo": "{E0DECE4B-6FC8-4a8f-A065-082708572369}",
    "choice": CHOICE,
    "lookup": LOOKUP,
    "user": LOOKUP,
    "datetime": DATETIME,
    "date": DATETIME,
    "int": "{C6D124CA-7EDA-4a60-AEA9-7FB8D318B68F}",
    "decimal": "{C3EFE0C3-0EC6-42be-8349-CBD9079DFD8E}",
    "bool": "{B0C6723A-8BFC-4A47-9F01-77A2E57B9E6B}",
    "file": "{0A7FF475-B016-4687-9CE5-042BFDBD6519}",  # as the form designer writes it for a file column
}
SUBGRID = "{E7A81278-8635-4d9e-8D4D-59480B391C5B}"
SYSTEM_COLUMNS = {"createdon", "modifiedon", "createdby", "modifiedby"}  # used as given, not through logical()


# ----------------------------------------------------------------------------------------------------------------------
# Spec


@dataclass
class View:
    """A view of a child table for one subgrid. Columns are display names; "Link.Column" reads through a lookup."""

    key: str
    table: str
    name: str
    columns: list[str]
    order: tuple[str, bool]  # (display name, descending)
    where: list[tuple[str, str, str]] = field(default_factory=list)  # (column, choice, label): column equals that choice
    conditions: list[str] = field(default_factory=list)  # more FetchXML filter conditions (see in_choices, mine, not_text)
    joins: list[str] = field(default_factory=list)  # more FetchXML link-entities that filter rows (see CURRENT_CRITERIA)


def in_choices(column: str, choice: str, labels: list[str]) -> str:
    values = "".join(f"<value>{choice_value(choice, label)}</value>" for label in labels)
    return f'<condition attribute="{logical(column)}" operator="in">{values}</condition>'


def mine(column: str) -> str:
    """The signed-in user (a view that follows whoever opens it)."""
    return f'<condition attribute="{logical(column)}" operator="eq-userid"/>'


def not_text(column: str, value: str) -> str:
    """Text column is empty or not equal to value."""
    return (
        f'<filter type="or"><condition attribute="{logical(column)}" operator="null"/>'
        f'<condition attribute="{logical(column)}" operator="ne" value="{value}"/></filter>'
    )


# Criteria of the version a requisition currently uses: older locked versions stay Locked, so status cannot pick it.
CURRENT_CRITERIA = (
    '<link-entity name="ta_criteriaversion" from="ta_criteriaversionid" to="ta_criteriaversion" link-type="inner" alias="cur_cv">'
    '<link-entity name="ta_requisition" from="ta_currentcriteriaversion" to="ta_criteriaversionid" link-type="inner" alias="cur_req"/>'
    "</link-entity>"
)


@dataclass
class Grid:
    label: str
    child: str
    lookup: str  # the lookup on the child that points back
    view: str  # View.key


@dataclass
class Section:
    label: str
    rows: list[list[str | None]] = field(default_factory=list)  # each row: one or two columns, None for an empty cell
    grids: list[Grid] = field(default_factory=list)
    quick_view: tuple[str, str] | None = None  # (lookup on this table, QUICK_FORMS key): the looked-up row, shown in place


@dataclass
class Tab:
    name: str
    label: str
    sections: list[Section]


@dataclass
class Design:
    header: list[str]
    tabs: list[Tab]
    labels: dict[str, str] = field(default_factory=dict)  # display name -> label shown on the form
    hide_related: list[tuple[str, str]] = field(default_factory=list)  # (child table, lookup) not in the Related menu
    heights: dict[str, int] = field(default_factory=dict)  # display name -> rows for a long text box (default 3)


VIEWS: dict[str, View] = {
    v.key: v
    for v in [
        View(
            "req_criteria",
            "Criteria version",
            "TA OS: criteria versions, newest first",
            ["Version", "Version status", "Locked by", "Locked at"],
            ("Version", True),
        ),
        View(
            "req_market",
            "Market brief",
            "TA OS: market briefs, newest first",
            ["Version", "Version status", "Query summary"],
            ("Version", True),
        ),
        View(
            "req_applications",
            "Application",
            "TA OS: applications by queue",
            ["Candidate", "Queue", "Current evidence version.Triage reason", "Current evidence version.Version"],
            ("Queue", False),
        ),
        View(
            "req_kits",
            "Interview kit",
            "TA OS: interview kits, newest first",
            ["Version", "Version status", "Published by", "Published at"],
            ("Version", True),
        ),
        View(
            "req_scorecards",
            "Scorecard",
            "TA OS: scorecards, newest first",
            ["Application", "Interviewer", "Scorecard status", "Submitted at"],
            ("Submitted at", True),
        ),
        View(
            "req_team",
            "Hiring team member",
            "TA OS: hiring team",
            ["User", "Team role"],
            ("Team role", False),
        ),
        View(
            "req_activity",
            "Activity log",
            "TA OS: activity, newest first",
            ["Occurred at", "Kind", "Action", "From value", "To value", "Actor", "Comment"],
            ("Occurred at", True),
        ),
        View(
            "req_jd",
            "JD version",
            "TA OS: JD versions, newest first",
            ["Version", "Kind", "Version status", "Change summary", "createdby", "createdon"],
            ("Version", True),
        ),
        # Candidate screen: the person's applications
        View(
            "cand_applications",
            "Application",
            "TA OS: applications, newest first",
            ["Application code", "Requisition", "Queue"],
            ("createdon", True),
        ),
        # Application screen
        View(
            "app_evidence",
            "Evidence version",
            "TA OS: evidence versions, newest first",
            ["Version", "Triage queue", "Triage reason", "Criteria version", "Verifier version"],
            ("Version", True),
        ),
        View(
            "app_resumes",
            "Resume",
            "TA OS: resumes, newest first",
            ["Parse status", "Redaction version", "Requested action", "Last run"],
            ("createdon", True),
        ),
        View(
            "app_probes",
            "Kit question",
            "TA OS: probes and questions",
            ["Kind", "Criterion", "Gap reason", "Interview kit"],
            ("Ordinal", False),
        ),
        View(
            "app_scorecards",
            "Scorecard",
            "TA OS: scorecards by interviewer",
            ["Interviewer", "Interview kit", "Scorecard status", "Submitted at"],
            ("Submitted at", True),
        ),
        # Criteria version screen
        View(
            "cv_criteria",
            "Criterion",
            "TA OS: criteria in order",
            ["Ordinal", "Criterion type", "Flag", "Flag reason", "Included in lock"],
            ("Ordinal", False),
        ),
        # Work lists in the app menu: questions that cut across requisitions, one per role
        View(
            "work_applications",
            "Application",
            "TA OS: applications to review",
            ["Candidate", "Requisition", "Queue", "Current evidence version.Triage reason"],
            ("Queue", False),
            conditions=[in_choices("Queue", "Queue", ["Strong evidence", "Mixed", "Unclear", "Needs review"])],
        ),
        View(
            "work_scorecards",
            "Scorecard",
            "TA OS: my scorecards to submit",
            ["Application", "Requisition", "Interview kit", "Scorecard status", "Due at"],
            ("Due at", False),
            conditions=[mine("Interviewer"), not_text("Scorecard status", "Submitted")],
        ),
        # Interview kit, scorecard, market brief, evidence version screens
        View(
            "kit_questions",
            "Kit question",
            "TA OS: kit questions in order",
            ["Ordinal", "Criterion", "Rubric meets", "Rubric exceeds"],
            ("Ordinal", False),
            [("Kind", "Question kind", "Question")],
        ),
        View(
            "kit_probes",
            "Kit question",
            "TA OS: kit probes by application",
            ["Application", "Criterion", "Gap reason"],
            ("Application", False),
            [("Kind", "Question kind", "Probe")],
        ),
        View(
            "kit_scorecards",
            "Scorecard",
            "TA OS: scorecards by application",
            ["Application", "Interviewer", "Scorecard status", "Submitted at"],
            ("Application", False),
        ),
        View(
            "card_ratings", "Scorecard item", "TA OS: ratings by criterion", ["Criterion", "Rating", "Evidence heard"], ("createdon", False)
        ),
        View(
            "brief_findings",
            "Market finding",
            "TA OS: findings by category",
            ["Category", "Confidence", "Citation", "Source data point"],
            ("Category", False),
        ),
        View(
            "ev_items",
            "Evidence item",
            "TA OS: evidence per criterion",
            ["Criterion.Criterion type", "Verdict", "Quote verified", "Quote", "Model verdict"],
            ("createdon", False),
        ),
        View(
            "criteria_in_use",
            "Criterion",
            "TA OS: criteria in use (current locked version)",
            ["Ordinal", "Criterion type", "Definition"],
            ("Ordinal", False),
            conditions=['<condition attribute="ta_includedinlock" operator="eq" value="1"/>'],
            joins=[CURRENT_CRITERIA],
        ),
        View(
            "cv_evidence",
            "Evidence version",
            "TA OS: evidence built on these criteria",
            ["Application", "Version", "Triage queue", "Triage reason"],
            ("Triage queue", False),
        ),
    ]
}

# Quick view forms: a looked-up row shown inside another form (key -> table, form name, columns, subgrids).
QUICK_FORMS: dict[str, tuple[str, str, list[str], list[Grid]]] = {
    "jd_text": ("JD version", "TA OS: job description", ["Version", "Kind", "Text"], []),
    "criteria_current": (
        "Criteria version",
        "TA OS: current criteria",
        ["Version", "Locked by", "Locked at"],
        [Grid("Criteria", "Criterion", "Criteria version", "cv_criteria")],
    ),
    "resume_latest": ("Resume", "TA OS: latest resume", ["Parse status", "Redacted text"], []),
    "criteria_in_use": (
        "Requisition",
        "TA OS: criteria in use",
        ["Current criteria version"],
        [Grid("Criteria in use", "Criterion", "Requisition", "criteria_in_use")],
    ),
    "evidence_latest": (
        "Evidence version",
        "TA OS: latest matching",
        ["Resume", "Criteria version", "Triage reason"],
        [Grid("Evidence", "Evidence item", "Evidence version", "ev_items")],
    ),
}
QUICK_VIEW = "{5C5600E0-1D6E-4205-A272-BEC85CA58F18}"

# Each table's main list (its default view): what someone scans to pick a row.
LISTS: dict[str, tuple[list[str], tuple[str, bool]]] = {
    "Requisition": (["Requisition code", "Status", "Hiring manager", "Recruiter", "Level", "Location", "Opened at"], ("Opened at", True)),
    "Candidate": (["Candidate code", "External ref", "createdon"], ("createdon", True)),
    "Application": (["Candidate", "Requisition", "Queue", "Current evidence version.Triage reason"], ("Queue", False)),
    "Criteria version": (["Requisition", "Version", "Version status", "Locked by", "Locked at"], ("createdon", True)),
    "Interview kit": (["Requisition", "Version", "Version status", "Published by", "Published at"], ("createdon", True)),
    "Scorecard": (["Application", "Interviewer", "Scorecard status", "Submitted at", "Interview kit"], ("createdon", True)),
    "Market brief": (["Requisition", "Version", "Version status", "Acknowledged by", "Query summary"], ("createdon", True)),
    "Evidence version": (["Application", "Version", "Triage queue", "Triage reason", "Criteria version"], ("createdon", True)),
}

DESIGNS: dict[str, Design] = {
    "Requisition": Design(
        header=["Requisition code", "Status", "Hiring manager", "Recruiter"],
        labels={
            "Name": "Role title",
            "Requested action": "Run an AI step",
            "Last run": "Result of the last AI step",
            "Current JD version": "JD version in use",
            "Current criteria version": "Criteria version in use",
        },
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    # What someone opens a requisition to read comes first; the AI-step control sits at the bottom
                    # (the command-bar buttons in docs/build/06 replace the dropdown).
                    Section("Role", [["Name", "Level"], ["Location", "Opened at"], ["Posting title", "Closed at"]]),
                    # The primary hiring manager and recruiter are in the header; everyone else on the team is here.
                    Section("Hiring team", grids=[Grid("Hiring team", "Hiring team member", "Requisition", "req_team")]),
                    Section("Job description", [["Current JD version"]], quick_view=("Current JD version", "jd_text")),
                    Section(
                        "Criteria in use (locked)",
                        [["Current criteria version"]],
                        quick_view=("Current criteria version", "criteria_current"),
                    ),
                    Section("AI steps", [["Requested action", "Last run"]]),
                ],
            ),
            # The JD in use and the locked criteria are on Overview; these tabs list every version (add a JD here).
            Tab(
                "jd",
                "Job descriptions",
                [
                    Section(
                        "Job descriptions (add a new version with + New), newest first",
                        grids=[Grid("JD versions", "JD version", "Requisition", "req_jd")],
                    )
                ],
            ),
            Tab(
                "criteria",
                "Criteria versions",
                [
                    Section(
                        "Criteria versions proposed by the AI, newest first",
                        grids=[Grid("Criteria versions", "Criteria version", "Requisition", "req_criteria")],
                    )
                ],
            ),
            Tab("market", "Market", [Section("Market briefs", grids=[Grid("Market briefs", "Market brief", "Requisition", "req_market")])]),
            Tab(
                "applications",
                "Applications",
                [Section("Applications", grids=[Grid("Applications", "Application", "Requisition", "req_applications")])],
            ),
            Tab(
                "interviews",
                "Interviews",
                [
                    Section("Interview kits", grids=[Grid("Interview kits", "Interview kit", "Requisition", "req_kits")]),
                    Section("Scorecards", grids=[Grid("Scorecards", "Scorecard", "Requisition", "req_scorecards")]),
                ],
            ),
            Tab(
                "activity",
                "Activity",
                [Section("Activity log", grids=[Grid("Activity log", "Activity log", "Requisition", "req_activity")])],
            ),
        ],
        hide_related=[
            ("Criterion", "Requisition"),
            ("Resume", "Requisition"),
            ("Evidence version", "Requisition"),
            ("Evidence item", "Requisition"),
            ("Kit question", "Requisition"),
            ("Scorecard item", "Requisition"),
            ("Market finding", "Requisition"),
            ("Hiring team member", "Requisition"),
            # each of these has its own tab, so the Related menu would only repeat them
            ("JD version", "Requisition"),
            ("Criteria version", "Requisition"),
            ("Application", "Requisition"),
            ("Interview kit", "Requisition"),
            ("Scorecard", "Requisition"),
            ("Market brief", "Requisition"),
            ("Activity log", "Requisition"),
        ],
    ),
    # The person: a code and the requisitions they applied to (ADR 0005).
    "Candidate": Design(
        header=["Candidate code", "External ref"],
        labels={"Name": "Candidate"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Candidate", [["Name", "External ref"]]),
                    Section("Applications", grids=[Grid("Applications", "Application", "Candidate", "cand_applications")]),
                ],
            ),
        ],
    ),
    "Application": Design(
        header=["Candidate", "Requisition", "Queue", "Current evidence version"],
        labels={"Name": "Application", "Current evidence version": "Current evidence"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Screening", [["Name", "Queue"], ["Candidate", "Requisition"]]),
                    Section(
                        "Latest resume (redacted: what the AI reads)", [["Current resume"]], quick_view=("Current resume", "resume_latest")
                    ),
                    Section("Criteria in use (locked)", quick_view=("Requisition", "criteria_in_use")),
                    Section(
                        "Matching on the latest evidence",
                        [["Current evidence version"]],
                        quick_view=("Current evidence version", "evidence_latest"),
                    ),
                    Section("Evidence versions", grids=[Grid("Evidence versions", "Evidence version", "Application", "app_evidence")]),
                ],
            ),
            Tab("resume", "Resume", [Section("Resumes", grids=[Grid("Resumes", "Resume", "Application", "app_resumes")])]),
            Tab(
                "interviews",
                "Interviews",
                [
                    Section("Probes for this application", grids=[Grid("Probes", "Kit question", "Application", "app_probes")]),
                    Section("Scorecards", grids=[Grid("Scorecards", "Scorecard", "Application", "app_scorecards")]),
                ],
            ),
            Tab(
                "activity",
                "Activity",
                [Section("Activity log", grids=[Grid("Activity log", "Activity log", "Application", "req_activity")])],
            ),
        ],
    ),
    "Criteria version": Design(
        header=["Requisition", "Version", "Version status", "Locked by"],
        labels={"Name": "Criteria version"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Criteria", grids=[Grid("Criteria", "Criterion", "Criteria version", "cv_criteria")]),
                    Section("Lock", [["Version status", "Locked by"], ["Locked at", None]]),
                    Section("Source", [["JD version", "Prompt version"], ["Model", None]]),
                ],
            ),
            Tab(
                "used",
                "Used by",
                [
                    Section("Evidence", grids=[Grid("Evidence versions", "Evidence version", "Criteria version", "cv_evidence")]),
                    Section("Market briefs", grids=[Grid("Market briefs", "Market brief", "Criteria version", "req_market")]),
                    Section("Interview kits", grids=[Grid("Interview kits", "Interview kit", "Criteria version", "req_kits")]),
                ],
            ),
        ],
    ),
    "JD version": Design(
        header=["Requisition", "Version", "Kind", "Version status"],
        labels={
            "Name": "JD version",
            "Text": "Job description (paste the full text here)",
            "Change summary": "What changed (optional)",
            "Kind": "Kind (Original or Optimized)",
        },
        heights={"Text": 25},
        tabs=[
            # Adding a JD is pasting its text; saving it fills Version, Kind and Name and starts Extract criteria.
            Tab("overview", "Job description", [Section("Job description", [["Text"], ["Change summary"]])]),
            Tab(
                "details",
                "Details",
                [
                    Section("Version", [["Name", "Version"], ["Kind", "Version status"], ["Based on JD version", None]]),
                    Section("Approval", [["Approved by", "Approved at"]]),
                    Section("Source", [["Criteria version", "Prompt version"], ["Model", None]]),
                ],
            ),
        ],
    ),
    "Interview kit": Design(
        header=["Requisition", "Version", "Version status", "Published by"],
        labels={"Name": "Interview kit"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Questions and rubric", grids=[Grid("Questions", "Kit question", "Interview kit", "kit_questions")]),
                    Section("Probes for candidates' evidence gaps", grids=[Grid("Probes", "Kit question", "Interview kit", "kit_probes")]),
                    Section("Publish", [["Version status", "Published by"], ["Published at", None]]),
                    Section("Source", [["Criteria version", "Prompt version"], ["Model", None]]),
                ],
            ),
            Tab(
                "scorecards",
                "Scorecards",
                [Section("Scorecards", grids=[Grid("Scorecards", "Scorecard", "Interview kit", "kit_scorecards")])],
            ),
        ],
    ),
    "Scorecard": Design(
        header=["Application", "Interviewer", "Scorecard status", "Submitted at"],
        labels={"Name": "Scorecard"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    # One rating per criterion, given by the interviewer. Never totalled or averaged (CLAUDE.md rule 4).
                    Section("Ratings, one per criterion", grids=[Grid("Ratings", "Scorecard item", "Scorecard", "card_ratings")]),
                    Section("Overall notes", [["Overall notes"]]),
                    Section("Interview", [["Interview kit", "Requisition"], ["Due at", None]]),
                ],
            ),
        ],
    ),
    "Market brief": Design(
        header=["Requisition", "Version", "Version status", "Acknowledged by"],
        labels={"Name": "Market brief"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Findings", grids=[Grid("Findings", "Market finding", "Market brief", "brief_findings")]),
                    Section("What was asked (no candidate data is sent)", [["Query summary"]]),
                    Section("Acknowledgement", [["Version status", "Acknowledged by"], ["Acknowledged at", None]]),
                    Section("Source", [["Criteria version", "Market fetch"], ["Prompt version", "Model"]]),
                ],
            ),
        ],
    ),
    "Evidence version": Design(
        header=["Application", "Version", "Triage queue", "Verifier version"],
        labels={"Name": "Evidence version"},
        tabs=[
            Tab(
                "overview",
                "Overview",
                [
                    Section("Triage", [["Triage queue", "Triage reason"]]),
                    Section(
                        "Evidence per criterion (quotes checked by the kernel)",
                        grids=[Grid("Evidence", "Evidence item", "Evidence version", "ev_items")],
                    ),
                    Section("Source", [["Criteria version", "Resume"], ["Requisition", None], ["Prompt version", "Model"]]),
                ],
            ),
        ],
    ),
}

# Colours of the choices people scan in views and subgrids (Fluent palette: green done, amber waiting, red attention).
GREEN, AMBER, BLUE, GREY, RED, PURPLE = "#107C10", "#C19C00", "#0F6CBD", "#8A8886", "#C50F1F", "#8764B8"
CHOICE_COLORS: dict[str, dict[str, str]] = {
    "Requisition status": {
        "Draft": GREY,
        "Criteria review": AMBER,
        "Criteria locked": BLUE,
        "Screening": BLUE,
        "Interviewing": PURPLE,
        "Decision pending": AMBER,
        "Closed": GREEN,
    },
    "Version status": {
        "Draft": GREY,
        "Proposed": AMBER,
        "Locked": GREEN,
        "Published": GREEN,
        "Approved": GREEN,
        "Acknowledged": GREEN,
        "Superseded": GREY,
    },
    "Verdict": {"Met": GREEN, "Partly met": AMBER, "Unclear": RED},
    "Criterion flag": {"None": GREY, "Vague": AMBER, "Untestable": AMBER, "Discriminatory": RED, "Inflated": AMBER},
    "Parse status": {"Pending": GREY, "Parsed": GREEN, "Failed": RED},
    "Rating": {"1 Below bar": RED, "2 Partly meets": AMBER, "3 Meets": GREEN, "4 Exceeds": BLUE},
    "Confidence": {"High": GREEN, "Medium": AMBER, "Low": RED},
    "Queue": {
        "Unscreened": GREY,
        "Strong evidence": GREEN,
        "Mixed": AMBER,
        "Unclear": RED,
        "Needs review": RED,
        "Interview": PURPLE,
        "Hold": GREY,
    },
}


# ----------------------------------------------------------------------------------------------------------------------
# Building


def guid() -> str:
    return "{" + str(uuid.uuid4()).upper() + "}"


def kind(table: str, display: str) -> str:
    return "text" if display == "Name" else col_spec(table, display).kind


def label_el(parent: ET.Element, text: str) -> None:
    ET.SubElement(ET.SubElement(parent, "labels"), "label", {"description": text, "languagecode": "1033"})


def field_cell(table: str, display: str, label: str, prefix: str = "", rows: int = 3) -> ET.Element:
    k = kind(table, display)
    name = logical(display)
    cell = ET.Element("cell", {"id": guid(), "showlabel": "true", "locklevel": "0"})
    if k == "memo" and not prefix:
        cell.set("rowspan", str(rows))
    label_el(cell, label)
    control = ET.SubElement(cell, "control", {"id": prefix + name, "classid": CLASSID[k], "datafieldname": name, "disabled": "false"})
    if k == "memo":
        control.set("uniqueid", guid())
    return cell


def empty_cell() -> ET.Element:
    cell = ET.Element("cell", {"id": guid(), "showlabel": "false", "userspacer": "true"})
    label_el(cell, "")
    return cell


def grid_cell(grid: Grid, view_id: str) -> ET.Element:
    child = logical(grid.child)
    cell = ET.Element("cell", {"id": guid(), "showlabel": "false", "rowspan": "8", "colspan": "1", "auto": "false"})
    label_el(cell, grid.label)
    control = ET.SubElement(
        cell, "control", {"id": f"grid_{grid.view}", "classid": SUBGRID, "indicationOfSubgrid": "true", "uniqueid": guid()}
    )
    params = ET.SubElement(control, "parameters")
    for key, value in [
        ("ViewId", view_id),
        ("IsUserView", "false"),
        ("RelationshipName", relationship_name(grid.child, col_spec(grid.child, grid.lookup))),
        ("TargetEntityType", child),
        ("AutoExpand", "Fixed"),
        ("EnableQuickFind", "false"),
        ("EnableViewPicker", "false"),
        ("ViewIds", view_id),
        ("EnableJumpBar", "false"),
        ("ChartGridMode", "Grid"),
        ("VisualizationId", ""),
        ("IsUserChart", "false"),
        ("EnableChartPicker", "false"),
        ("RecordsPerPage", "25"),
    ]:
        ET.SubElement(params, key).text = value
    return cell


def section_el(table: str, design: Design, tab: Tab, index: int, section: Section, view_ids: dict[str, str]) -> ET.Element:
    columns = "2" if any(len(r) == 2 for r in section.rows) else "1"
    el = ET.Element(
        "section",
        {
            "name": f"{tab.name}_{index}",
            "id": guid(),
            "showlabel": "true",
            "showbar": "false",
            "columns": columns,
            "labelwidth": "140",
            "celllabelalignment": "Left",
            "celllabelposition": "Top",
            "layout": "varwidth",
        },
    )
    label_el(el, section.label)
    rows = ET.SubElement(el, "rows")
    for fields in section.rows:
        row = ET.SubElement(rows, "row")
        for display in fields:
            row.append(
                empty_cell()
                if display is None
                else field_cell(table, display, design.labels.get(display, display), rows=design.heights.get(display, 3))
            )
        pad_rowspan(rows, row)
    for grid in section.grids:
        row = ET.SubElement(rows, "row")
        row.append(grid_cell(grid, view_ids[grid.view]))
        pad_rowspan(rows, row)
    if section.quick_view:
        ET.SubElement(rows, "row").append(quick_view_cell(*section.quick_view, view_ids))
    return el


def pad_rowspan(rows: ET.Element, row: ET.Element) -> None:
    """A cell spanning N rows needs N-1 empty rows after it in formxml, or the next row is drawn inside its space."""
    span = max((int(c.get("rowspan", "1")) for c in row.findall("cell")), default=1)
    for _ in range(span - 1):
        ET.SubElement(rows, "row")


def quick_view_cell(lookup: str, key: str, ids: dict[str, str]) -> ET.Element:
    """The row a lookup points to, shown read-only in place through its quick view form."""
    child = logical(QUICK_FORMS[key][0])
    cell = ET.Element("cell", {"id": guid(), "showlabel": "false", "rowspan": "1", "colspan": "1"})
    label_el(cell, QUICK_FORMS[key][1])
    control = ET.SubElement(
        cell,
        "control",
        {"id": f"qv_{key}", "classid": QUICK_VIEW, "datafieldname": logical(lookup), "uniqueid": guid(), "disabled": "true"},
    )
    params = ET.SubElement(control, "parameters")
    ET.SubElement(
        params, "QuickForms"
    ).text = f'<QuickFormIds><QuickFormId entityname="{child}">{ids["qf:" + key]}</QuickFormId></QuickFormIds>'
    ET.SubElement(params, "ControlMode").text = "Edit"
    return cell


def quick_form_xml(table: str, columns: list[str], grids: list[Grid], view_ids: dict[str, str]) -> str:
    form = ET.Element("form")
    tab = ET.SubElement(
        ET.SubElement(form, "tabs"),
        "tab",
        {"name": "quick", "id": guid(), "verticallayout": "true", "showlabel": "false", "expanded": "true"},
    )
    label_el(tab, "Quick view")
    sections = ET.SubElement(ET.SubElement(ET.SubElement(tab, "columns"), "column", {"width": "100%"}), "sections")
    section = ET.SubElement(
        sections,
        "section",
        {"name": "quick_section", "id": guid(), "showlabel": "false", "showbar": "false", "columns": "1", "celllabelposition": "Top"},
    )
    label_el(section, "Quick view")
    rows = ET.SubElement(section, "rows")
    for display in columns:
        ET.SubElement(rows, "row").append(field_cell(table, display, display, rows=15))  # long text reads in place
    for grid in grids:
        ET.SubElement(rows, "row").append(grid_cell(grid, view_ids[grid.view]))
    return ET.tostring(form, encoding="unicode")


def form_xml(table: str, design: Design, view_ids: dict[str, str]) -> str:
    form = ET.Element("form")
    tabs = ET.SubElement(form, "tabs")
    for tab in design.tabs:
        tab_el = ET.SubElement(
            tabs,
            "tab",
            {"name": tab.name, "id": guid(), "IsUserDefined": "1", "verticallayout": "true", "showlabel": "true", "expanded": "true"},
        )
        label_el(tab_el, tab.label)
        column = ET.SubElement(ET.SubElement(tab_el, "columns"), "column", {"width": "100%"})
        sections = ET.SubElement(column, "sections")
        for i, section in enumerate(tab.sections):
            sections.append(section_el(table, design, tab, i, section, view_ids))
    header = ET.SubElement(
        form,
        "header",
        {"id": guid(), "celllabelposition": "Top", "columns": "1" * len(design.header), "labelwidth": "115", "celllabelalignment": "Left"},
    )
    row = ET.SubElement(ET.SubElement(header, "rows"), "row")
    for display in design.header:
        row.append(field_cell(table, display, design.labels.get(display, display), prefix="header_"))
    return ET.tostring(form, encoding="unicode")


def view_xml(view: View, otc: int) -> tuple[str, str]:
    """FetchXML and layout: the primary name first, then the columns; "Link.Column" joins through that lookup."""
    entity = logical(view.table)
    attributes: list[str] = []
    links: dict[str, list[str]] = {}
    cells: list[str] = []
    for display in view.columns:
        if "." in display:
            lookup, column = display.split(".", 1)
            alias = logical(lookup).replace("ta_", "l_")
            links.setdefault(lookup, []).append(logical(column))
            cells.append(f"{alias}.{logical(column)}")
        else:
            name = display if display in SYSTEM_COLUMNS else logical(display)
            attributes.append(name)
            cells.append(name)
    link_xml = ""
    for lookup, columns in links.items():
        target = logical(str(col_spec(view.table, lookup).arg))
        alias = logical(lookup).replace("ta_", "l_")
        link_xml += (
            f'<link-entity name="{target}" from="{target}id" to="{logical(lookup)}" link-type="outer" alias="{alias}">'
            + "".join(f'<attribute name="{c}"/>' for c in columns)
            + "</link-entity>"
        )
    order_attr, descending = view.order
    fetch = (
        '<fetch version="1.0" output-format="xml-platform" mapping="logical" distinct="false">'
        f'<entity name="{entity}"><attribute name="{entity}id"/><attribute name="ta_name"/>'
        + "".join(f'<attribute name="{a}"/>' for a in attributes)
        + f'<order attribute="{order_attr if order_attr in SYSTEM_COLUMNS else logical(order_attr)}" descending="{str(descending).lower()}"/>'
        + '<filter type="and"><condition attribute="statecode" operator="eq" value="0"/>'
        + "".join(f'<condition attribute="{logical(c)}" operator="eq" value="{choice_value(ch, lbl)}"/>' for c, ch, lbl in view.where)
        + "".join(view.conditions)
        + "</filter>"
        + link_xml
        + "".join(view.joins)
        + "</entity></fetch>"
    )
    layout = (
        f'<grid name="resultset" object="{otc}" jump="ta_name" select="1" icon="1" preview="1">'
        f'<row name="result" id="{entity}id"><cell name="ta_name" width="220"/>'
        + "".join(f'<cell name="{c}" width="{220 if "reason" in c or "comment" in c or "summary" in c else 130}"/>' for c in cells)
        + "</row></grid>"
    )
    return fetch, layout


# ----------------------------------------------------------------------------------------------------------------------
# Applying


def ensure_views(dv: Dataverse) -> dict[str, str]:
    ids: dict[str, str] = {}
    for view in VIEWS.values():
        entity = logical(view.table)
        otc = dv.get(f"EntityDefinitions(LogicalName='{entity}')?$select=ObjectTypeCode")["ObjectTypeCode"]
        fetch, layout = view_xml(view, otc)
        row = dv.first(f"savedqueries?$select=savedqueryid&$filter=returnedtypecode eq '{entity}' and name eq '{view.name}'")
        body = {"fetchxml": fetch, "layoutxml": layout}
        if row:
            dv.update("savedqueries", row["savedqueryid"], body)
            ids[view.key] = row["savedqueryid"]
        else:
            ids[view.key] = dv.create(
                "savedqueries",
                {"name": view.name, "returnedtypecode": entity, "querytype": 0, "isdefault": False, **body},
                in_solution=True,
            )
        print(f"  view           {view.name}")
    return ids


def update_lists(dv: Dataverse) -> None:
    for table, (columns, order) in LISTS.items():
        entity = logical(table)
        otc = dv.get(f"EntityDefinitions(LogicalName='{entity}')?$select=ObjectTypeCode")["ObjectTypeCode"]
        default = dv.first(
            f"savedqueries?$select=savedqueryid&$filter=returnedtypecode eq '{entity}' and querytype eq 0 and isdefault eq true"
        )
        if default:
            fetch, layout = view_xml(View("list", table, "", columns, order), otc)
            dv.update("savedqueries", default["savedqueryid"], {"fetchxml": fetch, "layoutxml": layout})
            print(f"  view           {table} list (default view)")


def apply_forms(dv: Dataverse, view_ids: dict[str, str]) -> None:
    for table, design in DESIGNS.items():
        form = dv.first(f"systemforms?$select=formid,name&$filter=objecttypecode eq '{logical(table)}' and type eq 2")
        if not form:
            print(f"  form missing   {table}")
            continue
        dv.update("systemforms", form["formid"], {"formxml": form_xml(table, design, view_ids)})
        print(f"  form designed  {table}: {len(design.tabs)} tabs, header {', '.join(design.header)}")


def apply_colors(dv: Dataverse) -> None:
    for choice, colors in CHOICE_COLORS.items():
        name = logical(choice)
        meta = dv.get(f"GlobalOptionSetDefinitions(Name='{name}')")
        if not meta:
            continue
        for option in meta["Options"]:
            label = next((item for item in CHOICES[choice] if choice_value(choice, item) == option["Value"]), None)
            if label in colors:
                option["Color"] = colors[label]
        meta["@odata.type"] = "Microsoft.Dynamics.CRM.OptionSetMetadata"
        dv.call("PUT", f"GlobalOptionSetDefinitions({meta['MetadataId']})", meta, in_solution=False, headers={"MSCRM.MergeLabels": "true"})
        print(f"  colours        {choice}")


def tidy_related(dv: Dataverse) -> None:
    for table, design in DESIGNS.items():
        for child, lookup in design.hide_related:
            schema = relationship_name(child, col_spec(child, lookup))
            rel = dv.get(f"RelationshipDefinitions(SchemaName='{schema}')/Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata")
            if not rel or (rel.get("AssociatedMenuConfiguration") or {}).get("Behavior") == "DoNotDisplay":
                continue
            rel["AssociatedMenuConfiguration"]["Behavior"] = "DoNotDisplay"
            rel["@odata.type"] = "Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata"
            for key in [k for k in rel if k.startswith("@odata.") and k != "@odata.type"]:
                rel.pop(key)
            dv.call("PUT", f"RelationshipDefinitions({rel['MetadataId']})", rel, in_solution=False, headers={"MSCRM.MergeLabels": "true"})
            print(f"  related menu   {table}: {child} hidden")


def ensure_quick_forms(dv: Dataverse, view_ids: dict[str, str]) -> dict[str, str]:
    ids: dict[str, str] = {}
    for key, (table, name, columns, grids) in QUICK_FORMS.items():
        entity = logical(table)
        body = {"formxml": quick_form_xml(table, columns, grids, view_ids)}
        row = dv.first(f"systemforms?$select=formid&$filter=objecttypecode eq '{entity}' and type eq 6 and name eq '{name}'")
        if row:
            dv.update("systemforms", row["formid"], body)
            ids["qf:" + key] = row["formid"]
        else:
            ids["qf:" + key] = dv.create("systemforms", {"name": name, "objecttypecode": entity, "type": 6, **body}, in_solution=True)
        print(f"  quick view     {name}")
    return ids


def apply(dv: Dataverse) -> None:
    print("designed screens")
    view_ids = ensure_views(dv)
    view_ids.update(ensure_quick_forms(dv, view_ids))
    update_lists(dv)
    apply_forms(dv, view_ids)
    apply_colors(dv)
    tidy_related(dv)
