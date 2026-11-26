"""Step 4: the model-driven app "TA OS": navigation (sitemap) and the tables it shows.

Run after 03_views_forms.py. If the app does not exist the step tries to create it with the minimal body Microsoft
documents (name, uniquename, webresourceid). If the environment refuses that (0x8005011F has been seen), create the
app once in the maker portal (Apps > New app > Model-driven, name "TA OS", save) and rerun: the step then fills it.
Safe to rerun: the sitemap is rewritten; tables already in the app are not added twice.
Usage: python provision/04_app.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

import re
from xml.sax.saxutils import quoteattr

from dv import Dataverse, StepSkipped, logical, run_step
from model import TABLES

APP_NAME = "TA OS"
APP_UNIQUE = "ta_TAOS"
DEFAULT_ICON = "953b9fac-1e5e-e611-80d6-00155ded156f"  # the default app icon web resource Microsoft ships

# The menu. Everything belongs to a requisition and is reached from its tabs; the menu only adds what cuts across
# requisitions for one role. An entry is (title, table) for the table's list, or (title, table, view name) to open a
# work-list view from design.VIEWS (created in step 3).
NAV: list[tuple[str, list[tuple[str, ...]]]] = [
    (
        "Work",
        [
            ("Requisitions", "Requisition"),
            ("Applications to review", "Application", "TA OS: applications to review"),
            ("Candidates", "Candidate"),
            ("Open requisition matches", "Requisition match"),
            ("My scorecards", "Scorecard", "TA OS: my scorecards to submit"),
            ("Interviews", "Interview"),
            ("Interview levels", "Interview level"),
        ],
    ),
    (
        "Reference",
        [
            ("Market fetches", "Market fetch"),
            ("Market data", "Market data point"),
            ("Watchlist", "Watchlist entry"),
            ("Screening questions", "Screening question"),
            ("Activity log", "Activity log"),
        ],
    ),
    ("Inbox", [("Inbox messages", "Inbox message"), ("Inbox sources", "Inbox source")]),
    ("Video interviews", [("Video interviews", "Video interview"), ("Video answers", "Video answer")]),
]

# App-level overrides of Microsoft's AI form features. Off: no TA OS form is filled from pasted text or dropped files
# (requisitions come from the New requisition form; resumes go through Parse resume and the kernel's redaction, and a
# resume pasted into a form would skip it). Number settings: 0 default, 1 on, 2 off; yes/no settings: true/false.
APP_SETTINGS: dict[str, str] = {
    "FormFillBarUXEnabled": "2",  # Form fill assist toolbar
    "FormFillFileUploadEnabled": "2",  # "Drop files"
}  # Smart paste (FormPredictSmartPasteEnabled) is environment-wide only; it lives on the toolbar, so it goes with it.

COMPONENT_ENTITY = 1
COMPONENT_SITEMAP = 62


def sitemap_xml(view_urls: dict[str, str] | None = None) -> str:
    """The sitemap; view_urls maps a work-list view name to its URL (an entry whose view is missing falls back to the table)."""
    view_urls = view_urls or {}
    groups = ""
    for group_title, items in NAV:
        subareas = ""
        for item in items:
            title, table = item[0], item[1]
            url = view_urls.get(item[2]) if len(item) > 2 else None
            sub_id = "sub_" + re.sub(r"[^a-z0-9]+", "_", title.lower()).strip("_")  # stable across runs
            # A work list opens its view by URL; a plain entry opens the table's list.
            target = f"Url={quoteattr(url)}" if url else f'Entity="{logical(table)}"'
            subareas += f'<SubArea Id="{sub_id}" {target}><Titles><Title LCID="1033" Title={quoteattr(title)}/></Titles></SubArea>'
        groups += (
            f'<Group Id="group_{re.sub(r"[^a-z0-9]+", "_", group_title.lower()).strip("_")}" IntroducedVersion="7.0.0.0"><Titles><Title LCID="1033" Title={quoteattr(group_title)}/></Titles>'
            f"{subareas}</Group>"
        )
    return (
        '<SiteMap IntroducedVersion="7.0.0.0"><Area Id="area_taos" ShowGroups="true" IntroducedVersion="7.0.0.0">'
        f'<Titles><Title LCID="1033" Title="TA OS"/></Titles>{groups}</Area></SiteMap>'
    )


def work_list_urls(dv: Dataverse, app_id: str) -> dict[str, str]:
    """URL of each work-list view the menu opens (main.aspx with the view id); missing views are reported and skipped."""
    urls: dict[str, str] = {}
    for _, items in NAV:
        for item in items:
            if len(item) < 3:
                continue
            row = dv.first(f"savedqueries?$select=savedqueryid&$filter=returnedtypecode eq '{logical(item[1])}' and name eq '{item[2]}'")
            if not row:
                print(f"  view missing   {item[2]}: run step 3 first; the menu opens the table's list instead")
                continue
            urls[item[2]] = (
                f"/main.aspx?appid={app_id}&pagetype=entitylist&etn={logical(item[1])}&viewid={row['savedqueryid']}&viewtype=1039"
            )
    return urls


def ensure_app_settings(dv: Dataverse, app_id: str) -> None:
    for name, value in APP_SETTINGS.items():
        definition = dv.first(f"settingdefinitions?$select=settingdefinitionid&$filter=uniquename eq '{name}'")
        if not definition:
            print(f"  setting        {name}: not in this environment, skipped")
            continue
        definition_id = definition["settingdefinitionid"]
        row = dv.first(
            f"appsettings?$select=appsettingid,value&$filter=_parentappmoduleid_value eq {app_id} and _settingdefinitionid_value eq {definition_id}"
        )
        if row:
            if row.get("value") != value:
                dv.update("appsettings", row["appsettingid"], {"value": value})
        else:
            dv.create(
                "appsettings",
                {
                    "uniquename": f"{APP_UNIQUE}_{name}",
                    "value": value,
                    "settingdefinitionid@odata.bind": f"/settingdefinitions({definition_id})",
                    "parentappmoduleid@odata.bind": f"/appmodules({app_id})",
                },
                in_solution=True,
            )
        print(f"  setting        {name} = {value}")


def find_app(dv: Dataverse) -> dict | None:
    apps = dv.get_all("appmodules?$select=appmoduleid,appmoduleidunique,name,uniquename")
    for app in apps:
        if app["name"].strip().lower() == APP_NAME.lower() or app["uniquename"].lower() in (APP_UNIQUE.lower(), "taos"):
            return app
    print("apps in environment: " + (", ".join(f"{a['name']} ({a['uniquename']})" for a in apps) or "none"))
    return None


def try_create_app(dv: Dataverse) -> dict | None:
    icon = DEFAULT_ICON
    if not dv.exists(f"webresourceset({DEFAULT_ICON})?$select=webresourceid"):
        row = dv.first("webresourceset?$select=webresourceid&$filter=(webresourcetype eq 5 or webresourcetype eq 11)&$orderby=name&$top=1")
        icon = row["webresourceid"] if row else DEFAULT_ICON
    body = {"name": APP_NAME, "uniquename": "TAOS", "description": "Recruitment agents POC", "webresourceid": icon}
    for in_solution in (True, False):
        try:
            dv.create("appmodules", body, in_solution=in_solution)
            print("app created     TA OS")
            return find_app(dv)
        except RuntimeError as exc:
            print(f"  app create failed ({'in solution' if in_solution else 'no solution header'}): {exc}")
    return None


def components(dv: Dataverse, app: dict) -> list[dict]:
    return dv.get_all(f"appmodulecomponents?$select=objectid,componenttype&$filter=_appmoduleidunique_value eq {app['appmoduleidunique']}")


def run(dv: Dataverse) -> None:
    app = find_app(dv) or try_create_app(dv)
    if not app:
        raise StepSkipped(
            "the app could not be created over the API. In make.powerapps.com: Apps > New app > Model-driven, name 'TA OS', "
            "Save (no pages needed). Then rerun this step: it adds navigation and tables."
        )
    app_id = app["appmoduleid"]
    print(f"app             {app['name']} ({app['uniquename']})")
    view_urls = work_list_urls(dv, app_id)
    ensure_app_settings(dv, app_id)

    present = components(dv, app)
    sitemap_ids = [c["objectid"] for c in present if c["componenttype"] == COMPONENT_SITEMAP]
    if sitemap_ids:
        dv.update("sitemaps", sitemap_ids[0], {"sitemapxml": sitemap_xml(view_urls)})
        print("sitemap updated")
        new_components: list[dict] = []
    else:
        row = dv.first("sitemaps?$select=sitemapid&$filter=sitemapnameunique eq 'ta_taos_sitemap'")
        sitemap_id = row["sitemapid"] if row else None
        if sitemap_id:
            dv.update("sitemaps", sitemap_id, {"sitemapxml": sitemap_xml(view_urls)})
        else:
            sitemap_id = dv.create(
                "sitemaps",
                {"sitemapname": "TA OS", "sitemapnameunique": "ta_taos_sitemap", "sitemapxml": sitemap_xml(view_urls), "isappaware": True},
                True,
            )
        print("sitemap created")
        new_components = [{"@odata.type": "Microsoft.Dynamics.CRM.sitemap", "sitemapid": sitemap_id}]

    # The sitemap must be in the solution as well as in the app, or the exported solution fails to import elsewhere
    # (solution checker: meta-include-missingunmanageddependencies). Adding a component already there is a no-op.
    for sid in sitemap_ids or [c["sitemapid"] for c in new_components]:
        dv.call(
            "POST",
            "AddSolutionComponent",
            {"ComponentId": sid, "ComponentType": COMPONENT_SITEMAP, "SolutionUniqueName": dv.solution, "AddRequiredComponents": False},
            in_solution=False,
        )
    print("sitemap in solution")

    present_entities = {c["objectid"].lower() for c in present if c["componenttype"] == COMPONENT_ENTITY}
    added = 0
    for table in TABLES:
        meta = dv.get(f"EntityDefinitions(LogicalName='{logical(table)}')?$select=MetadataId")
        if meta and meta["MetadataId"].lower() not in present_entities:
            new_components.append({"@odata.type": "Microsoft.Dynamics.CRM.entity", "entityid": meta["MetadataId"]})
            added += 1
    if new_components:
        dv.call("POST", "AddAppComponents", {"AppId": app_id, "Components": new_components}, in_solution=False)
    print(f"app components  +{added} tables")

    dv.call(
        "POST",
        "PublishXml",
        {"ParameterXml": f"<importexportxml><appmodules><appmodule>{app_id}</appmodule></appmodules></importexportxml>"},
        in_solution=False,
    )
    print("app published")
    result = dv.get(f"ValidateApp(AppModuleId={app_id})")
    if result:
        issues = result.get("AppValidationResponse", {}).get("ValidationIssueList", [])
        for issue in issues:
            print(f"  {issue.get('ErrorType')}: {issue.get('Message')} ({issue.get('DisplayName')})")
        print("app valid" if not issues else f"app has {len(issues)} validation notes")
    print(f"open: {dv.env_url}/main.aspx?appid={app_id}")


def plan() -> None:
    print(f"app {APP_NAME}: {sum(len(i) for _, i in NAV)} navigation items, {len(TABLES)} tables")


if __name__ == "__main__":
    run_step(run, __doc__, plan)
