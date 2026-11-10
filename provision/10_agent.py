"""Step 10: the Copilot Studio agent's tools, as agent flows in the TA OS solution.

Two read-only flows, each started by the agent ("When an agent calls the flow", kind Skills) with one text input, the
requisition code or role title, and answering with one text output ("Respond to the agent", synchronous):

  TA - Agent requisition summary    status, latest criteria / brief / kit versions, applications by candidate code and queue
  TA - Agent pending decisions      what is waiting for a person, and for whom
  TA - Agent create requisition     the New requisition form (cards/new-requisition.json): requisition + JD v1
  TA - Agent market research request  the web research message for a requisition, its query built here (ADR 0008)
  TA - Agent save market research   the agent's web research -> Market fetch, then Build market brief (ADR 0008)

The first two only list rows. The third is the one writer: it creates a requisition (status Draft, the requester as
hiring manager, opened to Draft by ta_Transition) and its JD version 1, and logs a Decision row; nothing else runs until someone chooses Extract
criteria. The agent itself never writes Dataverse and holds no logic (CLAUDE.md). Candidates are named by code only. The agent itself is made by hand in Copilot Studio (docs/build/05-teams-agent-cards.md): Microsoft
does not document creating one over the API.

Safe to rerun: an existing flow is replaced and turned on again.
Usage: python provision/10_agent.py --env-url https://<org>.crm.dynamics.com [--write-only]
"""

from __future__ import annotations

import importlib.util
import sys

from dv import Dataverse, StepSkipped, connect, parser


