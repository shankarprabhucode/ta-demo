"""One-off migration for ADR 0005, for an environment built before it (TA-Dev). New environments never need it.

Before ADR 0005, `ta_candidate` was one candidate on one requisition. It becomes the person, and `ta_application`
takes its place. The schema name is reused, so the old table must be gone before step 2 creates the new one;
otherwise step 2 would find "Candidate" already there and add columns to the old table.

What it does, in order:
  1. turns off every cloud flow that mentions ta_candidate, and deletes those Dataverse records as depending on it (steps
     7, 10 and 11 create or update them by name and turn them on);
  2. deletes the candidate-side rows: activity log rows about a candidate, scorecard items and scorecards, probes, evidence
     items and evidence versions, resumes, then the candidates (all synthetic; step 8 reseeds the demo requisition);
  3. removes what still points at the old table: lookup columns on forms, subgrids, view columns, the app menu entry;
  4. deletes the five Candidate lookup columns (Activity log, Resume, Evidence version, Kit question, Scorecard) and the
     old Candidate table, then publishes.
Requisitions, JDs, criteria, market briefs and kits stay. Anything it cannot remove is listed and it stops: the TA OS
code app, for one, until its old Candidate data source and the "TA - App record outcome" flow are removed and it is
pushed again (`pa app remove data-source --connector dataverse --name ta_candidate`, `pa app remove flow --flow-id ...`).

Then rebuild:  make build-env ENV_URL=... ACCOUNT=... FROM=2   (steps 2 to 8; add DEMO=1 for the ready-to-present state)

Usage: python provision/migrations/0005_candidate.py --env-url https://<org>.crm.dynamics.com [--account you@tenant] [--dry-run]
       --dry-run signs in and only reports what it would delete and change.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dv import Dataverse, connect, parser  # noqa: E402

OLD = "ta_candidate"
# The tables whose Candidate lookup moves to Application (entity set, logical name).
LOOKUPS = [
    ("ta_activitylogs", "ta_activitylog"),
    ("ta_resumes", "ta_resume"),
    ("ta_evidenceversions", "ta_evidenceversion"),
    ("ta_kitquestions", "ta_kitquestion"),
    ("ta_scorecards", "ta_scorecard"),
]
FORM, VIEW, SITEMAP, APP_MODULE, ENTITY, ATTRIBUTE, RELATIONSHIP, WORKFLOW = 60, 26, 62, 80, 1, 2, 10, 29


def old_table_exists(dv: Dataverse) -> bool:
    row = dv.get(f"EntityDefinitions(LogicalName='{OLD}')?$select=MetadataId&$expand=Attributes($select=LogicalName)")
    # The new Candidate has no Requisition lookup; the old one does.
    return bool(row) and any(a["LogicalName"] == "ta_requisition" for a in row.get("Attributes", []))


def flows(dv: Dataverse, dry: bool) -> None:
    rows = dv.get_all("workflows?$select=workflowid,name,statecode,clientdata&$filter=category eq 5")
    for f in rows:
        if OLD not in (f.get("clientdata") or ""):
            continue
        print(f"flow        off   {f['name']}")
        if not dry and f["statecode"] == 1:
            dv.update("workflows", f["workflowid"], {"statecode": 0})


def delete_rows(dv: Dataverse, entity_set: str, key: str, filter_: str, dry: bool) -> None:
    rows = dv.get_all(f"{entity_set}?$select={key}&$filter={filter_}")
    print(f"rows      {len(rows):>5}   {entity_set} where {filter_}")
    if dry:
        return
    for r in rows:
        dv.call("DELETE", f"{entity_set}({r[key]})", in_solution=False)


def has_old_lookup(dv: Dataverse, table: str) -> bool:
    return bool(dv.get(f"EntityDefinitions(LogicalName='{table}')/Attributes(LogicalName='{OLD}')?$select=MetadataId"))


def rows(dv: Dataverse, dry: bool) -> None:
    """Safe to rerun: a table whose old lookup is already gone has no candidate rows left to find."""
    has = "_ta_candidate_value ne null"
    if has_old_lookup(dv, "ta_activitylog"):
        delete_rows(dv, "ta_activitylogs", "ta_activitylogid", has, dry)
    if has_old_lookup(dv, "ta_scorecard"):
        for c in dv.get_all(f"ta_scorecards?$select=ta_scorecardid&$filter={has}"):
            delete_rows(dv, "ta_scorecarditems", "ta_scorecarditemid", f"_ta_scorecard_value eq {c['ta_scorecardid']}", dry)
        delete_rows(dv, "ta_scorecards", "ta_scorecardid", has, dry)
    if has_old_lookup(dv, "ta_kitquestion"):
        delete_rows(dv, "ta_kitquestions", "ta_kitquestionid", has, dry)
    if has_old_lookup(dv, "ta_evidenceversion"):
        for v in dv.get_all(f"ta_evidenceversions?$select=ta_evidenceversionid&$filter={has}"):
            delete_rows(dv, "ta_evidenceitems", "ta_evidenceitemid", f"_ta_evidenceversion_value eq {v['ta_evidenceversionid']}", dry)
        # A candidate's Current evidence and Current resume are cleared as these go (remove link); the candidates go last.
        delete_rows(dv, "ta_evidenceversions", "ta_evidenceversionid", has, dry)
    if has_old_lookup(dv, "ta_resume"):
        delete_rows(dv, "ta_resumes", "ta_resumeid", has, dry)
    delete_rows(dv, "ta_candidates", "ta_candidateid", "ta_candidateid ne null", dry)


def dependencies(dv: Dataverse, component_type: int, object_id: str) -> list[dict]:
    res = dv.get(f"RetrieveDependenciesForDelete(ObjectId={object_id},ComponentType={component_type})")
    return (res or {}).get("value", [])


def strip_form(xml: str, attrs: set[str]) -> str:
    """Remove the cells that hold an old-candidate lookup or a subgrid of old candidates."""

    def cell_uses_old(cell: str) -> bool:
        if any(re.search(rf'datafieldname="{a}"', cell) for a in attrs):
            return True
        return f"<TargetEntityType>{OLD}</TargetEntityType>" in cell

    xml = re.sub(r"<cell\b[^>]*/>|<cell\b.*?</cell>", lambda m: "" if cell_uses_old(m.group(0)) else m.group(0), xml, flags=re.S)
    # Header controls sit outside cells.
    for a in attrs:
        xml = re.sub(rf'<control\b[^>]*datafieldname="{a}"[^>]*/>', "", xml)
    return xml


def strip_subgrids(xml: str) -> str:
    return re.sub(r"<cell\b.*?</cell>", lambda m: "" if "<TargetEntityType>" in m.group(0) else m.group(0), xml, flags=re.S)


def strip_view(fetch: str, layout: str, attrs: set[str]) -> tuple[str, str]:
    for a in attrs:
        fetch = re.sub(rf'<attribute name="{a}"\s*/>', "", fetch)
        fetch = re.sub(rf'<condition attribute="{a}"[^>]*/>', "", fetch)
        fetch = re.sub(rf'<order attribute="{a}"[^>]*/>', "", fetch)
        layout = re.sub(rf'<cell name="{a}"[^>]*/>', "", layout)
    # Linked columns through the old table (e.g. ta_candidate.ta_queue) go with their link.
    fetch = re.sub(rf'<link-entity name="{OLD}".*?</link-entity>|<link-entity name="{OLD}"[^>]*/>', "", fetch, flags=re.S)
    layout = re.sub(r'<cell name="[a-z0-9_]+\.[a-z0-9_]+"[^>]*/>', lambda m: m.group(0) if OLD not in m.group(0) else "", layout)
    return fetch, layout


def strip_sitemap(xml: str) -> str:
    return re.sub(
        rf'<SubArea\b[^>]*(Entity="{OLD}"|etn={OLD}\b)[^>]*/>|<SubArea\b[^>]*(Entity="{OLD}"|etn={OLD}\b).*?</SubArea>', "", xml, flags=re.S
    )


def clear_dependents(dv: Dataverse, deps: list[dict], dry: bool, old_entity_id: str) -> list[str]:
    """Fix every dependent that is not part of the old table itself; returns what could not be fixed."""
    attrs = {OLD, "_ta_candidate_value"}
    left: list[str] = []
    seen: set[tuple[int, str]] = set()
    for d in deps:
        kind, oid = d["dependentcomponenttype"], d["dependentcomponentobjectid"]
        if (kind, oid) in seen:
            continue
        seen.add((kind, oid))
        if kind == FORM:
            form = dv.get(f"systemforms({oid})?$select=name,objecttypecode,formxml")
            if not form:
                continue
            print(f"form        strip {form['objecttypecode']} {form['name']!r}")
            if not dry:
                # The old table's own form goes with it, but its subgrids hold the lookups on other tables until then.
                xml = strip_subgrids(form["formxml"]) if form["objecttypecode"] == OLD else strip_form(form["formxml"], attrs)
                dv.update("systemforms", oid, {"formxml": xml})
        elif kind == VIEW:
            view = dv.get(f"savedqueries({oid})?$select=name,returnedtypecode,fetchxml,layoutxml,isdefault,iscustomizable")
            if not view or view["returnedtypecode"] == OLD:
                continue
            print(f"view        strip {view['returnedtypecode']} {view['name']!r}")
            if not dry:
                fetch, layout = strip_view(view["fetchxml"], view["layoutxml"], attrs)
                dv.update("savedqueries", oid, {"fetchxml": fetch, "layoutxml": layout})
        elif kind == SITEMAP:
            sm = dv.get(f"sitemaps({oid})?$select=sitemapname,sitemapxml")
            if not sm:
                continue
            print(f"sitemap     strip {sm['sitemapname']!r}")
            if not dry:
                dv.update("sitemaps", oid, {"sitemapxml": strip_sitemap(sm["sitemapxml"])})
        elif kind == APP_MODULE:
            app = dv.get(f"appmodules({oid})?$select=name,uniquename")
            print(f"app         drop  {OLD} from {app['name'] if app else oid}")
            if not dry:
                # The app's own menu first (step 4 writes it again), then the component, then publish the app: the
                # removal only counts once the app is published.
                for sm in dv.get_all(
                    f"sitemaps?$select=sitemapid,sitemapxml&$filter=sitemapnameunique eq '{app['uniquename'] if app else ''}'"
                ):
                    dv.update("sitemaps", sm["sitemapid"], {"sitemapxml": strip_sitemap(sm["sitemapxml"])})
                dv.call(
                    "POST",
                    "RemoveAppComponents",
                    {"AppId": oid, "Components": [{"@odata.type": "Microsoft.Dynamics.CRM.entity", "entityid": old_entity_id}]},
                    in_solution=False,
                )
                dv.call(
                    "POST",
                    "PublishXml",
                    {"ParameterXml": f"<importexportxml><appmodules><appmodule>{oid}</appmodule></appmodules></importexportxml>"},
                    in_solution=False,
                )
        elif kind == WORKFLOW:
            flow = dv.get(f"workflows({oid})?$select=name,category,statecode")
            if not flow or flow.get("category") != 5:
                left.append(f"process {flow['name'] if flow else oid} (not a cloud flow)")
                continue
            # Steps 7, 10 and 11 create it again by name with the new tables.
            print(f"flow        delete {flow['name']}")
            if not dry:
                if flow["statecode"] == 1:
                    dv.update("workflows", oid, {"statecode": 0})
                dv.call("DELETE", f"workflows({oid})", in_solution=False)
        elif kind in (ENTITY, ATTRIBUTE, RELATIONSHIP):
            continue  # parts of the tables themselves; deleted below
        else:
            left.append(f"component type {kind}, id {oid}")
    return left


def run(dv: Dataverse, dry: bool) -> None:
    if not old_table_exists(dv):
        print("nothing to do: there is no pre-ADR-0005 Candidate table (it is gone, or this environment is already migrated)")
        return
    entity = dv.get(f"EntityDefinitions(LogicalName='{OLD}')?$select=MetadataId")
    entity_id = entity["MetadataId"]
    print("1. flows")
    flows(dv, dry)
    print("2. rows")
    rows(dv, dry)
    print("3. what points at the old table")
    lookups = []
    for _, table in LOOKUPS:
        attr = dv.get(f"EntityDefinitions(LogicalName='{table}')/Attributes(LogicalName='{OLD}')?$select=MetadataId")
        if attr:
            lookups.append((table, attr["MetadataId"]))
    deps = [d for _, mid in lookups for d in dependencies(dv, ATTRIBUTE, mid)] + dependencies(dv, ENTITY, entity_id)
    left = clear_dependents(dv, deps, dry, entity_id)
    if left:
        print("\nSTOPPED: these still depend on the old table; remove them by hand, then run this again:")
        for item in left:
            print(f"  {item}")
        sys.exit(1)
    if dry:
        print("\ndry run: nothing deleted or changed")
        return
    dv.publish_all()
    print("4. delete")
    for table, _ in lookups:
        dv.call("DELETE", f"EntityDefinitions(LogicalName='{table}')/Attributes(LogicalName='{OLD}')", in_solution=False)
        print(f"column      deleted {table}.{OLD}")
    remaining = dependencies(dv, ENTITY, entity_id)
    left = clear_dependents(dv, remaining, dry, entity_id)
    if left:
        print("\nSTOPPED before deleting the table; still depends on it:")
        for item in left:
            print(f"  {item}")
        sys.exit(1)
    try:
        dv.call("DELETE", f"EntityDefinitions(LogicalName='{OLD}')", in_solution=False)
    except RuntimeError:
        # RemoveAppComponents answers 204 but on TA-Dev left the table in the model-driven app; the designer removes it.
        print(
            "\nSTOPPED: the TA OS model-driven app still lists the old Candidate table. In make.powerapps.com open the app "
            "TA OS in the app designer, remove the Candidate table (Data, or its Candidates page), Save and Publish, then run this again."
        )
        sys.exit(1)
    print(f"table       deleted {OLD} (old Candidate)")
    dv.publish_all()
    print("\nNext: make build-env ENV_URL=... ACCOUNT=... FROM=2 (add DEMO=1 for the ready-to-present state)")


def main() -> None:
    p = parser(__doc__)
    args = p.parse_args()
    dry = args.dry_run
    args.dry_run = False  # this step signs in even for a dry run: it reports from the environment
    try:
        run(connect(args), dry)
        print("done")
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
