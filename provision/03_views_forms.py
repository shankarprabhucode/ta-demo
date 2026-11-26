"""Step 3: the default view and main form of every table.

Run after 02_tables.py. Safe to rerun: views are rewritten to the definitions below; a column already on a form is not
added twice; the "Case file" tab with subgrids is added once. Tables in design.DESIGNS (the Requisition) skip this
generic form and get a designed one instead: header, journey tabs, subgrid views, choice colours, tidy Related menu. File columns use the file control
the form designer itself writes (FILE_CLASSID, read from a form edited by hand on TA-Dev, 2026-11-05).
Usage: python provision/03_views_forms.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

import uuid
import xml.etree.ElementTree as ET

import design
from dv import Dataverse, logical, run_step
from model import TABLES, col_spec, relationship_name

# Columns on each table's main form, in order. The first two on Requisition and Resume are the call to action.
FORMS: dict[str, list[str]] = {
    "Requisition": [
        "Requested action",
        "Last run",
        "Requisition code",
        "Status",
        "Hiring manager",
        "Recruiter",
        "Level",
        "Location",
        "Posting title",
        "Opened at",
        "Closed at",
        "Current criteria version",
        "Current JD version",
        "Correlation id",
    ],
    "Activity log": [
        "Requisition",
        "Application",
        "Kind",
        "Action",
        "Artifact",
        "Artifact version",
        "From value",
        "To value",
        "Actor",
        "Comment",
        "Source",
        "Occurred at",
    ],
    "JD version": [
        "Requisition",
        "Version",
        "Kind",
        "Version status",
        "Based on JD version",
        "Criteria version",
        "Approved by",
        "Approved at",
        "Prompt version",
        "Model",
        "Change summary",
        "Text",
    ],
    "Criteria version": ["Requisition", "Version", "Version status", "JD version", "Locked by", "Locked at", "Prompt version", "Model"],
    "Criterion": [
        "Requisition",
        "Criteria version",
        "Ordinal",
        "Criterion type",
        "Included in lock",
        "Flag",
        "Flag reason",
        "Definition",
        "Evidence rule",
        "Source quote",
    ],
    "Candidate": [
        "Candidate code",
        "External ref",
        "Watchlist status",
        "Watchlist decision",
        "Watchlist reason",
        "Watchlist decided by",
        "Watchlist decided at",
        "Watchlist checked at",
        "Watchlist hits",
        "Fit requested at",
        "Last run",
    ],
    "Requisition match": [
        "Requisition",
        "Candidate",
        "Triage queue",
        "Triage reason",
        "Match status",
        "Source application",
        "Resume",
        "Criteria version",
        "Evidence",
        "Prompt version",
        "Model",
        "Verifier version",
    ],
    "Application": [
        "Application code",
        "Requisition",
        "Candidate",
        "Queue",
        "Current evidence version",
        "Current resume",
    ],
    "Watchlist entry": [
        "List",
        "Also known as",
        "Entry type",
        "Colour code",
        "DNH status",
        "Listed at",
        "City",
        "State",
        "Address",
        "Serial",
    ],
    "Hiring team member": ["Requisition", "User", "Team role"],
    "Inbox source": ["Recruiter", "Mailbox", "Folder", "Folder id", "Rules", "Active", "Checked up to", "Last run"],
    "Inbox message": [
        "Inbox status",
        "Detail",
        "Inbox source",
        "Requisition",
        "Candidate",
        "Application",
        "Received at",
        "Sender",
        "Applicant key",
        "Message id",
        "Attachment",
    ],
    "Video interview": [
        "Requisition",
        "Application",
        "Interview kit",
        "Video interview status",
        "Expires at",
        "Notice version",
        "Consented at",
        "Submitted at",
        "Reviewed by",
        "Reviewed at",
        "Review comment",
    ],
    "Video answer": [
        "Requisition",
        "Video interview",
        "Kit question",
        "Ordinal",
        "Prompt served at",
        "Answer started at",
        "Answer ended at",
        "Recording path",
        "Flags",
    ],
    "Resume": [
        "Requisition",
        "Application",
        "Original file",
        "Requested action",
        "Last run",
        "Parse status",
        "Parse error",
        "Redaction version",
        "Parsed text",
        "Redacted text",
    ],
    "Evidence version": [
        "Requisition",
        "Application",
        "Criteria version",
        "Version",
        "Triage queue",
        "Triage reason",
        "Prompt version",
        "Model",
        "Verifier version",
    ],
    "Evidence item": ["Requisition", "Evidence version", "Criterion", "Verdict", "Model verdict", "Quote verified", "Quote", "Rationale"],
    "Interview kit": [
        "Requisition",
        "Criteria version",
        "Version",
        "Version status",
        "Published by",
        "Published at",
        "Prompt version",
        "Model",
    ],
    "Kit question": [
        "Requisition",
        "Interview kit",
        "Criterion",
        "Kind",
        "Application",
        "Evidence item",
        "Ordinal",
        "Gap reason",
        "Rubric below bar",
        "Rubric partly meets",
        "Rubric meets",
        "Rubric exceeds",
        "Answer type",
        "Answer choices",
        "Required",
    ],
    "Screening question": ["Ordinal", "Answer type", "Answer choices", "Required"],
    "Screening answer": ["Requisition", "Application", "Interview", "Kit question", "Answer type", "Answer", "Answered by", "Answered at"],
    "Scorecard": [
        "Requisition",
        "Application",
        "Interview kit",
        "Interviewer",
        "Scorecard status",
        "Due at",
        "Submitted at",
        "Overall notes",
    ],
    "Scorecard item": ["Requisition", "Scorecard", "Criterion", "Rating", "Evidence heard"],
    "Market fetch": [
        "Requisition",
        "Criteria version",
        "Fetched at",
        "Source",
        "Query",
        "Kept",
        "Dropped",
        "Dropped reasons",
        "Research request",
        "Research text",
        "Extracted",
        "Verifier version",
        "Prompt version",
        "Model",
    ],
    "Market data point": [
        "Requisition",
        "Market fetch",
        "Role",
        "Level",
        "Location",
        "Skill",
        "Metric",
        "Value",
        "Currency",
        "Unit",
        "Source name",
        "Source URL",
        "As of",
        "Quote",
    ],
    "Market brief": [
        "Requisition",
        "Criteria version",
        "Market fetch",
        "Version",
        "Version status",
        "Query summary",
        "Acknowledged by",
        "Acknowledged at",
        "Prompt version",
        "Model",
    ],
    "Market finding": ["Requisition", "Market brief", "Category", "Confidence", "Source data point", "Citation"],
}

# Subgrids on a "Case file" tab: (label, child table, lookup column on the child that points back here)
SUBGRIDS: dict[str, list[tuple[str, str, str]]] = {
    "Requisition": [
        ("Hiring team", "Hiring team member", "Requisition"),
        ("JD versions", "JD version", "Requisition"),
        ("Criteria versions", "Criteria version", "Requisition"),
        ("Applications", "Application", "Requisition"),
        ("Interview kits", "Interview kit", "Requisition"),
        ("Market briefs", "Market brief", "Requisition"),
        ("Activity log", "Activity log", "Requisition"),
    ],
    "Criteria version": [("Criteria", "Criterion", "Criteria version")],
    "Candidate": [("Applications", "Application", "Candidate"), ("Open requisition matches", "Requisition match", "Candidate")],
    "Application": [
        ("Resumes", "Resume", "Application"),
        ("Evidence versions", "Evidence version", "Application"),
        ("Scorecards", "Scorecard", "Application"),
    ],
    "Evidence version": [("Evidence items", "Evidence item", "Evidence version")],
    "Interview kit": [("Questions and probes", "Kit question", "Interview kit")],
    "Scorecard": [("Ratings", "Scorecard item", "Scorecard")],
    "Interview level": [("Interviews", "Interview", "Interview level"), ("Screening questions", "Kit question", "Interview level")],
    "Interview": [("Screening answers", "Screening answer", "Interview")],
    "Market brief": [("Findings", "Market finding", "Market brief")],
    "Market fetch": [("Data points", "Market data point", "Market fetch")],
    "Video interview": [("Answers", "Video answer", "Video interview")],
}

# Columns of each table's default "Active" view, after Name.
VIEWS: dict[str, list[str]] = {
    "Requisition": ["Requisition code", "Status", "Requested action", "Hiring manager", "Recruiter", "Level", "Location"],
    "Activity log": ["Occurred at", "Kind", "Action", "From value", "To value", "Actor", "Requisition"],
    "JD version": ["Requisition", "Version", "Kind", "Version status"],
    "Criteria version": ["Requisition", "Version", "Version status", "Locked at"],
    "Criterion": ["Ordinal", "Criterion type", "Flag", "Included in lock", "Criteria version"],
    "Candidate": ["Candidate code", "Watchlist status", "Watchlist decision", "External ref"],
    "Requisition match": ["Candidate", "Requisition", "Triage queue", "Match status"],
    "Application": ["Application code", "Candidate", "Requisition", "Queue"],
    "Watchlist entry": ["List", "Colour code", "DNH status", "Also known as", "City", "State"],
    "Hiring team member": ["User", "Team role", "Requisition"],
    "Inbox source": ["Recruiter", "Mailbox", "Folder", "Active", "Checked up to"],
    "Inbox message": ["Received at", "Inbox status", "Requisition", "Application", "Detail"],
    "Resume": ["Application", "Parse status", "Requested action", "Redaction version"],
    "Evidence version": ["Application", "Version", "Triage queue", "Triage reason"],
    "Evidence item": ["Criterion", "Verdict", "Model verdict", "Quote verified"],
    "Interview kit": ["Requisition", "Version", "Version status"],
    "Kit question": ["Kind", "Criterion", "Application", "Ordinal"],
    "Scorecard": ["Application", "Interviewer", "Scorecard status", "Due at", "Submitted at"],
    "Scorecard item": ["Criterion", "Rating"],
    "Interview level": ["Requisition", "Ordinal", "Round type", "Length minutes"],
    "Screening question": ["Ordinal", "Answer type", "Required"],
    "Screening answer": ["Application", "Interview", "Answer", "Answered at"],
    "Interview": ["Application", "Interview level", "Interviewer", "Scheduled at", "Interview status", "Overall rating"],
    "Video interview": ["Application", "Video interview status", "Expires at", "Submitted at", "Reviewed at"],
    "Video answer": ["Video interview", "Ordinal", "Kit question", "Answer ended at"],
    "Market fetch": ["Requisition", "Fetched at", "Kept", "Dropped"],
    "Market data point": ["Requisition", "Metric", "Value", "Currency", "Skill", "Source name", "As of"],
    "Market brief": ["Requisition", "Version", "Version status", "Query summary"],
    "Market finding": ["Category", "Confidence", "Citation"],
}

CLASSID = {
    "text": "{4273EDBD-AC1D-40d3-9FB2-095C621B552D}",
    "autonumber": "{4273EDBD-AC1D-40d3-9FB2-095C621B552D}",
    "memo": "{E0DECE4B-6FC8-4a8f-A065-082708572369}",
    "choice": "{3EF39988-22BB-4f0b-BBBE-64B5A3748AEE}",
    "lookup": "{270BD3DB-D9AF-4782-9025-509E298DEC0A}",
    "user": "{270BD3DB-D9AF-4782-9025-509E298DEC0A}",
    "datetime": "{5B773807-9FB2-42db-97C3-7A91EFF8ADFF}",
    "date": "{5B773807-9FB2-42db-97C3-7A91EFF8ADFF}",
    "int": "{C6D124CA-7EDA-4a60-AEA9-7FB8D318B68F}",
    "decimal": "{C3EFE0C3-0EC6-42be-8349-CBD9079DFD8E}",
    "bool": "{B0C6723A-8BFC-4A47-9F01-77A2E57B9E6B}",
    "file": "{0A7FF475-B016-4687-9CE5-042BFDBD6519}",  # as the form designer writes it for a file column
}
SUBGRID_CLASSID = "{E7A81278-8635-4d9e-8D4D-59480B391C5B}"


def guid() -> str:
    return "{" + str(uuid.uuid4()).upper() + "}"


def default_view_id(dv: Dataverse, table: str) -> str | None:
    row = dv.first(
        f"savedqueries?$select=savedqueryid,name&$filter=returnedtypecode eq '{logical(table)}' and querytype eq 0 and isdefault eq true"
    )
    return row["savedqueryid"] if row else None


# ----------------------------------------------------------------------------------------------------------------------
# Views


def view_xml(table: str, otc: int, columns: list[str]) -> tuple[str, str]:
    entity = logical(table)
    name = logical("Name")
    attrs = [logical(c) for c in columns]
    fetch = (
        f'<fetch version="1.0" output-format="xml-platform" mapping="logical" distinct="false">'
        f'<entity name="{entity}"><attribute name="{entity}id"/><attribute name="{name}"/>'
        + "".join(f'<attribute name="{a}"/>' for a in attrs)
        + f'<order attribute="{name}" descending="false"/>'
        f'<filter type="and"><condition attribute="statecode" operator="eq" value="0"/></filter></entity></fetch>'
    )
    layout = (
        f'<grid name="resultset" object="{otc}" jump="{name}" select="1" icon="1" preview="1">'
        f'<row name="result" id="{entity}id"><cell name="{name}" width="250"/>'
        + "".join(f'<cell name="{a}" width="150"/>' for a in attrs)
        + "</row></grid>"
    )
    return fetch, layout


def update_views(dv: Dataverse) -> None:
    for table, columns in VIEWS.items():
        entity = logical(table)
        meta = dv.get(f"EntityDefinitions(LogicalName='{entity}')?$select=ObjectTypeCode")
        view_id = default_view_id(dv, table)
        if not meta or not view_id:
            print(f"  view missing   {table}: table or default view not found, skipped")
            continue
        fetch, layout = view_xml(table, meta["ObjectTypeCode"], columns)
        dv.update("savedqueries", view_id, {"fetchxml": fetch, "layoutxml": layout})
        print(f"  view updated   {table}")


# ----------------------------------------------------------------------------------------------------------------------
# Forms


def cell_for_column(table: str, display: str) -> ET.Element | None:
    col = col_spec(table, display)
    name = logical(display)
    row = ET.Element("row")
    cell = ET.SubElement(row, "cell", {"id": guid(), "showlabel": "true", "locklevel": "0"})
    if col.kind == "memo":
        cell.set("rowspan", "4")
    labels = ET.SubElement(cell, "labels")
    ET.SubElement(labels, "label", {"description": display, "languagecode": "1033"})
    control = ET.SubElement(cell, "control", {"id": name, "classid": CLASSID[col.kind], "datafieldname": name, "disabled": "false"})
    if col.kind == "memo":
        control.set("uniqueid", guid())
    return row


def subgrid_row(label_text: str, child_table: str, lookup_display: str, view_id: str) -> ET.Element:
    child = logical(child_table)
    relationship = relationship_name(child_table, col_spec(child_table, lookup_display))
    row = ET.Element("row")
    cell = ET.SubElement(row, "cell", {"id": guid(), "showlabel": "true", "rowspan": "6", "colspan": "1", "auto": "false"})
    labels = ET.SubElement(cell, "labels")
    ET.SubElement(labels, "label", {"description": label_text, "languagecode": "1033"})
    control = ET.SubElement(
        cell, "control", {"id": f"grid_{child}", "classid": SUBGRID_CLASSID, "indicationOfSubgrid": "true", "uniqueid": guid()}
    )
    params = ET.SubElement(control, "parameters")
    for key, value in [
        ("ViewId", view_id),
        ("IsUserView", "false"),
        ("RelationshipName", relationship),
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
        ("RecordsPerPage", "10"),
        ("HeaderColorCode", "#F3F3F3"),
    ]:
        ET.SubElement(params, key).text = value
    return row


def new_tab(name: str, label_text: str) -> tuple[ET.Element, ET.Element]:
    tab = ET.Element(
        "tab", {"name": name, "id": guid(), "IsUserDefined": "1", "verticallayout": "true", "showlabel": "true", "expanded": "true"}
    )
    labels = ET.SubElement(tab, "labels")
    ET.SubElement(labels, "label", {"description": label_text, "languagecode": "1033"})
    columns = ET.SubElement(tab, "columns")
    column = ET.SubElement(columns, "column", {"width": "100%"})
    sections = ET.SubElement(column, "sections")
    section = ET.SubElement(
        sections,
        "section",
        {
            "name": f"{name}_section",
            "id": guid(),
            "showlabel": "false",
            "showbar": "false",
            "columns": "1",
            "labelwidth": "115",
            "celllabelalignment": "Left",
            "celllabelposition": "Left",
            "layout": "varwidth",
        },
    )
    slabels = ET.SubElement(section, "labels")
    ET.SubElement(slabels, "label", {"description": label_text, "languagecode": "1033"})
    rows = ET.SubElement(section, "rows")
    return tab, rows


def patch_formxml(formxml: str, table: str, view_ids: dict[str, str]) -> tuple[str, int, int]:
    root = ET.fromstring(formxml)
    tabs = root.find("tabs")
    if tabs is None:
        tabs = ET.SubElement(root, "tabs")
    first_rows = root.find("./tabs/tab/columns/column/sections/section/rows")
    if first_rows is None:
        tab, first_rows = new_tab("general", "General")
        tabs.insert(0, tab)
    present = {c.get("datafieldname") for c in root.iter("control") if c.get("datafieldname")}
    added = 0
    for display in FORMS[table]:
        if logical(display) in present:
            continue
        row = cell_for_column(table, display)
        if row is not None:
            first_rows.append(row)
            added += 1
    grids = 0
    if table in SUBGRIDS and root.find("./tabs/tab[@name='casefile']") is None:
        tab, rows = new_tab("casefile", "Case file")
        for label_text, child_table, lookup_display in SUBGRIDS[table]:
            if child_table in view_ids:
                rows.append(subgrid_row(label_text, child_table, lookup_display, view_ids[child_table]))
                grids += 1
        tabs.append(tab)
    return ET.tostring(root, encoding="unicode"), added, grids


def update_forms(dv: Dataverse) -> None:
    view_ids = {t: v for t in TABLES if (v := default_view_id(dv, t))}
    for table in FORMS:
        if table in design.DESIGNS:
            continue  # rebuilt from its design in design.apply()
        form = dv.first(f"systemforms?$select=formid,name,formxml&$filter=objecttypecode eq '{logical(table)}' and type eq 2")
        if not form:
            print(f"  form missing   {table}")
            continue
        xml, added, grids = patch_formxml(form["formxml"], table, view_ids)
        if added or grids:
            dv.update("systemforms", form["formid"], {"formxml": xml})
        print(f"  form {form['name']!r:14} {table}: +{added} columns, +{grids} subgrids")


def run(dv: Dataverse) -> None:
    print("views")
    update_views(dv)
    print("forms")
    update_forms(dv)
    design.apply(dv)
    print("publishing...")
    dv.publish_all()


def plan() -> None:
    print(f"{len(VIEWS)} views, {len(FORMS)} forms, {sum(len(g) for g in SUBGRIDS.values())} subgrids")


if __name__ == "__main__":
    run_step(run, __doc__, plan)