def _load_flows():
    spec = importlib.util.spec_from_file_location("flows07", __file__.replace("10_agent.py", "07_flows.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


F = _load_flows()
v, list_rows, condition, compose, select, filter_array, first = F.v, F.list_rows, F.condition, F.compose, F.select, F.filter_array, F.first

QUOTE, QUOTE_TWICE = "''''", "''''''"  # flow-expression literals for ' and '' (OData escaping)
QUERY = f"replace(trim(coalesce(triggerBody()?['text'], '')), {QUOTE}, {QUOTE_TWICE})"  # OData-escaped input
FOUND = "first(outputs('Find_requisition')?['body/value'])"
REQ_ID = f"{FOUND}?['ta_requisitionid']"
SCREENED = ["Strong evidence", "Mixed", "Unclear", "Needs review"]


def fmt(row_expr: str, column: str) -> str:
    return f"{row_expr}?['{column}@OData.Community.Display.V1.FormattedValue']"


REQUISITION_INPUT = {"text": ("Requisition", "The requisition code, such as REQ-1000, or words from its role title")}


def agent_trigger(inputs: dict[str, tuple[str, str]], required: list[str]) -> dict:
    """'When an agent calls the flow' with text inputs: key -> (title, description)."""
    return {
        "type": "Request",
        "kind": "Skills",
        "inputs": {
            "schema": {
                "type": "object",
                "properties": {
                    key: {
                        "title": title,
                        "type": "string",
                        "x-ms-dynamically-added": True,
                        "description": description,
                        "x-ms-content-hint": "TEXT",
                    }
                    for key, (title, description) in inputs.items()
                },
                "required": required,
            }
        },
    }


def respond(answer_expr: str) -> dict:
    return {
        "type": "Response",
        "kind": "Skills",
        "inputs": {
            "statusCode": 200,
            "body": {"answer": answer_expr},
            "schema": {"type": "object", "properties": {"answer": {"title": "answer", "x-ms-dynamically-added": True, "type": "string"}}},
        },
    }


def definition(actions: dict, inputs: dict[str, tuple[str, str]] = REQUISITION_INPUT, required: list[str] | None = None) -> dict:
    return {
        "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        "contentVersion": "1.0.0.0",
        "parameters": {
            "$connections": {"defaultValue": {}, "type": "Object"},
            "$authentication": {"defaultValue": {}, "type": "SecureObject"},
        },
        "triggers": {"manual": agent_trigger(inputs, required if required is not None else list(inputs))},
        "actions": actions,
    }


def latest(name: str, entity_set: str) -> tuple[str, dict]:
    return (name, list_rows(entity_set, f"_ta_requisition_value eq @{{{REQ_ID}}}", "ta_version desc", 1))


def version_line(label: str, list_action: str) -> str:
    row = f"first(outputs('{list_action}')?['body/value'])"
    return (
        f"if(empty(outputs('{list_action}')?['body/value']), '{label}: none yet', "
        f"concat('{label}: v', string({row}?['ta_version']), ' ', {fmt(row, 'ta_versionstatus')}))"
    )


# An application named by its candidate's code (C-0042): unique within a requisition.
CODE = "coalesce(item()?['_ta_candidate_value@OData.Community.Display.V1.FormattedValue'], item()?['ta_name'])"


def lookup_steps() -> list[tuple[str, dict]]:
    return [
        latest("List_criteria_versions", "ta_criteriaversions"),
        latest("List_briefs", "ta_marketbriefs"),
        latest("List_kits", "ta_interviewkits"),
        latest("List_jds", "ta_jdversions"),
        ("List_applications", list_rows("ta_applications", f"_ta_requisition_value eq @{{{REQ_ID}}}", "ta_name asc")),
    ]


def team_steps() -> list[tuple[str, dict]]:
    """The hiring team besides the primary people (ADR 0006), as "Name (role)"."""
    member = f"@concat(coalesce({fmt('item()', '_ta_user_value')}, 'Someone'), ' (', toLower(coalesce({fmt('item()', 'ta_teamrole')}, 'member')), ')')"
    return [
        ("List_team", list_rows("ta_hiringteammembers", f"_ta_requisition_value eq @{{{REQ_ID}}}", "ta_teamrole asc")),
        ("Select_team", select("@outputs('List_team')?['body/value']", member)),
    ]


# "People: A (primary hiring manager), B (primary recruiter), C (recruiter)": cards go to the primary people; the
# team sees the same work in the app.
PEOPLE_LINE = (
    f"concat('People: ', coalesce({fmt(FOUND, '_ta_hiringmanager_value')}, 'no hiring manager'), ' (primary hiring manager), ', "
    f"coalesce({fmt(FOUND, '_ta_recruiter_value')}, 'no recruiter'), ' (primary recruiter)', "
    "if(empty(body('Select_team')), '', concat(', ', join(body('Select_team'), ', '))))"
)


def find_and_branch(found_actions: list[tuple[str, dict]], answer_compose: str) -> dict:
    """Find the requisition by code or title; answer 'not found' or run found_actions and answer with their Compose."""
    not_found = "@{concat('No requisition matches \"', trim(coalesce(triggerBody()?['text'], '')), '\". Give a code such as REQ-1000.')}"
    return F.seq(
        [
            (
                "Find_requisition",
                list_rows(
                    "ta_requisitions", f"ta_requisitioncode eq '@{{{QUERY}}}' or contains(ta_name, '@{{{QUERY}}}')", "createdon desc", 1
                ),
            ),
            (
                "If_found",
                condition(
                    {"and": [{"greater": ["@length(outputs('Find_requisition')?['body/value'])", 0]}]},
                    [*found_actions, ("Respond_found", respond(f"@{{outputs('{answer_compose}')}}"))],
                    [("Respond_not_found", respond(not_found))],
                ),
            ),
        ]
    )


def flow_summary(req_link: str) -> dict:
    lines = select(
        "@outputs('List_applications')?['body/value']",
        f"@concat('- ', {CODE}, ': ', coalesce({fmt('item()', 'ta_queue')}, 'no queue'))",
    )
    answer = (
        "@{concat("
        f"'**', {FOUND}?['ta_requisitioncode'], ' · ', {FOUND}?['ta_name'], '**', decodeUriComponent('%0A'), "
        f"'Status: ', coalesce({fmt(FOUND, 'ta_status')}, 'none'), decodeUriComponent('%0A'), "
        f"{PEOPLE_LINE}, decodeUriComponent('%0A'), "
        f"{version_line('Criteria', 'List_criteria_versions')}, decodeUriComponent('%0A'), "
        f"{version_line('Market brief', 'List_briefs')}, decodeUriComponent('%0A'), "
        f"{version_line('Interview kit', 'List_kits')}, decodeUriComponent('%0A'), "
        "'Candidates (', string(length(body('Select_candidates'))), '):', decodeUriComponent('%0A'), "
        "join(body('Select_candidates'), decodeUriComponent('%0A')), decodeUriComponent('%0A'), "
        f"'Last run: ', coalesce({FOUND}?['ta_lastrun'], 'nothing yet'), decodeUriComponent('%0A'), "
        f"'Open in TA OS: {req_link}', {REQ_ID}"
        ")}"
    )
    found = [*lookup_steps(), *team_steps(), ("Select_candidates", lines), ("Compose_answer", compose(answer))]
    return definition(find_and_branch(found, "Compose_answer"))


def flow_pending(req_link: str) -> dict:
    proposed = v("Version status", "Proposed")
    screened = "or(" + ", ".join(f"equals(item()?['ta_queue'], {v('Queue', q)})" for q in SCREENED) + ")"

    def if_proposed(list_action: str, who: str, text: str) -> str:
        row = f"first(outputs('{list_action}')?['body/value'])"
        return (
            f"if(equals({row}?['ta_versionstatus'], {proposed}), "
            f"concat({who}, ': {text} v', string({row}?['ta_version']), decodeUriComponent('%0A')), '')"
        )

    manager = f"coalesce({fmt(FOUND, '_ta_hiringmanager_value')}, 'The hiring manager')"
    recruiter = f"coalesce({fmt(FOUND, '_ta_recruiter_value')}, 'The recruiter')"
    found = [
        *lookup_steps(),
        *team_steps(),
        (
            "List_outcomes",
            list_rows(
                "ta_activitylogs",
                f"_ta_requisition_value eq @{{{REQ_ID}}} and ta_kind eq {v('Log kind', 'Outcome')} and _ta_application_value ne null",
            ),
        ),
        ("Select_outcome_applications", select("@outputs('List_outcomes')?['body/value']", "@item()?['_ta_application_value']")),
        ("Filter_screened", filter_array("@outputs('List_applications')?['body/value']", f"@{screened}")),
        (
            "Filter_awaiting_outcome",
            filter_array(
                "@outputs('List_applications')?['body/value']",
                f"@and(equals(item()?['ta_queue'], {v('Queue', 'Interview')}), "
                "not(contains(body('Select_outcome_applications'), item()?['ta_applicationid'])))",
            ),
        ),
        ("Select_screened", select("@body('Filter_screened')", f"@concat({CODE}, ' (', {fmt('item()', 'ta_queue')}, ')')")),
        ("Select_awaiting", select("@body('Filter_awaiting_outcome')", f"@{CODE}")),
        (
            "Compose_items",
            compose(
                "@{concat("
                f"{if_proposed('List_jds', manager, 'approve optimized JD')}, "
                f"{if_proposed('List_criteria_versions', manager, 'review and lock criteria')}, "
                f"{if_proposed('List_briefs', recruiter, 'acknowledge market brief')}, "
                "if(empty(body('Select_screened')), '', "
                f"concat({recruiter}, ': move to interview or hold: ', join(body('Select_screened'), ', '), decodeUriComponent('%0A'))), "
                f"{if_proposed('List_kits', manager, 'publish interview kit')}, "
                "if(empty(body('Select_awaiting')), '', "
                f"concat({manager}, ': record the outcome once scorecards are in: ', join(body('Select_awaiting'), ', '), decodeUriComponent('%0A')))"
                ")}"
            ),
        ),
        (
            "Compose_answer",
            compose(
                "@{concat("
                f"'**', {FOUND}?['ta_requisitioncode'], '** pending decisions', decodeUriComponent('%0A'), "
                "if(empty(outputs('Compose_items')), 'Nothing is waiting for a person.', outputs('Compose_items')), "
                f"decodeUriComponent('%0A'), {PEOPLE_LINE}, '. Anyone on the team in that role can act in TA OS; cards go to the primary.', "
                f"decodeUriComponent('%0A'), 'Open in TA OS: {req_link}', {REQ_ID}"
                ")}"
            ),
        ),
    ]
    return definition(find_and_branch(found, "Compose_answer"))


# Copilot Studio lists only agent flows ("workflows") as tools, not Power Automate cloud flows.
AGENT_FLOW = {"modernflowtype": 1}  # CopilotStudioFlow

FORM_INPUTS = {
    "title": ("Role title", "The role title from the New requisition form"),
    "level": ("Level", "Junior, Mid, Senior, Lead or Principal"),
    "location": ("Location", "Where the role is based"),
    "jdText": ("Job description", "The job description text from the form"),
    "requester": ("Requester", "The signed-in user's principal name (System.User.PrincipalName)"),
}


def flow_create_requisition(req_link: str) -> dict:
    field = "trim(coalesce(triggerBody()?['{}'], ''))".format
    requester = "first(outputs('Get_requester')?['body/value'])?['systemuserid']"
    created = "outputs('Create_requisition')?['body/{}']".format
    code = created("ta_requisitioncode")
    missing = (
        "@{concat('The requisition was not created. Missing: ', "
        f"if(empty({field('title')}), 'role title ', ''), if(empty({field('jdText')}), 'job description', ''), '.')}}"
    )
    answer = (
        f"@{{concat('Created **', {code}, ' · ', {field('title')}, '** with you as hiring manager and JD v1. ', "
        "'Next: open it and choose Extract criteria.', decodeUriComponent('%0A'), "
        f"'Open in TA OS: {req_link}', {created('ta_requisitionid')})}}"
    )
    corr = "@{outputs('Compose_correlation')}"
    create = [
        ("Compose_correlation", compose("@{guid()}")),
        (
            "Get_requester",
            list_rows("systemusers", f"domainname eq '@{{replace({field('requester')}, {QUOTE}, {QUOTE_TWICE})}}'", None, 1),
        ),
        (
            "Create_requisition",
            F.create_row(
                "ta_requisitions",
                {
                    "ta_name": "@{" + F.truncate(field("title"), 200) + "}",
                    "ta_level": "@{" + F.truncate(field("level"), 50) + "}",
                    "ta_location": "@{" + F.truncate(field("location"), 100) + "}",
                    "ta_openedat": "@{utcNow()}",
                    "ta_hiringmanager@odata.bind": F.bind_or_null("systemusers", requester),
                    "ta_correlationid": corr,
                },
            ),
        ),
        # Its first status comes from the kernel like every other: Open (no status -> Draft), logged.
        (
            "Open_requisition",
            F.unbound_action(
                "ta_Transition",
                {
                    "Scope": "Requisition",
                    "TargetId": f"@{{{created('ta_requisitionid')}}}",
                    "Action": "Open",
                    "ActorId": f"@{{coalesce({requester}, '')}}",
                    "Source": "Card",
                    "Comment": "Opened from the New requisition form in Teams",
                    "CorrelationId": corr,
                },
            ),
        ),
        (
            "Create_jd_version",
            F.create_row(
                "ta_jdversions",
                {
                    "ta_name": f"@{{concat({code}, ' JD v1 original')}}",
                    "ta_requisition@odata.bind": f"/ta_requisitions(@{{{created('ta_requisitionid')}}})",
                    "ta_version": 1,
                    "ta_kind": "Original",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_text": "@{" + F.truncate(field("jdText"), 100000) + "}",
                    "ta_correlationid": corr,
                },
            ),
        ),
        (
            "Set_current_jd",
            F.update_row(
                "ta_requisitions",
                f"@{{{created('ta_requisitionid')}}}",
                {"ta_currentjdversion@odata.bind": "/ta_jdversions(@{outputs('Create_jd_version')?['body/ta_jdversionid']})"},
            ),
        ),
        (
            "Log_create",
            F.create_row(
                "ta_activitylogs",
                {
                    "ta_name": f"@{{concat('CreateRequisition ', {code}, ' at ', utcNow())}}",
                    "ta_requisition@odata.bind": f"/ta_requisitions(@{{{created('ta_requisitionid')}}})",
                    "ta_kind": v("Log kind", "Decision"),
                    "ta_action": "CreateRequisition",
                    "ta_artifact": "Requisition",
                    "ta_artifactid": f"@{{{created('ta_requisitionid')}}}",
                    "ta_artifactversion": 1,
                    "ta_actor@odata.bind": F.bind_or_null("systemusers", requester),
                    "ta_comment": "Created from the New requisition form in Teams",
                    "ta_source": v("Action source", "Card"),
                    "ta_occurredat": "@{utcNow()}",
                    "ta_correlationid": corr,
                },
            ),
        ),
        ("Respond_created", respond(answer)),
    ]
    actions = F.seq(
        [
            (
                "If_complete",
                condition(
                    {"and": [{"not": {"equals": [f"@{field('title')}", ""]}}, {"not": {"equals": [f"@{field('jdText')}", ""]}}]},
                    create,
                    [("Respond_missing", respond(missing))],
                ),
            )
        ]
    )
    return definition(actions, FORM_INPUTS, ["title", "jdText", "requester"])


def code_app_url(dv: Dataverse) -> str | None:
    """The TA OS code app's play URL from the ta_CodeAppUrl environment variable (set by step 11), if any."""
    definition = dv.first(
        "environmentvariabledefinitions?$select=environmentvariabledefinitionid,defaultvalue&$filter=schemaname eq 'ta_CodeAppUrl'"
    )
    if not definition:
        return None
    value = dv.first(
        "environmentvariablevalues?$select=value"
        f"&$filter=_environmentvariabledefinitionid_value eq {definition['environmentvariabledefinitionid']}"
    )
    return (value or {}).get("value") or definition.get("defaultvalue") or None


def requisition_link(dv: Dataverse | None) -> str:
    """Start of the "Open in TA OS" link; the requisition id follows. The code app's Home when it is set (ADR 0004)."""
    code_app = code_app_url(dv) if dv else None
    if code_app:
        return f"{code_app}?reqId="
    return f"{app_url(dv)}&pagetype=entityrecord&etn=ta_requisition&id="


def app_url(dv: Dataverse | None) -> str:
    if dv is None:
        return "https://<org>.crm.dynamics.com/main.aspx?appid=<app>"
    app = dv.first("appmodules?$select=appmoduleid&$filter=uniquename eq 'ta_taos'") or dv.first(
        "appmodules?$select=appmoduleid&$filter=name eq 'TA OS'"
    )
    if not app:
        raise StepSkipped("the TA OS app was not found; run step 4 first")
    return f"{dv.env_url}/main.aspx?appid={app['appmoduleid']}"


# ---------------------------------------------------------------------------------------------------------------------
# Market research in Teams (ADR 0008). The Teams assistant runs on the GitHub Copilot harness, which a cloud flow cannot
# call, so the agent does the research when a person asks it to, through two tools: one hands it the research message
# built from the requisition (rule 8: the query comes from the flow, never from the chat), the other saves its answer.
# Saving starts TA - Build market brief, which extracts, verifies (ta_VerifyMarket) and writes the brief.

MARKET_MESSAGE = (F.REPO / "prompts/agent/market-research.v1.txt").read_text()
MARKET_SOURCE = "TA OS assistant (Teams, web search)"
RESEARCH_INPUTS = {
    "text": ("Requisition", "The requisition code, such as REQ-1000, or words from its role title"),
    "research": ("Research", "Your whole web research answer, unchanged: one line per figure as the research message asked"),
}


def market_query_steps() -> list[tuple[str, dict]]:
    """The query, built here from the requisition and its latest criteria version's must-have names only."""
    version = f"coalesce({first('List_criteria_versions', 'ta_criteriaversionid')}, '00000000-0000-0000-0000-000000000000')"
    must = v("Criterion type", "Must have")
    query = {
        "role": f"@{FOUND}?['ta_name']",
        "level": f"@{FOUND}?['ta_level']",
        "location": f"@{FOUND}?['ta_location']",
        "must_have_skills": "@body('Select_skills')",
    }
    return [
        latest("List_criteria_versions", "ta_criteriaversions"),
        (
            "List_criteria",
            list_rows(
                "ta_criterions",
                f"_ta_criteriaversion_value eq @{{{version}}} and ta_includedinlock eq true and ta_criteriontype eq {must}",
                "ta_ordinal asc",
            ),
        ),
        ("Select_skills", select("@outputs('List_criteria')?['body/value']", "@item()?['ta_name']")),
        ("Compose_query", compose(query)),
    ]


def flow_market_request() -> dict:
    code = f"{FOUND}?['ta_requisitioncode']"
    message = MARKET_MESSAGE.replace("{query_json}", "@{string(outputs('Compose_query'))}") + (
        '\nWhen you have the answer, call the tool "TA - Agent save market research" with Requisition = '
        f"@{{{code}}} and Research = your whole answer, unchanged. Then tell the user it is saved and that TA OS checks "
        "every figure against its source before the market brief uses it."
    )
    found = [*market_query_steps(), ("Compose_answer", compose(message))]
    return definition(find_and_branch(found, "Compose_answer"))


def flow_market_save(req_link: str) -> dict:
    research = "trim(coalesce(triggerBody()?['research'], ''))"
    code = f"{FOUND}?['ta_requisitioncode']"
    saved = (
        f"@{{concat('Saved the web research for ', {code}, '. TA OS is checking each figure against its source; the market brief ', "
        "'appears on the Market tab in a few minutes. Figures that cannot be verified are dropped.', decodeUriComponent('%0A'), "
        f"'Open in TA OS: {req_link}', {REQ_ID})}}"
    )
    save = [
        *market_query_steps(),
        (
            "Create_fetch",
            F.create_row(
                "ta_marketfetches",
                {
                    "ta_name": f"@{{{code}}} market fetch @{{formatDateTime(utcNow(), 'yyyy-MM-dd HH:mm')}}",
                    "ta_requisition@odata.bind": F.bind("ta_requisitions", REQ_ID),
                    "ta_criteriaversion@odata.bind": F.bind_or_null(
                        "ta_criteriaversions", first("List_criteria_versions", "ta_criteriaversionid")
                    ),
                    "ta_query": "@{" + F.truncate("string(outputs('Compose_query'))", 1000) + "}",
                    "ta_fetchedat": "@{utcNow()}",
                    "ta_source": MARKET_SOURCE,
                    "ta_researchtext": "@{" + F.truncate(research, 100000) + "}",
                    "ta_correlationid": "@{guid()}",
                },
            ),
        ),
        # The button flow does the rest: TA Market fetch v1, ta_VerifyMarket, TA Market brief v2.
        (
            "Start_brief",
            F.update_row("ta_requisitions", f"@{{{REQ_ID}}}", {"ta_requestedaction": v("Requested action", "Build market brief")}),
        ),
        ("Compose_answer", compose(saved)),
    ]
    empty = [("Compose_empty", compose("Nothing saved: the research was empty. Run the research again and pass the whole answer."))]
    found = [
        (
            "If_research",
            condition({"and": [{"equals": [f"@empty({research})", False]}]}, save, empty),
        ),
        ("Compose_reply", compose("@{coalesce(outputs('Compose_answer'), outputs('Compose_empty'))}")),
    ]
    return definition(find_and_branch(found, "Compose_reply"), RESEARCH_INPUTS)


def build_all(url: str) -> list[tuple[str, str, dict]]:
    return [
        (
            "TA - Agent requisition summary",
            "Agent tool (read only): status, latest criteria / brief / kit versions and candidates by queue for one requisition",
            flow_summary(url),
        ),
        (
            "TA - Agent pending decisions",
            "Agent tool (read only): the decisions waiting for a person on one requisition, and for whom",
            flow_pending(url),
        ),
        (
            "TA - Agent create requisition",
            "Agent tool (writes): the New requisition form -> requisition (Draft, requester as hiring manager) + JD v1",
            flow_create_requisition(url),
        ),
        (
            "TA - Agent market research request",
            "Agent tool (read only): the web research message for one requisition, with its query built from the role and must-haves (ADR 0008)",
            flow_market_request(),
        ),
        (
            "TA - Agent save market research",
            "Agent tool (writes): the agent's web research -> Market fetch, then Build market brief checks and uses it (ADR 0008)",
            flow_market_save(url),
        ),
    ]


def run(dv: Dataverse) -> None:
    connection_id = F.ensure_connection_reference(dv)
    for name, description, defn in build_all(requisition_link(dv)):
        F.upsert_flow(dv, name, description, defn, bool(connection_id), row=AGENT_FLOW)


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--write-only", action="store_true", help="Generate the JSON into provision/generated/ without signing in")
    args = p.parse_args()
    print("3 agent flows: requisition summary, pending decisions, create requisition")
    if args.write_only:
        for name, description, defn in build_all(requisition_link(None)):
            F.upsert_flow(None, name, description, defn, False)
        return
    if args.dry_run:
        return
    try:
        run(connect(args))
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
