"""Step 7: the five button flows, generated from flows/README.md and created as rows in the workflow table.

Each flow starts when a person picks a value in "Requested action" on a Requisition (or Resume) and saves. The flow
does its work, writes the result or the error into "Last run", and clears "Requested action".

  Requested action        Flow                        Reads                        Writes
  Extract criteria        TA - Extract criteria       latest JD version            Criteria version + Criteria
  (JD file uploaded)      TA - Auto read JD file      Source file (text recog.)    JD text, which starts Extract criteria
  Build market brief      TA - Build market brief     must-have criteria, data     Market brief + Findings
  Parse resume (Resume)   TA - Parse resume           Original file                Parsed text, then ta_Redact
  Run matching            TA - Run matching           criteria, redacted resumes   Evidence version + items per application
  Build interview kit     TA - Build interview kit    criteria, evidence gaps      Interview kit + questions + probes

Every card is the Microsoft Dataverse connector, including the AI Builder ones (operation ids
aibuilderpredict_customprompt and aibuilderpredict_textrecognition, as the designer writes them). The flows share one
connection reference, ta_dataverse, which this step creates. A person assigns a connection to it once per
environment: Power Automate > Solutions > TA OS > Connection references > ta_dataverse > pick or create the Dataverse
connection, then turn the flows on (or rerun this step, which turns them on).

Status, queues, redaction and quote checks are the kernel's (step 9): the flows call ta_Transition, ta_Redact and
ta_Screen and never write Status or Queue themselves. Run step 9 first; this step stops if the kernel is missing.

Safe to rerun: an existing flow is turned off, its definition replaced, and turned on again.
Usage: python provision/07_flows.py --env-url https://<org>.crm.dynamics.com [--dump NAME] [--write-only]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from dv import REPO, Dataverse, StepSkipped, choice_value, connect, logical, parser

GENERATED = Path(__file__).resolve().parent / "generated"
SCHEMAS = REPO / "schemas"
MODEL_LABEL = "AI Builder GPT"
DV_API = "/providers/Microsoft.PowerApps/apis/shared_commondataserviceforapps"
DV_CONN = "shared_commondataserviceforapps"
CONNECTION_REFERENCE = "ta_dataverse"
AI_METADATA = {
    "flowSystemMetadata": {
        "portalOperationApiDisplayNameOverride": "AI Builder",
        "portalOperationIconOverride": "https://content.powerapps.com/resource/makerx/static/pauto/images/designeroperations/aiBuilderNew.51dbdb6b.png",
        "portalOperationBrandColorOverride": "#0A76C4",
        "portalOperationApiTierOverride": "Standard",
        "portalOperationGroup": "aibuilder",
    }
}
# The prompt's answer: the text parsed as JSON. (structuredOutput carries "@odata.type" annotations on every object,
# which the schemas' additionalProperties: false rejects; the text is the same JSON without them.)
PROMPT_RESULT = "@json(outputs('{a}')?['body/responsev2/predictionOutput/text'])"
# The text recognition model returns the whole text in predictionOutput.fullText (checked against the model directly).
OCR_TEXT = "@{outputs('Recognize_text')?['body/responsev2/predictionOutput/fullText']}"

REQ = "@{triggerOutputs()?['body/ta_requisitionid']}"
REQ_RAW = "triggerOutputs()?['body/ta_requisitionid']"
REQ_CODE = "@{triggerOutputs()?['body/ta_requisitioncode']}"
CORR = "@{triggerOutputs()?['body/ta_correlationid']}"
NOW = "@{utcNow()}"


def v(choice: str, item: str) -> int:
    return choice_value(choice, item)


# ---------------------------------------------------------------------------------------------------------------------
# Building blocks


def dv_action(op: str, params: dict, metadata: dict | None = None) -> dict:
    action = {
        "type": "OpenApiConnection",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": op},
            "parameters": params,
            "authentication": "@parameters('$authentication')",
        },
    }
    if metadata:
        action["metadata"] = metadata
    return action


def list_rows(entity_set: str, filter_: str, orderby: str | None = None, top: int | None = None) -> dict:
    params: dict = {"entityName": entity_set, "$filter": filter_}
    if orderby:
        params["$orderby"] = orderby
    if top:
        params["$top"] = top
    return dv_action("ListRecords", params)


def create_row(entity_set: str, item: dict) -> dict:
    return dv_action("CreateRecord", {"entityName": entity_set, **{f"item/{k}": val for k, val in item.items()}})


def update_row(entity_set: str, record_id: str, item: dict) -> dict:
    return dv_action("UpdateRecord", {"entityName": entity_set, "recordId": record_id, **{f"item/{k}": val for k, val in item.items()}})


def unbound_action(action_name: str, item: dict) -> dict:
    return dv_action("PerformUnboundAction", {"actionName": action_name, **{f"item/{k}": val for k, val in item.items()}})


def supersede_open(entity_set: str, id_column: str, created: str) -> list[tuple[str, dict]]:
    """Before the new version is proposed, older versions still open for review (Proposed or Draft) become Superseded,
    so an old card cannot lock, acknowledge or publish stale work."""
    new_id = f"outputs('{created}')?['body/{id_column}']"
    return [
        (
            "List_open_versions",
            list_rows(
                entity_set,
                f"_ta_requisition_value eq {REQ} and {id_column} ne @{{{new_id}}} "
                f"and (ta_versionstatus eq {v('Version status', 'Proposed')} or ta_versionstatus eq {v('Version status', 'Draft')})",
            ),
        ),
        (
            "For_each_open_version",
            foreach(
                "@outputs('List_open_versions')?['body/value']",
                [
                    (
                        "Supersede_version",
                        update_row(
                            entity_set,
                            f"@{{items('For_each_open_version')?['{id_column}']}}",
                            {"ta_versionstatus": v("Version status", "Superseded")},
                        ),
                    )
                ],
            ),
        ),
    ]


def mark_proposed(entity_set: str, id_expr: str) -> tuple[str, dict]:
    """Last step of an AI flow: the artifact is complete, so it becomes Proposed. Its card flow fires on that change."""
    return ("Mark_proposed", update_row(entity_set, f"@{{{id_expr}}}", {"ta_versionstatus": v("Version status", "Proposed")}))


def advance(target: str) -> tuple[str, dict]:
    """First step of a requisition flow: ta_Transition moves the requisition forward to `target`, or refuses before any
    work is done (criteria not locked, or the requisition is already past it). The person who clicked is the actor."""
    return (
        "Advance_status",
        unbound_action(
            "ta_Transition",
            {
                "Scope": "Requisition",
                "TargetId": REQ,
                "Action": "Advance",
                "To": target,
                "ActorId": "@{triggerOutputs()?['body/_modifiedby_value']}",
                "Source": "Flow",
                "CorrelationId": CORR,
            },
        ),
    )


def download_file(entity_set: str, record_id: str, column: str) -> dict:
    return dv_action("GetEntityFileImageFieldContent", {"entityName": entity_set, "recordId": record_id, "fileImageFieldName": column})


def run_prompt(prompt_id: str, inputs: dict[str, str]) -> dict:
    """The AI Builder "Run a prompt" card: recordId is the prompt's msdyn_aimodel id, inputs are item/requestv2/<name>."""
    return dv_action(
        "aibuilderpredict_customprompt", {"recordId": prompt_id, **{f"item/requestv2/{k}": val for k, val in inputs.items()}}, AI_METADATA
    )


def recognize_text(ocr_model_id: str, base64_expr: str) -> dict:
    return dv_action(
        "aibuilderpredict_textrecognition", {"recordId": ocr_model_id, "item/requestv2/base64Encoded": base64_expr}, AI_METADATA
    )


def row_trigger(entity: str, column: str, requested: str) -> dict:
    """A button: the row's Requested action set to `requested`. One run at a time per flow; definition() adds the guard
    that ends a duplicate run (Dataverse can deliver one change twice) before it does any work."""
    return {
        "type": "OpenApiConnectionWebhook",
        "runtimeConfiguration": {"concurrency": {"runs": 1}},
        "x-ta-button": {"entity": entity, "column": column, "requested": requested},
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 3,
                "subscriptionRequest/entityname": entity,
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": column,
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [{"expression": f"@equals(triggerOutputs()?['body/{column}'], {v('Requested action', requested)})"}],
    }


def parse_json(prompt_action: str, schema_file: str) -> dict:
    schema = json.loads((SCHEMAS / schema_file).read_text())
    schema.pop("$schema", None)
    schema.pop("title", None)
    return {"type": "ParseJson", "inputs": {"content": PROMPT_RESULT.format(a=prompt_action), "schema": schema}}


def compose(value) -> dict:
    return {"type": "Compose", "inputs": value}


def select(from_: str, mapping) -> dict:
    return {"type": "Select", "inputs": {"from": from_, "select": mapping}}


def filter_array(from_: str, where: str) -> dict:
    return {"type": "Query", "inputs": {"from": from_, "where": where}}


def numbered(array_expr: str) -> dict:
    """Select that copies each item of an array and adds "ordinal" (1, 2, ...). Foreach has no index function
    (iterationIndexes works only in Until loops), so loops that need a position iterate over this instead."""
    return select(
        f"@range(0, length(coalesce({array_expr}, json('[]'))))", f"@addProperty({array_expr}[item()], 'ordinal', add(item(), 1))"
    )


def foreach(over: str, actions: list[tuple[str, dict]]) -> dict:
    return {"type": "Foreach", "foreach": over, "actions": seq(actions), "runtimeConfiguration": {"concurrency": {"repetitions": 1}}}


def condition(expr: dict, actions: list[tuple[str, dict]], else_actions: list[tuple[str, dict]] | None = None) -> dict:
    return {"type": "If", "expression": expr, "actions": seq(actions), "else": {"actions": seq(else_actions or [])}}


def scope(actions: list[tuple[str, dict]]) -> dict:
    return {"type": "Scope", "actions": seq(actions)}


def seq(actions: list[tuple[str, dict]]) -> dict:
    """Chain actions so each runs after the previous one succeeded."""
    out: dict = {}
    prev = None
    for name, action in actions:
        action = dict(action)
        action["runAfter"] = {prev: ["Succeeded"]} if prev else {}
        out[name] = action
        prev = name
    return out


def choice_expr(field: str, mapping: dict[str, int], default: int) -> str:
    expr = str(default)
    for key, value in reversed(list(mapping.items())):
        expr = f"if(equals({field},'{key}'),{value},{expr})"
    return "@" + expr


def first(list_action: str, field: str) -> str:
    return f"first(outputs('{list_action}')?['body/value'])?['{field}']"


def bind(entity_set: str, id_expr: str) -> str:
    return f"/{entity_set}(@{{{id_expr}}})"


def bind_or_null(entity_set: str, id_expr: str) -> str:
    return f"@if(empty({id_expr}), null, concat('/{entity_set}(', {id_expr}, ')'))"


def known_id(id_expr: str, ids_expr: str) -> str:
    """The id the model returned, or '' when it is not one of the ids it was given (a shortened or invented GUID)."""
    return f"if(contains({ids_expr}, coalesce({id_expr}, '')), {id_expr}, '')"


def odata_text(expr: str) -> str:
    """A value for inside '...' in an OData filter: an apostrophe is doubled."""
    return f"replace(coalesce({expr}, ''), {QUOTE}, {QUOTE_TWICE})"


QUOTE, QUOTE_TWICE = "''''", "''''''"  # flow-expression literals for ' and ''


def stop_if(name: str, when: str, entity_set: str, record_id: str, title: str, message: str) -> tuple[str, dict]:
    """Stop the run before any work: write the reason to Last run, clear the call to action, end the run as cancelled."""
    return (
        name,
        condition(
            {"and": [{"equals": [when, True]}]},
            [
                (
                    "Explain_" + name,
                    update_row(entity_set, record_id, {"ta_requestedaction": None, "ta_lastrun": f"{title}: {message} at {NOW}"}),
                ),
                ("Stop_" + name, {"type": "Terminate", "inputs": {"runStatus": "Cancelled"}}),
            ],
        ),
    )


def truncate(expr: str, n: int) -> str:
    # take() keeps the first n characters and, unlike substring(), accepts an empty or shorter string.
    return f"take(coalesce({expr}, ''), {n})"


def next_version(list_action: str) -> str:
    return f"@add(coalesce({first(list_action, 'ta_version')}, 0), 1)"


def finish(
    entity_set: str, record_id: str, title: str, summary_expr: str, extra: dict | None = None, req_expr: str | None = None
) -> list[tuple[str, dict]]:
    """Last step on success and the catch steps on failure, both clearing the call to action. A failure also writes an
    Activity log row of kind Error on the requisition (req_expr, a bare expression; the record itself when it is one),
    so it shows on the case file and not only in Last run."""
    if req_expr is None:
        if entity_set != "ta_requisitions":
            raise ValueError(f"finish on {entity_set} needs req_expr")
        req_expr = record_id.removeprefix("@{").removesuffix("}")
    ok = {"ta_requestedaction": None, "ta_lastrun": f"{title}: {summary_expr} at {NOW}", **(extra or {})}
    # Only the failed steps, each as "<step>: <error> <details>", so Last run shows the cause, not every step's output.
    message = (
        "@concat(item()?['name'], ': ', coalesce(item()?['error']?['message'], ''), ' ', string(coalesce("
        "item()?['outputs']?['body']?['error']?['message'], item()?['outputs']?['errors'], item()?['outputs']?['body']?['errors'], '')))"
    )
    err_expr = truncate("join(body('Failed_messages'), ' | ')", 3500)
    err = {"ta_requestedaction": None, "ta_lastrun": f"{title} FAILED at {NOW}: @{{{err_expr}}}"}
    return [
        ("Finish", {**update_row(entity_set, record_id, ok), "runAfter": {"Try": ["Succeeded"]}}),
        (
            "Failed_steps",
            {**filter_array("@result('Try')", "@equals(item()?['status'], 'Failed')"), "runAfter": {"Try": ["Failed", "TimedOut"]}},
        ),
        ("Failed_messages", {**select("@body('Failed_steps')", message), "runAfter": {"Failed_steps": ["Succeeded"]}}),
        ("Catch", {**update_row(entity_set, record_id, err), "runAfter": {"Failed_messages": ["Succeeded"]}}),
        (
            "Log_error",
            {
                **create_row(
                    "ta_activitylogs",
                    {
                        "ta_name": f"{title} FAILED at {NOW}",
                        "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_expr}}})",
                        "ta_kind": v("Log kind", "Error"),
                        "ta_action": title,
                        "ta_comment": f"@{{{err_expr}}}",
                        "ta_source": v("Action source", "Flow"),
                        "ta_occurredat": NOW,
                        "ta_correlationid": "@{coalesce(triggerOutputs()?['body/ta_correlationid'], workflow()?['run']?['name'])}",
                    },
                ),
                "runAfter": {"Failed_messages": ["Succeeded"]},
            },
        ),
    ]


def button_guard(entity: str, column: str, requested: str) -> dict:
    """Re-read the row: when its Requested action is no longer this button, an earlier run of the same click already did
    the work (or a person pressed another button), so this run ends quietly without writing anything."""
    now = f"first(outputs('Get_row_now')?['body/value'])?['{column}']"
    return {
        "Get_row_now": {**list_rows(f"{entity}s", f"{entity}id eq @{{triggerOutputs()?['body/{entity}id']}}", None, 1), "runAfter": {}},
        "If_already_handled": {
            **condition(
                {"not": {"equals": [f"@{now}", v("Requested action", requested)]}},
                [("Stop_duplicate", {"type": "Terminate", "inputs": {"runStatus": "Cancelled"}})],
            ),
            "runAfter": {"Get_row_now": ["Succeeded"]},
        },
    }


# The TA OS code app's link, read when the flow runs from the ta_CodeAppUrl environment variable, so links follow the
# environment the solution is imported into. A solution flow sees an environment variable as a parameter named
# "<display name> (<schema name>)".
APP_PARAM = "TA OS code app URL (ta_CodeAppUrl)"
APP_PARAMETER = {APP_PARAM: {"defaultValue": "", "type": "String", "metadata": {"schemaName": "ta_CodeAppUrl"}}}
# For inside a quoted string of a concat(...): closes the string, adds the link, opens the next string.
APP_IN_STRING = f"', parameters('{APP_PARAM}'), '"

# ADR 0020: whether the extraction flow locks the criteria it drafted, with flagged criteria left out and nobody named
# as having locked them. An environment variable (default Yes), read when the flow runs; "No" brings back the hiring
# manager's lock on the card or in the app.
AUTO_LOCK_VARIABLE = "ta_AutoLockCriteria"
AUTO_LOCK_PARAM = f"Lock criteria automatically ({AUTO_LOCK_VARIABLE})"
AUTO_LOCK_PARAMETER = {AUTO_LOCK_PARAM: {"defaultValue": "Yes", "type": "String", "metadata": {"schemaName": AUTO_LOCK_VARIABLE}}}
AUTO_LOCK = f"equals(toLower(trim(coalesce(parameters('{AUTO_LOCK_PARAM}'), 'yes'))), 'yes')"

# ADR 0022: whether a candidate is matched to the locked criteria as soon as their resume is parsed (and every waiting
# candidate when criteria are locked). Default Yes; "No" leaves matching to Run AI match on the pipeline.
AUTO_MATCH_VARIABLE = "ta_AutoMatch"
AUTO_MATCH_PARAM = f"Match candidates automatically ({AUTO_MATCH_VARIABLE})"
AUTO_MATCH_PARAMETER = {AUTO_MATCH_PARAM: {"defaultValue": "Yes", "type": "String", "metadata": {"schemaName": AUTO_MATCH_VARIABLE}}}
AUTO_MATCH = f"equals(toLower(trim(coalesce(parameters('{AUTO_MATCH_PARAM}'), 'yes'))), 'yes')"

# ADR 0023: where the market research comes from. "Web research" (the default) is ADR 0008: the assistant searches the
# web. "Sample data" has a prompt write illustrative figures, labelled as such everywhere, for an environment where the
# assistant cannot run.
MARKET_SOURCE_VARIABLE = "ta_MarketDataSource"
MARKET_SOURCE_PARAM = f"Market data source ({MARKET_SOURCE_VARIABLE})"
MARKET_SOURCE_PARAMETER = {
    MARKET_SOURCE_PARAM: {"defaultValue": "Web research", "type": "String", "metadata": {"schemaName": MARKET_SOURCE_VARIABLE}}
}
SAMPLE_MARKET = f"equals(toLower(trim(coalesce(parameters('{MARKET_SOURCE_PARAM}'), ''))), 'sample data')"
# The Market fetch's Source for sample research; the app, the brief card and Auto build market brief know it by its start.
SAMPLE_SOURCE = "Sample data (AI-written, not real market figures)"


def definition(trigger: dict, actions: dict) -> dict:
    button = trigger.pop("x-ta-button", None)
    if button:
        guard = button_guard(**button)
        actions = {
            **guard,
            **{k: {**a, "runAfter": a.get("runAfter") or {"If_already_handled": ["Succeeded"]}} for k, a in actions.items()},
        }
    return {
        "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        "contentVersion": "1.0.0.0",
        "parameters": {
            "$connections": {"defaultValue": {}, "type": "Object"},
            "$authentication": {"defaultValue": {}, "type": "SecureObject"},
        },
        "triggers": {"When_a_row_is_modified": trigger},
        "actions": actions,
    }


def latest_criteria(must_have_only: bool, req: str = REQ) -> list[tuple[str, dict]]:
    version_id = f"coalesce({first('List_criteria_versions', 'ta_criteriaversionid')}, '00000000-0000-0000-0000-000000000000')"
    # Only criteria the hiring manager kept in the lock; an unticked one (e.g. flagged discriminatory) is never used.
    filt = f"_ta_criteriaversion_value eq @{{{version_id}}} and ta_includedinlock eq true"
    if must_have_only:
        filt += f" and ta_criteriontype eq {v('Criterion type', 'Must have')}"
    return [
        ("List_criteria_versions", list_rows("ta_criteriaversions", f"_ta_requisition_value eq {req}", "ta_version desc", 1)),
        ("List_criteria", list_rows("ta_criterions", filt, "ta_ordinal asc")),
    ]


CRITERIA_JSON = {
    "criterion_id": "@item()?['ta_criterionid']",
    "text": "@item()?['ta_name']",
    "type": "@item()?['ta_criteriontype@OData.Community.Display.V1.FormattedValue']",
    "definition": "@item()?['ta_definition']",
    "evidence_rule": "@item()?['ta_evidencerule']",
}


# ---------------------------------------------------------------------------------------------------------------------
# The five flows


# Null when the requisition already has a Market fetch: a re-run never researches again by itself (ADR 0019).
FETCH_IF_NEW = f"if(empty(outputs('List_market_fetches')?['body/value']), {v('Requested action', 'Fetch market data')}, null)"


def auto_lock_steps(version_id: str, version_number: str) -> list[tuple[str, dict]]:
    """Lock a criteria version nobody reviewed (ADR 0020). Every criterion the prompt flagged (vague, untestable,
    discriminatory, inflated) is left out of the lock, as it starts on the manual lock; the version becomes Locked with
    no Locked by; ta_Transition records the lock as automatic (no ActorId, Source Flow); a Decision row says what was
    left out. A person reopens the criteria in the app to change them."""
    flagged = "outputs('List_flagged_criteria')?['body/value']"
    return [
        (
            "List_flagged_criteria",
            list_rows(
                "ta_criterions",
                f"_ta_criteriaversion_value eq @{{{version_id}}} and ta_flag ne {v('Criterion flag', 'None')}",
                "ta_ordinal asc",
            ),
        ),
        (
            "For_each_flagged_criterion",
            foreach(
                f"@{flagged}",
                [
                    (
                        "Leave_out",
                        update_row(
                            "ta_criterions", "@{items('For_each_flagged_criterion')?['ta_criterionid']}", {"ta_includedinlock": False}
                        ),
                    )
                ],
            ),
        ),
        ("Select_left_out", select(f"@{flagged}", "@item()?['ta_name']")),
        (
            "Lock_version",
            update_row(
                "ta_criteriaversions", f"@{{{version_id}}}", {"ta_versionstatus": v("Version status", "Locked"), "ta_lockedat": NOW}
            ),
        ),
        (
            "Record_lock",
            unbound_action(
                "ta_Transition",
                {
                    "Scope": "Requisition",
                    "TargetId": REQ,
                    "Action": "Advance",
                    "To": "Criteria locked",
                    "Source": "Flow",
                    "Comment": "Criteria locked automatically after extraction (ADR 0020)",
                    "CorrelationId": CORR,
                },
            ),
        ),
        (
            "Log_lock",
            create_row(
                "ta_activitylogs",
                {
                    "ta_name": f"LockCriteria by flow at {NOW}",
                    "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                    "ta_kind": v("Log kind", "Decision"),
                    "ta_action": "LockCriteria",
                    "ta_artifact": "Criteria version",
                    "ta_artifactid": f"@{{{version_id}}}",
                    "ta_artifactversion": f"@{version_number}",
                    "ta_comment": "@{concat('Locked automatically; no person locked them (ADR 0020) | left out of the lock: ', "
                    "if(empty(body('Select_left_out')), 'none', join(body('Select_left_out'), '; ')))}",
                    "ta_source": v("Action source", "Flow"),
                    "ta_occurredat": NOW,
                    "ta_correlationid": CORR,
                },
            ),
        ),
    ]


def flow_extract_criteria(prompts: dict[str, str]) -> dict:
    new_version = "outputs('Create_criteria_version')?['body/ta_criteriaversionid']"
    jd_text = "@{" + first("List_JD_versions", "ta_text") + "}"
    criteria_type = choice_expr("item()?['type']", {"must_have": v("Criterion type", "Must have")}, v("Criterion type", "Nice to have"))
    flags = {name.lower(): v("Criterion flag", name) for name in ["None", "Vague", "Untestable", "Discriminatory", "Inflated"]}
    try_actions = [
        # The JD is checked before the status moves, so a requisition is never reopened for nothing.
        # An optimized JD (the JD agent's rewrite) is a source only once a person approved it.
        (
            "List_JD_versions",
            list_rows(
                "ta_jdversions",
                f"_ta_requisition_value eq {REQ} and (ta_kind eq null or ta_kind ne 'Optimized' "
                f"or ta_versionstatus eq {v('Version status', 'Approved')})",
                "ta_version desc",
                1,
            ),
        ),
        stop_if(
            "If_no_jd",
            f"@empty(trim(coalesce({first('List_JD_versions', 'ta_text')}, '')))",
            "ta_requisitions",
            REQ,
            "Extract criteria",
            "nothing to extract from: the requisition has no JD version with text; add one, then run again",
        ),
        advance("Criteria review"),
        ("Run_prompt", run_prompt(prompts["TA Extract criteria v5"], {"jd_text": jd_text})),
        ("Parse_criteria", parse_json("Run_prompt", "extract-criteria.v5.json")),
        ("List_criteria_versions", list_rows("ta_criteriaversions", f"_ta_requisition_value eq {REQ}", "ta_version desc", 1)),
        ("Compose_version", compose(next_version("List_criteria_versions"))),
        (
            "Create_criteria_version",
            create_row(
                "ta_criteriaversions",
                {
                    "ta_name": f"{REQ_CODE} criteria v@{{outputs('Compose_version')}}",
                    "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                    "ta_jdversion@odata.bind": bind("ta_jdversions", first("List_JD_versions", "ta_jdversionid")),
                    "ta_version": "@outputs('Compose_version')",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_promptversion": "TA Extract criteria v5",
                    "ta_model": MODEL_LABEL,
                    "ta_correlationid": CORR,
                },
            ),
        ),
        ("Number_criterions", numbered("body('Parse_criteria')?['criteria']")),
        (
            "For_each_criterion",
            foreach(
                "@body('Number_criterions')",
                [
                    (
                        "Create_criterion",
                        create_row(
                            "ta_criterions",
                            {
                                "ta_name": "@{" + truncate("item()?['text']", 400) + "}",
                                "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                                "ta_criteriaversion@odata.bind": bind(
                                    "ta_criteriaversions", "outputs('Create_criteria_version')?['body/ta_criteriaversionid']"
                                ),
                                "ta_ordinal": "@item()?['ordinal']",
                                "ta_criteriontype": criteria_type,
                                "ta_definition": "@item()?['definition']",
                                "ta_evidencerule": "@item()?['evidence_rule']",
                                "ta_sourcequote": "@{" + truncate("item()?['source_quote']", 1000) + "}",
                                "ta_flag": choice_expr("item()?['flag']", flags, flags["none"]),
                                "ta_flagreason": "@{" + truncate("item()?['flag_reason']", 1000) + "}",
                                "ta_includedinlock": True,
                            },
                        ),
                    )
                ],
            ),
        ),
        *supersede_open("ta_criteriaversions", "ta_criteriaversionid", "Create_criteria_version"),
        # ADR 0020: with the setting on, the flow locks what it drafted; otherwise the version is proposed to a person.
        (
            "If_auto_lock",
            condition(
                {"and": [{"equals": [f"@{AUTO_LOCK}", True]}]},
                auto_lock_steps(new_version, "outputs('Compose_version')"),
                [mark_proposed("ta_criteriaversions", new_version)],
            ),
        ),
        # The chain (ADR 0019): a requisition that has never been researched goes on to market research.
        ("List_market_fetches", list_rows("ta_marketfetches", f"_ta_requisition_value eq {REQ}", None, 1)),
    ]
    # After an automatic lock the JD rewrite comes first (it presses Fetch market data when it finishes); otherwise
    # the research starts now.
    next_action = f"@if({AUTO_LOCK}, {v('Requested action', 'Optimize JD')}, {FETCH_IF_NEW})"
    summary = (
        "criteria v@{outputs('Compose_version')} with @{length(body('Parse_criteria')?['criteria'])} criteria "
        f"@{{if({AUTO_LOCK}, '(locked automatically; flagged criteria left out)', '(review, then lock)')}}"
    )
    actions = {"Try": scope(try_actions)}
    actions.update(
        dict(
            finish(
                "ta_requisitions",
                REQ,
                "Extract criteria",
                summary,
                # the JD the criteria were read from becomes the requisition's current JD (shown on its Overview);
                # the first extraction presses Fetch market data instead of clearing the call to action
                {
                    "ta_currentjdversion@odata.bind": bind("ta_jdversions", first("List_JD_versions", "ta_jdversionid")),
                    "ta_requestedaction": next_action,
                },
            )
        )
    )
    defn = definition(row_trigger("ta_requisition", "ta_requestedaction", "Extract criteria"), actions)
    defn["parameters"].update(AUTO_LOCK_PARAMETER)
    return defn


def flow_auto_extract() -> dict:
    """A JD version saved with text presses Extract criteria on its requisition (agents propose; the lock stays a
    person's click on the criteria card). The extraction itself is the Extract criteria flow above."""
    text = "triggerOutputs()?['body/ta_text']"
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified
                "subscriptionRequest/entityname": "ta_jdversion",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_text",
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [
            # The JD agent's rewrite (Kind Optimized) never starts extraction: it would reopen locked criteria.
            {
                "expression": f"@and(not(empty(trim(coalesce({text}, '')))), not(empty(triggerOutputs()?['body/_ta_requisition_value'])), "
                "not(equals(coalesce(triggerOutputs()?['body/ta_kind'], ''), 'Optimized')))"
            }
        ],
    }
    req = "triggerOutputs()?['body/_ta_requisition_value']"
    jd = "triggerOutputs()?['body/ta_jdversionid']"
    version = (
        "if(equals(triggerOutputs()?['body/ta_version'], null), outputs('Compose_next_version'), triggerOutputs()?['body/ta_version'])"
    )
    steps = [
        # A JD added in the app without a version gets the next number, Kind Original and a name, so Extract criteria
        # (which reads the newest version) reads this one. Updating these columns does not touch the text, so the flow
        # does not start again.
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req}}}", None, 1)),
        (
            "List_JD_versions",
            # Not this row: Dataverse can deliver the change twice, and a second run that saw the first run's number
            # would give an only JD v2.
            list_rows(
                "ta_jdversions",
                f"_ta_requisition_value eq @{{{req}}} and ta_version ne null and ta_jdversionid ne @{{{jd}}}",
                "ta_version desc",
                1,
            ),
        ),
        ("Compose_next_version", compose(next_version("List_JD_versions"))),
        (
            "If_no_version",
            condition(
                {"and": [{"equals": ["@equals(triggerOutputs()?['body/ta_version'], null)", True]}]},
                [
                    (
                        "Fill_version",
                        update_row(
                            "ta_jdversions",
                            f"@{{{jd}}}",
                            {
                                "ta_version": "@outputs('Compose_next_version')",
                                "ta_kind": "@{coalesce(triggerOutputs()?['body/ta_kind'], 'Original')}",
                            },
                        ),
                    )
                ],
            ),
        ),
        (
            "If_no_name",
            condition(
                {"and": [{"equals": ["@empty(triggerOutputs()?['body/ta_name'])", True]}]},
                [
                    (
                        "Fill_name",
                        update_row(
                            "ta_jdversions",
                            f"@{{{jd}}}",
                            {
                                "ta_name": f"@{{concat(first(outputs('Get_requisition')?['body/value'])?['ta_requisitioncode'], ' JD v', string({version}))}}"
                            },
                        ),
                    )
                ],
            ),
        ),
        (
            "Ask_extract",
            update_row(
                "ta_requisitions",
                f"@{{{req}}}",
                {
                    "ta_requestedaction": v("Requested action", "Extract criteria"),
                    "ta_lastrun": f"Extract criteria: started automatically for JD v@{{{version}}} at @{{utcNow()}}",
                },
            ),
        ),
    ]
    # On failure, say so in the requisition's Last run (no Finish step: Ask_extract already sets it on success).
    actions = {"Try": scope(steps)}
    actions.update(dict(finish("ta_requisitions", f"@{{{req}}}", "Extract criteria (automatic)", "")[1:]))
    return definition(trigger, actions)


def flow_auto_read_jd(ocr_model_id: str) -> dict:
    """A JD version saved with a file and no text (uploaded in the app): text recognition reads the file into Text.
    Saving the text starts TA - Auto extract criteria, so this flow ends there. A JD with text and a file (step 8's
    seed) is left alone."""
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified: the upload is a separate write after the row exists
                "subscriptionRequest/entityname": "ta_jdversion",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_sourcefile",
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [
            {
                "expression": "@and(not(empty(triggerOutputs()?['body/ta_sourcefile'])), empty(trim(coalesce(triggerOutputs()?['body/ta_text'], ''))), "
                "not(empty(triggerOutputs()?['body/_ta_requisition_value'])), not(equals(coalesce(triggerOutputs()?['body/ta_kind'], ''), 'Optimized')))"
            }
        ],
    }
    req = "@{triggerOutputs()?['body/_ta_requisition_value']}"
    jd = "@{triggerOutputs()?['body/ta_jdversionid']}"
    steps = [
        ("Download_JD", download_file("ta_jdversions", jd, "ta_sourcefile")),
        # The file content object, not base64(), as in Parse resume.
        ("Recognize_text", recognize_text(ocr_model_id, "@body('Download_JD')")),
        ("Compose_text", compose(OCR_TEXT)),
        (
            "If_no_text",
            condition(
                {"and": [{"equals": ["@empty(trim(coalesce(outputs('Compose_text'), '')))", True]}]},
                [
                    (
                        "Explain_no_text",
                        update_row(
                            "ta_requisitions",
                            req,
                            {"ta_lastrun": f"Read JD file: no text found in the uploaded file; paste the job description instead at {NOW}"},
                        ),
                    ),
                    ("Stop_no_text", {"type": "Terminate", "inputs": {"runStatus": "Cancelled"}}),
                ],
            ),
        ),
        ("Save_text", update_row("ta_jdversions", jd, {"ta_text": "@{" + truncate("outputs('Compose_text')", 100000) + "}"})),
    ]
    actions = {"Try": scope(steps)}
    actions.update(dict(finish("ta_requisitions", req, "Read JD file", "")[1:]))
    return definition(trigger, actions)


def flow_optimize_jd(prompts: dict[str, str]) -> dict:
    """Requested action = Optimize JD: the newest original JD and the locked criteria -> an optimized JD version
    (Proposed) for the hiring manager to approve on the code app's JD page. The requisition status does not move."""
    version_id = first("List_criteria_versions", "ta_criteriaversionid")
    original = "first(outputs('List_original_JD')?['body/value'])"
    criterion = {
        "text": "@item()?['ta_name']",
        "type": "@item()?['ta_criteriontype@OData.Community.Display.V1.FormattedValue']",
        "included": "@item()?['ta_includedinlock']",
        "flag": "@toLower(coalesce(item()?['ta_flag@OData.Community.Display.V1.FormattedValue'], 'None'))",
        "flag_reason": "@item()?['ta_flagreason']",
        # The sentence the criterion came from, so v2 removes exactly that sentence when it is left out.
        "source": "@item()?['ta_sourcequote']",
    }
    # v2's edits as JSON ({"changes": [{kind, before, after, reason}]}), which the JD page lists one by one. A list too
    # long for the column is replaced by a note: cut JSON would not parse.
    changes = "concat('{\"changes\":', string(body('Parse_jd')?['changes']), '}')"
    summary = (
        "@{if(lessOrEquals(length(" + changes + "), 4000), " + changes + ", "
        "concat('Changes:', decodeUriComponent('%0A- '), 'The rewrite made ', string(length(body('Parse_jd')?['changes'])), "
        "' edits, too many to list here; use Compare with the original.'))}"
    )
    try_actions = [
        ("List_criteria_versions", list_rows("ta_criteriaversions", f"_ta_requisition_value eq {REQ}", "ta_version desc", 1)),
        stop_if(
            "If_not_locked",
            f"@not(equals({first('List_criteria_versions', 'ta_versionstatus')}, {v('Version status', 'Locked')}))",
            "ta_requisitions",
            REQ,
            "Optimize JD",
            "the latest criteria version is not locked; lock the criteria first, the rewrite states exactly the locked criteria",
        ),
        (
            "List_criteria",
            list_rows("ta_criterions", f"_ta_criteriaversion_value eq @{{{version_id}}}", "ta_ordinal asc"),
        ),
        ("Select_criteria", select("@outputs('List_criteria')?['body/value']", criterion)),
        (
            "List_original_JD",
            list_rows(
                "ta_jdversions", f"_ta_requisition_value eq {REQ} and (ta_kind eq null or ta_kind ne 'Optimized')", "ta_version desc", 1
            ),
        ),
        stop_if(
            "If_no_jd",
            f"@empty(trim(coalesce({original}?['ta_text'], '')))",
            "ta_requisitions",
            REQ,
            "Optimize JD",
            "the requisition has no original JD with text",
        ),
        (
            "Run_prompt",
            run_prompt(
                prompts["TA Optimize JD v3"],
                {"jd_text": "@{" + original + "?['ta_text']}", "criteria_json": "@{string(body('Select_criteria'))}"},
            ),
        ),
        ("Parse_jd", parse_json("Run_prompt", "optimize-jd.v3.json")),
        ("List_JD_versions", list_rows("ta_jdversions", f"_ta_requisition_value eq {REQ}", "ta_version desc", 1)),
        ("Compose_version", compose(next_version("List_JD_versions"))),
        (
            "Create_jd_version",
            create_row(
                "ta_jdversions",
                {
                    "ta_name": f"{REQ_CODE} JD v@{{outputs('Compose_version')}} optimized",
                    "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                    "ta_version": "@outputs('Compose_version')",
                    "ta_kind": "Optimized",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_text": "@body('Parse_jd')?['jd_text']",
                    "ta_basedonjdversion@odata.bind": bind("ta_jdversions", f"{original}?['ta_jdversionid']"),
                    "ta_criteriaversion@odata.bind": bind("ta_criteriaversions", version_id),
                    "ta_changesummary": summary,
                    "ta_promptversion": "TA Optimize JD v3",
                    "ta_model": MODEL_LABEL,
                    "ta_correlationid": CORR,
                },
            ),
        ),
        # Older rewrites still waiting (Proposed or Draft) are superseded; original JD versions are never touched.
        (
            "List_open_rewrites",
            list_rows(
                "ta_jdversions",
                f"_ta_requisition_value eq {REQ} and ta_kind eq 'Optimized' "
                f"and ta_jdversionid ne @{{outputs('Create_jd_version')?['body/ta_jdversionid']}} "
                f"and (ta_versionstatus eq {v('Version status', 'Proposed')} or ta_versionstatus eq {v('Version status', 'Draft')})",
            ),
        ),
        (
            "For_each_open_rewrite",
            foreach(
                "@outputs('List_open_rewrites')?['body/value']",
                [
                    (
                        "Supersede_rewrite",
                        update_row(
                            "ta_jdversions",
                            "@{items('For_each_open_rewrite')?['ta_jdversionid']}",
                            {"ta_versionstatus": v("Version status", "Superseded")},
                        ),
                    )
                ],
            ),
        ),
        mark_proposed("ta_jdversions", "outputs('Create_jd_version')?['body/ta_jdversionid']"),
        # The chain (ADR 0019, ADR 0020): after the rewrite, a requisition never researched goes on to market research.
        ("List_market_fetches", list_rows("ta_marketfetches", f"_ta_requisition_value eq {REQ}", None, 1)),
    ]
    actions = {"Try": scope(try_actions)}
    actions.update(
        dict(
            finish(
                "ta_requisitions",
                REQ,
                "Optimize JD",
                "JD v@{outputs('Compose_version')} optimized from the locked criteria (review and approve it on the JD tab)",
                {"ta_requestedaction": f"@{FETCH_IF_NEW}"},
            )
        )
    )
    return definition(row_trigger("ta_requisition", "ta_requestedaction", "Optimize JD"), actions)


# ADR 0008: the brief is built from live web research. The TA OS agent searches the web; a prompt structures its
# reply; ta_VerifyMarket keeps only figures whose quote, value and link are in the reply; the brief cites those.
# The research comes from the Teams assistant (ADR 0008): it saves its answer as a Market fetch through the tool
# "TA - Agent save market research" (step 10), which then picks Build market brief. A cloud flow cannot call that
# agent itself: it runs on the GitHub Copilot harness.
NEW_FETCH = "first(outputs('List_new_fetches')?['body/value'])"
# Fetch market data (the app's Refetch): the request the Copilot Studio workflow passes to the agent. The workflow
# writes the agent's answer into Research text; TA - Auto build market brief then starts Build market brief.
RESEARCH_MESSAGE = (REPO / "prompts/agent/market-research.v1.txt").read_text() + (
    "\nAnswer in this one reply. Do not call any tools and do not save anything: TA OS saves this answer itself."
)
FETCH = f"{NEW_FETCH}?['ta_marketfetchid']"


def flow_market_brief(prompts: dict[str, str]) -> dict:
    # Built here from the requisition and its criterion names only; never typed by a person, never candidate data (rule 8).
    # The grade (ta_level) stays out: it is an internal band and means nothing to a web search.
    query = {
        "role": "@triggerOutputs()?['body/ta_name']",
        "location": "@triggerOutputs()?['body/ta_location']",
        "must_have_skills": "@body('Select_criteria_names')",
    }
    data_point = {
        "id": "@item()?['ta_marketdatapointid']",
        "metric": "@item()?['ta_metric@OData.Community.Display.V1.FormattedValue']",
        "value": "@item()?['ta_value']",
        "unit": "@item()?['ta_unit']",
        "currency": "@item()?['ta_currency']",
        "skill": "@item()?['ta_skill']",
        "location": "@item()?['ta_location']",
        "source": "@item()?['ta_sourcename']",
        "as_of": "@item()?['ta_asof']",
    }
    categories = {
        "availability": v("Finding category", "Availability"),
        "pay": v("Finding category", "Pay"),
        "scarce_skills": v("Finding category", "Scarce skills"),
    }
    confidences = {"high": v("Confidence", "High"), "medium": v("Confidence", "Medium"), "low": v("Confidence", "Low")}
    match = "@equals(item()?['ta_marketdatapointid'], items('For_each_finding')?['datapoint_id'])"
    point = "first(body('Filter_data_point'))"
    try_actions = [
        *latest_criteria(must_have_only=True),
        ("Select_criteria_names", select("@outputs('List_criteria')?['body/value']", "@item()?['ta_name']")),
        ("Compose_built_query", compose(query)),
        # The newest research the assistant saved that has not been checked yet (Kept is set by ta_VerifyMarket).
        (
            "List_new_fetches",
            list_rows(
                "ta_marketfetches", f"_ta_requisition_value eq {REQ} and ta_kept eq null and ta_researchtext ne null", "createdon desc", 1
            ),
        ),
        stop_if(
            "If_no_research",
            "@empty(outputs('List_new_fetches')?['body/value'])",
            "ta_requisitions",
            REQ,
            "Build market brief",
            f"no answered web research to check yet. A Refetch still waiting for the assistant is built when its answer arrives; or ask GTAOS assistant in Teams: Fetch market data for {REQ_CODE}",
        ),
        # The query the research answered, as stored on its fetch (rule 8); built again only for a fetch saved without
        # one, or one cut at the column's 1000 characters.
        (
            "Compose_query",
            compose(
                f"@if(and(not(empty(coalesce({NEW_FETCH}?['ta_query'], ''))), less(length({NEW_FETCH}?['ta_query']), 1000)), "
                f"json({NEW_FETCH}?['ta_query']), outputs('Compose_built_query'))"
            ),
        ),
        ("Compose_reply", compose(f"@{{{NEW_FETCH}?['ta_researchtext']}}")),
        (
            "Run_fetch_prompt",
            run_prompt(
                prompts["TA Market fetch v1"],
                {"query_json": "@{string(outputs('Compose_query'))}", "research_text": "@{outputs('Compose_reply')}"},
            ),
        ),
        ("Parse_fetch", parse_json("Run_fetch_prompt", "market-fetch.v1.json")),
        (
            "Update_fetch",
            update_row(
                "ta_marketfetches",
                f"@{{{FETCH}}}",
                {
                    "ta_extracted": "@{" + truncate("string(body('Parse_fetch'))", 100000) + "}",
                    "ta_promptversion": "TA Market fetch v1",
                    "ta_model": MODEL_LABEL,
                },
            ),
        ),
        # The kernel keeps only figures whose quote, value and link are in the agent's reply, as Market data points.
        ("Verify_market", unbound_action("ta_VerifyMarket", {"MarketFetchId": f"@{{{FETCH}}}"})),
        stop_if(
            "If_nothing_verified",
            "@equals(int(coalesce(outputs('Verify_market')?['body/Kept'], 0)), 0)",
            "ta_requisitions",
            REQ,
            "Build market brief",
            # Nothing kept and nothing dropped means the reply held no figures at all (an error or a refusal): say what it was.
            "@{if(equals(int(coalesce(outputs('Verify_market')?['body/Dropped'], 0)), 0), "
            "concat('the agent gave no figures: ', take(outputs('Compose_reply'), 300)), "
            "'no figure from the web research could be verified against its source (see the market fetch''s Dropped reasons)')}; "
            "no brief written",
        ),
        ("List_data_points", list_rows("ta_marketdatapoints", f"_ta_marketfetch_value eq @{{{FETCH}}}")),
        ("Select_data_points", select("@outputs('List_data_points')?['body/value']", data_point)),
        (
            "Run_prompt",
            run_prompt(
                prompts["TA Market brief v2"],
                {"query_json": "@{string(outputs('Compose_query'))}", "datapoints_json": "@{string(body('Select_data_points'))}"},
            ),
        ),
        ("Parse_findings", parse_json("Run_prompt", "market-brief.v2.json")),
        ("List_briefs", list_rows("ta_marketbriefs", f"_ta_requisition_value eq {REQ}", "ta_version desc", 1)),
        ("Compose_version", compose(next_version("List_briefs"))),
        (
            "Create_brief",
            create_row(
                "ta_marketbriefs",
                {
                    "ta_name": f"{REQ_CODE} market brief v@{{outputs('Compose_version')}}",
                    "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                    "ta_criteriaversion@odata.bind": bind_or_null(
                        "ta_criteriaversions", first("List_criteria_versions", "ta_criteriaversionid")
                    ),
                    "ta_marketfetch@odata.bind": bind("ta_marketfetches", FETCH),
                    "ta_version": "@outputs('Compose_version')",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_querysummary": "@{" + truncate("string(outputs('Compose_query'))", 1000) + "}",
                    "ta_promptversion": "TA Market brief v2",
                    "ta_model": MODEL_LABEL,
                    "ta_correlationid": CORR,
                },
            ),
        ),
        (
            "For_each_finding",
            foreach(
                "@body('Parse_findings')?['findings']",
                [
                    ("Filter_data_point", filter_array("@outputs('List_data_points')?['body/value']", match)),
                    (
                        "If_data_point_found",
                        condition(
                            {"and": [{"greater": ["@length(body('Filter_data_point'))", 0]}]},
                            [
                                (
                                    "Create_finding",
                                    create_row(
                                        "ta_marketfindings",
                                        {
                                            "ta_name": "@{" + truncate("items('For_each_finding')?['text']", 400) + "}",
                                            "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                                            "ta_marketbrief@odata.bind": bind(
                                                "ta_marketbriefs", "outputs('Create_brief')?['body/ta_marketbriefid']"
                                            ),
                                            "ta_category": choice_expr(
                                                "items('For_each_finding')?['category']", categories, categories["pay"]
                                            ),
                                            "ta_confidence": choice_expr(
                                                "items('For_each_finding')?['confidence']", confidences, confidences["low"]
                                            ),
                                            "ta_sourcedatapoint@odata.bind": bind(
                                                "ta_marketdatapoints", f"{point}?['ta_marketdatapointid']"
                                            ),
                                            "ta_citation": "@{"
                                            + truncate(
                                                f"concat(coalesce({point}?['ta_sourcename'], ''), ' ', coalesce({point}?['ta_sourceurl'], ''))",
                                                300,
                                            )
                                            + "}",
                                        },
                                    ),
                                )
                            ],
                        ),
                    ),
                ],
            ),
        ),
        *supersede_open("ta_marketbriefs", "ta_marketbriefid", "Create_brief"),
        mark_proposed("ta_marketbriefs", "outputs('Create_brief')?['body/ta_marketbriefid']"),
    ]
    summary = (
        "market brief v@{outputs('Compose_version')} with @{length(body('Parse_findings')?['findings'])} findings from "
        "@{outputs('Verify_market')?['body/Kept']} verified web figures (@{outputs('Verify_market')?['body/Dropped']} dropped)"
    )
    actions = {"Try": scope(try_actions)}
    actions.update(dict(finish("ta_requisitions", REQ, "Build market brief", summary)))
    return definition(row_trigger("ta_requisition", "ta_requestedaction", "Build market brief"), actions)


def flow_fetch_market(prompts: dict[str, str]) -> dict:
    """Requested action = Fetch market data: a Market fetch waiting for research, with the message for the agent. A
    Copilot Studio workflow (made by hand, docs/build/04-market-brief.md) asks the TA OS assistant and writes back.
    While the setting ta_MarketDataSource is Sample data (ADR 0023) nobody is asked: TA Market sample v1 writes
    illustrative research from the same query, saved on the fetch and labelled as sample, and Build market brief is
    pressed straight away."""
    query = {
        "role": "@triggerOutputs()?['body/ta_name']",
        "location": "@triggerOutputs()?['body/ta_location']",
        "must_have_skills": "@body('Select_criteria_names')",
    }
    fetch = {
        "ta_name": f"{REQ_CODE} market fetch @{{formatDateTime(utcNow(), 'yyyy-MM-dd HH:mm')}}",
        "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
        "ta_criteriaversion@odata.bind": bind_or_null("ta_criteriaversions", first("List_criteria_versions", "ta_criteriaversionid")),
        "ta_query": "@{" + truncate("string(outputs('Compose_query'))", 1000) + "}",
        "ta_fetchedat": NOW,
        "ta_correlationid": CORR,
    }
    asked = {
        **fetch,
        "ta_source": "GTAOS assistant (workflow, web search)",
        "ta_researchrequest": RESEARCH_MESSAGE.replace("{query_json}", "@{string(outputs('Compose_query'))}"),
    }
    sample = [
        ("Run_sample", run_prompt(prompts["TA Market sample v1"], {"query_json": "@{string(outputs('Compose_query'))}"})),
        ("Parse_sample", parse_json("Run_sample", "market-sample.v1.json")),
        (
            "Create_sample_fetch",
            create_row(
                "ta_marketfetches",
                {
                    **fetch,
                    "ta_source": SAMPLE_SOURCE,
                    "ta_researchtext": "@{" + truncate("body('Parse_sample')?['research']", 100000) + "}",
                },
            ),
        ),
    ]
    try_actions = [
        *latest_criteria(must_have_only=True),
        ("Select_criteria_names", select("@outputs('List_criteria')?['body/value']", "@item()?['ta_name']")),
        ("Compose_query", compose(query)),
        (
            "If_sample_data",
            condition(
                {"and": [{"equals": [f"@{SAMPLE_MARKET}", True]}]}, sample, [("Create_fetch", create_row("ta_marketfetches", asked))]
            ),
        ),
    ]
    summary = (
        f"@{{if({SAMPLE_MARKET}, 'wrote sample research (not real market figures); the market brief is built from it', "
        "'asked the GTAOS assistant for web research; the market brief is built when it answers')}"
    )
    # The sample research is there already, so this flow presses Build market brief itself (Auto build market brief
    # leaves a sample fetch alone: two presses would build two briefs).
    next_action = {"ta_requestedaction": f"@if({SAMPLE_MARKET}, {v('Requested action', 'Build market brief')}, null)"}
    actions = {"Try": scope(try_actions)}
    actions.update(dict(finish("ta_requisitions", REQ, "Fetch market data", summary, next_action)))
    defn = definition(row_trigger("ta_requisition", "ta_requestedaction", "Fetch market data"), actions)
    defn["parameters"].update(MARKET_SOURCE_PARAMETER)
    return defn


def flow_auto_market_brief() -> dict:
    """A Market fetch gets its research (from the workflow, or saved from Teams): pick Build market brief on its
    requisition. Only a fetch not yet checked (Kept empty)."""
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified (message 1 with a column filter never fires)
                "subscriptionRequest/entityname": "ta_marketfetch",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_researchtext",
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [
            {
                "expression": "@and(not(empty(trim(coalesce(triggerOutputs()?['body/ta_researchtext'], '')))), equals(triggerOutputs()?['body/ta_kept'], null), "
                # Sample research (ADR 0023) is written by Fetch market data, which presses Build market brief itself.
                "not(startsWith(coalesce(triggerOutputs()?['body/ta_source'], ''), 'Sample data')))"
            }
        ],
    }
    actions = {
        "Start_brief": {
            **update_row(
                "ta_requisitions",
                "@{triggerOutputs()?['body/_ta_requisition_value']}",
                {"ta_requestedaction": v("Requested action", "Build market brief")},
            ),
            "runAfter": {},
        }
    }
    defn = definition(trigger, actions)
    defn["triggers"] = {"When_research_arrives": defn["triggers"].pop("When_a_row_is_modified")}
    return defn


def flow_parse_resume(ocr_model_id: str) -> dict:
    resume = "@{triggerOutputs()?['body/ta_resumeid']}"
    try_actions = [
        ("Download_resume", download_file("ta_resumes", resume, "ta_originalfile")),
        # The file content object, not base64(): the input is binary, and a base64 string gets encoded a second time.
        ("Recognize_text", recognize_text(ocr_model_id, "@body('Download_resume')")),
        ("Compose_text", compose(OCR_TEXT)),
        (
            "Save_parsed_text",
            update_row("ta_resumes", resume, {"ta_parsedtext": "@{outputs('Compose_text')}"}),
        ),
    ]
    # Redaction is the kernel's job (ta_Redact); it writes Redacted text, Redaction map and Redaction version.
    try_actions.append(("Redact", unbound_action("ta_Redact", {"ResumeId": resume})))
    # A resume that parsed and redacted cleanly becomes its application's Current resume (shown on the application's Overview).
    try_actions.append(
        (
            "If_parsed",
            condition(
                {
                    "and": [
                        {"equals": ["@outputs('Redact')?['body/ParseStatus']", "Parsed"]},
                        {"equals": ["@empty(triggerOutputs()?['body/_ta_application_value'])", False]},
                    ]
                },
                [
                    (
                        "Set_current_resume",
                        update_row(
                            "ta_applications",
                            "@{triggerOutputs()?['body/_ta_application_value']}",
                            {"ta_currentresume@odata.bind": bind("ta_resumes", "triggerOutputs()?['body/ta_resumeid']")},
                        ),
                    ),
                    # A new resume is the candidate entering TA OS: match them against the other open requisitions
                    # (TA - Match open requisitions, ADR 0013).
                    (
                        "Get_candidate",
                        list_rows("ta_applications", "ta_applicationid eq @{triggerOutputs()?['body/_ta_application_value']}", None, 1),
                    ),
                    (
                        "Ask_fit",
                        update_row("ta_candidates", "@{" + first("Get_candidate", "_ta_candidate_value") + "}", {"ta_fitrequestedat": NOW}),
                    ),
                ],
            ),
        )
    )
    summary = (
        "parsed @{length(outputs('Compose_text'))} characters and redacted "
        "@{outputs('Redact')?['body/PlaceholderCount']} items (@{outputs('Redact')?['body/ParseStatus']})"
    )
    actions = {"Try": scope(try_actions)}
    actions.update(dict(finish("ta_resumes", resume, "Parse resume", summary, req_expr="triggerOutputs()?['body/_ta_requisition_value']")))
    return definition(row_trigger("ta_resume", "ta_requestedaction", "Parse resume"), actions)


def flow_auto_parse() -> dict:
    """A file uploaded to a resume presses Parse resume on it, after filling the name and requisition from its
    application (a resume added from the application's Resume tab has neither)."""
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified: the upload is a separate write after the row exists
                "subscriptionRequest/entityname": "ta_resume",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_originalfile",
            },
            "authentication": "@parameters('$authentication')",
        },
        # Step 8's seeded resumes arrive already parsed and redacted from the manifest: their PDF is for show only.
        "conditions": [
            {
                "expression": "@and(not(empty(triggerOutputs()?['body/ta_originalfile'])), "
                "not(equals(triggerOutputs()?['body/ta_redactionversion'], 'seed-manifest')))"
            }
        ],
    }
    resume = "triggerOutputs()?['body/ta_resumeid']"
    app = "coalesce(triggerOutputs()?['body/_ta_application_value'], '00000000-0000-0000-0000-000000000000')"
    req = f"coalesce(triggerOutputs()?['body/_ta_requisition_value'], {first('Get_application', '_ta_requisition_value')})"
    name = (
        "if(empty(triggerOutputs()?['body/ta_name']), "
        f"concat(coalesce({first('Get_application', 'ta_name')}, 'Application'), ' resume'), triggerOutputs()?['body/ta_name'])"
    )
    steps = [
        ("Get_application", list_rows("ta_applications", f"ta_applicationid eq @{{{app}}}", None, 1)),
        # One write: name, requisition (parental, so the case file deletes as one) and the call to Parse resume.
        # It does not touch the file, so this flow does not start again.
        (
            "Ask_parse",
            update_row(
                "ta_resumes",
                f"@{{{resume}}}",
                {
                    "ta_name": f"@{{{name}}}",
                    "ta_requisition@odata.bind": bind_or_null("ta_requisitions", req),
                    "ta_requestedaction": v("Requested action", "Parse resume"),
                    "ta_lastrun": "Parse resume: started automatically after the upload at @{utcNow()}",
                },
            ),
        ),
    ]
    actions = {"Try": scope(steps)}
    actions.update(dict(finish("ta_resumes", f"@{{{resume}}}", "Parse resume (automatic)", "", req_expr=req)[1:]))
    return definition(trigger, actions)


def matching_steps(prompts: dict[str, str], app: str, req_raw: str, corr: str, only_missing: bool) -> list[tuple[str, dict]]:
    """Matching one application (`app`, a bare expression for its row) against the criteria in Select_criteria and
    List_criteria_versions: the prompt on its newest parsed resume, an evidence version with one item per criterion, then
    ta_Screen. With `only_missing` (the automatic flows, ADR 0022) an application whose newest evidence is already on
    this criteria version and this resume is left alone."""
    resume_text = "first(outputs('List_resumes')?['body/value'])?['ta_redactedtext']"
    verdicts = {"met": v("Verdict", "Met"), "partly_met": v("Verdict", "Partly met"), "unclear": v("Verdict", "Unclear")}
    model_verdict = choice_expr("items('For_each_item')?['verdict']", verdicts, verdicts["unclear"])
    quote = "items('For_each_item')?['quote']"
    criterion_match = "@equals(item()?['criterion_id'], items('For_each_item')?['criterion_id'])"
    work = [
        (
            "Run_prompt",
            run_prompt(
                prompts["TA Match evidence v2"],
                {"resume_text": "@{" + resume_text + "}", "criteria_json": "@{string(body('Select_criteria'))}"},
            ),
        ),
        ("Parse_items", parse_json("Run_prompt", "match-evidence.v2.json")),
        ("Compose_version", compose(next_version("List_evidence_versions"))),
        (
            "Create_evidence_version",
            create_row(
                "ta_evidenceversions",
                {
                    "ta_name": f"@{{{app}?['ta_name']}} evidence v@{{outputs('Compose_version')}} (criteria v@{{{first('List_criteria_versions', 'ta_version')}}})",
                    "ta_requisition@odata.bind": bind("ta_requisitions", req_raw),
                    "ta_application@odata.bind": bind("ta_applications", f"{app}?['ta_applicationid']"),
                    "ta_criteriaversion@odata.bind": bind("ta_criteriaversions", first("List_criteria_versions", "ta_criteriaversionid")),
                    # the exact resume read, so a newer upload shows this evidence is out of date
                    "ta_resume@odata.bind": bind("ta_resumes", first("List_resumes", "ta_resumeid")),
                    "ta_version": "@outputs('Compose_version')",
                    "ta_promptversion": "TA Match evidence v2",
                    "ta_model": MODEL_LABEL,
                    "ta_correlationid": corr,
                },
            ),
        ),
        (
            "For_each_item",
            foreach(
                "@body('Parse_items')?['items']",
                [
                    ("Filter_criterion", filter_array("@body('Select_criteria')", criterion_match)),
                    (
                        "Create_evidence_item",
                        create_row(
                            "ta_evidenceitems",
                            {
                                "ta_name": "@{"
                                + truncate(
                                    "coalesce(first(body('Filter_criterion'))?['text'], items('For_each_item')?['criterion_id'])",
                                    200,
                                )
                                + "}",
                                "ta_requisition@odata.bind": bind("ta_requisitions", req_raw),
                                "ta_evidenceversion@odata.bind": bind(
                                    "ta_evidenceversions", "outputs('Create_evidence_version')?['body/ta_evidenceversionid']"
                                ),
                                "ta_criterion@odata.bind": bind_or_null(
                                    "ta_criterions", "first(body('Filter_criterion'))?['criterion_id']"
                                ),
                                "ta_modelverdict": model_verdict,
                                "ta_quote": "@{" + truncate(quote, 2000) + "}",
                                "ta_rationale": "@{" + truncate("items('For_each_item')?['rationale']", 1000) + "}",
                            },
                        ),
                    ),
                ],
            ),
        ),
        # The kernel verifies every quote, sets the final verdicts, the application's current evidence
        # version and queue (ta_Screen, then ta_Transition inside it), and logs the move.
        (
            "Screen",
            unbound_action("ta_Screen", {"EvidenceVersionId": "@{outputs('Create_evidence_version')?['body/ta_evidenceversionid']}"}),
        ),
    ]
    latest = "first(outputs('List_evidence_versions')?['body/value'])"
    already = (
        f"@and(equals({latest}?['_ta_criteriaversion_value'], {first('List_criteria_versions', 'ta_criteriaversionid')}), "
        f"equals({latest}?['_ta_resume_value'], {first('List_resumes', 'ta_resumeid')}))"
    )
    return [
        (
            "List_resumes",
            list_rows(
                "ta_resumes", f"_ta_application_value eq @{{{app}?['ta_applicationid']}} and ta_redactedtext ne null", "createdon desc", 1
            ),
        ),
        (
            "If_resume_parsed",
            condition(
                {"and": [{"greater": ["@length(outputs('List_resumes')?['body/value'])", 0]}]},
                [
                    (
                        "List_evidence_versions",
                        list_rows("ta_evidenceversions", f"_ta_application_value eq @{{{app}?['ta_applicationid']}}", "ta_version desc", 1),
                    ),
                    ("If_to_match", condition({"and": [{"equals": [already, True]}]}, [], work) if only_missing else scope(work)),
                ],
            ),
        ),
    ]


def flow_run_matching(prompts: dict[str, str]) -> dict:
    per_application = matching_steps(prompts, "items('For_each_application')", REQ_RAW, CORR, only_missing=False)
    try_actions = [
        advance("Screening"),
        *latest_criteria(must_have_only=False),
        ("Select_criteria", select("@outputs('List_criteria')?['body/value']", CRITERIA_JSON)),
        ("List_applications", list_rows("ta_applications", f"_ta_requisition_value eq {REQ}", "ta_name asc")),
        ("For_each_application", foreach("@outputs('List_applications')?['body/value']", per_application)),
    ]
    summary = (
        "matched @{length(outputs('List_applications')?['body/value'])} applications against criteria v@{"
        + first("List_criteria_versions", "ta_version")
        + "}"
    )
    actions = {"Try": scope(try_actions)}
    actions.update(dict(finish("ta_requisitions", REQ, "Run matching", summary)))
    return definition(row_trigger("ta_requisition", "ta_requestedaction", "Run matching"), actions)


def row_webhook(entity: str, columns: str, when: str, one_at_a_time: bool = False) -> dict:
    """'When a row is added or modified' on `columns`, firing only while `when` (a bare expression) holds. With
    `one_at_a_time` the runs queue, so rows that change together are handled in turn."""
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified (message 1 with a column filter never fires)
                "subscriptionRequest/entityname": entity,
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": columns,
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [{"expression": f"@{when}"}],
    }
    if one_at_a_time:
        trigger["runtimeConfiguration"] = {"concurrency": {"runs": 1, "maximumWaitingRuns": 100}}
    return trigger


def auto_match_gate(req: str) -> list[tuple[str, dict]]:
    """The first steps of the automatic matching flows (ADR 0022). The run ends quietly, with nothing written, unless
    the setting ta_AutoMatch is Yes, the requisition still takes AI work and its newest criteria version is Locked.
    Leaves List_criteria_versions and List_criteria for the matching steps. `req` is a bare expression."""
    status = "first(outputs('Get_requisition')?['body/value'])?['ta_status']"
    takes_work = (
        f"and(not(empty(outputs('Get_requisition')?['body/value'])), not(equals({status}, {v('Requisition status', 'Decision pending')})), "
        f"not(equals({status}, {v('Requisition status', 'Closed')})))"
    )
    locked = f"equals({first('List_criteria_versions', 'ta_versionstatus')}, {v('Version status', 'Locked')})"
    return [
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req}}}", None, 1)),
        *latest_criteria(must_have_only=False, req=f"@{{{req}}}"),
        (
            "If_not_now",
            condition(
                {"and": [{"equals": [f"@and({AUTO_MATCH}, {takes_work}, {locked})", False]}]},
                [("Stop_not_now", {"type": "Terminate", "inputs": {"runStatus": "Cancelled"}})],
            ),
        ),
    ]


def auto_advance(req: str, corr: str) -> tuple[str, dict]:
    """ta_Transition walks the requisition forward to Screening (nothing when it is already there or past it), as Run
    matching does. No person clicked: the actor is whoever the flow runs as."""
    return (
        "Advance_status",
        unbound_action(
            "ta_Transition",
            {
                "Scope": "Requisition",
                "TargetId": f"@{{{req}}}",
                "Action": "Advance",
                "To": "Screening",
                "ActorId": "@{triggerOutputs()?['body/_modifiedby_value']}",
                "Source": "Flow",
                "CorrelationId": corr,
            },
        ),
    )


def auto_match_definition(trigger: dict, try_actions: list[tuple[str, dict]], title: str, req: str) -> dict:
    """A failure writes an Activity log row of kind Error on the requisition. Nothing else is written at the end: the
    requisition's Requested action belongs to the brief's chain (ADR 0019) and is not touched."""
    catch = [
        step for step in finish("ta_requisitions", f"@{{{req}}}", title, "") if step[0] in ("Failed_steps", "Failed_messages", "Log_error")
    ]
    defn = definition(trigger, {"Try": scope(try_actions), **dict(catch)})
    defn["parameters"].update(AUTO_MATCH_PARAMETER)
    return defn


def flow_auto_match(prompts: dict[str, str]) -> dict:
    """An application gets its current resume (Parse resume sets it once the resume is parsed and redacted): match that
    application to the locked criteria (ADR 0022). Runs one at a time, so ten emails arriving together are ten matches
    in turn and the requisition is advanced to Screening once."""
    req = "triggerOutputs()?['body/_ta_requisition_value']"
    corr = "@{coalesce(triggerOutputs()?['body/ta_correlationid'], guid())}"
    trigger = row_webhook(
        "ta_application",
        "ta_currentresume",
        "and(not(empty(triggerOutputs()?['body/_ta_currentresume_value'])), not(empty(triggerOutputs()?['body/_ta_requisition_value'])))",
        one_at_a_time=True,
    )
    try_actions = [
        *auto_match_gate(req),
        auto_advance(req, corr),
        ("Select_criteria", select("@outputs('List_criteria')?['body/value']", CRITERIA_JSON)),
        *matching_steps(prompts, "triggerOutputs()?['body']", req, corr, only_missing=True),
    ]
    defn = auto_match_definition(trigger, try_actions, "Match (automatic)", req)
    defn["triggers"] = {"When_a_resume_is_parsed": defn["triggers"].pop("When_a_row_is_modified")}
    return defn


def flow_auto_match_on_lock() -> dict:
    """A criteria version becomes Locked (by a person, or automatically, ADR 0020): every application with a parsed
    resume is handed to TA - Auto match, by setting its Current resume to its newest parsed resume (ADR 0022). That flow
    runs one at a time and matches only what has no evidence on this version, so a candidate arriving at the same
    moment is not matched twice. Covers candidates added before the lock, and criteria reopened and locked again. A
    requisition with no applications is left as it is."""
    req = "triggerOutputs()?['body/_ta_requisition_value']"
    app = "items('For_each_application')"
    trigger = row_webhook(
        "ta_criteriaversion",
        "ta_versionstatus",
        f"and(equals(triggerOutputs()?['body/ta_versionstatus'], {v('Version status', 'Locked')}), "
        "not(empty(triggerOutputs()?['body/_ta_requisition_value'])))",
        one_at_a_time=True,
    )
    newest = f"equals({first('List_criteria_versions', 'ta_criteriaversionid')}, triggerOutputs()?['body/ta_criteriaversionid'])"
    hand_over = [
        (
            "List_resumes",
            list_rows(
                "ta_resumes", f"_ta_application_value eq @{{{app}?['ta_applicationid']}} and ta_redactedtext ne null", "createdon desc", 1
            ),
        ),
        (
            "If_resume_parsed",
            condition(
                {"and": [{"greater": ["@length(outputs('List_resumes')?['body/value'])", 0]}]},
                [
                    (
                        "Ask_match",
                        update_row(
                            "ta_applications",
                            f"@{{{app}?['ta_applicationid']}}",
                            {"ta_currentresume@odata.bind": bind("ta_resumes", first("List_resumes", "ta_resumeid"))},
                        ),
                    )
                ],
            ),
        ),
    ]
    try_actions = [
        *auto_match_gate(req),
        ("List_applications", list_rows("ta_applications", f"_ta_requisition_value eq @{{{req}}}", "ta_name asc")),
        (
            "If_nothing_to_do",
            condition(
                {"and": [{"equals": [f"@and({newest}, not(empty(outputs('List_applications')?['body/value'])))", False]}]},
                [("Stop_nothing_to_do", {"type": "Terminate", "inputs": {"runStatus": "Cancelled"}})],
            ),
        ),
        ("For_each_application", foreach("@outputs('List_applications')?['body/value']", hand_over)),
    ]
    defn = auto_match_definition(trigger, try_actions, "Match on lock (automatic)", req)
    defn["triggers"] = {"When_criteria_are_locked": defn["triggers"].pop("When_a_row_is_modified")}
    return defn


def flow_match_open(prompts: dict[str, str]) -> dict:
    """ADR 0013: the candidate's newest parsed resume against each open requisition they have not applied to (locked
    must-haves only, newest 20), with the matching prompt; the kernel verifies each match (ta_VerifyFit). Suggestions
    only: nothing is applied or moved."""
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "runtimeConfiguration": {"concurrency": {"runs": 1}},
        "inputs": {
            "host": {"apiId": DV_API, "connectionName": DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 3,
                "subscriptionRequest/entityname": "ta_candidate",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_fitrequestedat",
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [{"expression": "@not(empty(triggerOutputs()?['body/ta_fitrequestedat']))"}],
    }
    candidate = "triggerOutputs()?['body/ta_candidateid']"
    source = "first(body('Applications_with_resume'))"
    req = "items('For_each_requisition')"
    open_statuses = " or ".join(f"ta_status eq {v('Requisition status', st)}" for st in ("Criteria locked", "Screening", "Interviewing"))
    applied = "join(body('Applied_requisitions'), ',')"
    corr = "@{coalesce(triggerOutputs()?['body/ta_correlationid'], workflow()?['run']?['name'])}"
    name_expr = f"concat(triggerOutputs()?['body/ta_candidatecode'], ' for ', {req}?['ta_requisitioncode'])"
    per_requisition = [
        (
            "List_must_haves",
            list_rows(
                "ta_criterions",
                f"_ta_criteriaversion_value eq @{{{req}?['_ta_currentcriteriaversion_value']}} and ta_includedinlock eq true "
                f"and ta_criteriontype eq {v('Criterion type', 'Must have')}",
                "ta_ordinal asc",
            ),
        ),
        (
            "If_criteria",
            condition(
                {"and": [{"greater": ["@length(outputs('List_must_haves')?['body/value'])", 0]}]},
                [
                    ("Select_criteria", select("@outputs('List_must_haves')?['body/value']", CRITERIA_JSON)),
                    (
                        "Run_prompt",
                        run_prompt(
                            prompts["TA Match evidence v2"],
                            {
                                "resume_text": "@{" + first("Get_resume", "ta_redactedtext") + "}",
                                "criteria_json": "@{string(body('Select_criteria'))}",
                            },
                        ),
                    ),
                    ("Parse_items", parse_json("Run_prompt", "match-evidence.v2.json")),
                    (
                        "Create_match",
                        create_row(
                            "ta_requisitionmatches",
                            {
                                "ta_name": "@{" + truncate(name_expr, 200) + "}",
                                "ta_requisition@odata.bind": bind("ta_requisitions", f"{req}?['ta_requisitionid']"),
                                "ta_candidate@odata.bind": bind("ta_candidates", candidate),
                                "ta_sourceapplication@odata.bind": bind("ta_applications", f"{source}?['ta_applicationid']"),
                                "ta_resume@odata.bind": bind("ta_resumes", first("Get_resume", "ta_resumeid")),
                                "ta_criteriaversion@odata.bind": bind("ta_criteriaversions", f"{req}?['_ta_currentcriteriaversion_value']"),
                                "ta_evidence": "@{string(body('Parse_items'))}",
                                "ta_matchstatus": v("Match status", "Suggested"),
                                "ta_promptversion": "TA Match evidence v2",
                                "ta_model": MODEL_LABEL,
                                "ta_correlationid": corr,
                            },
                        ),
                    ),
                    (
                        "Verify_fit",
                        unbound_action("ta_VerifyFit", {"RequisitionMatchId": "@{outputs('Create_match')?['body/ta_requisitionmatchid']}"}),
                    ),
                ],
            ),
        ),
    ]
    try_actions = [
        ("List_applications", list_rows("ta_applications", f"_ta_candidate_value eq @{{{candidate}}}", "modifiedon desc")),
        (
            "Applications_with_resume",
            filter_array("@outputs('List_applications')?['body/value']", "@not(empty(item()?['_ta_currentresume_value']))"),
        ),
        (
            "Applied_requisitions",
            select("@outputs('List_applications')?['body/value']", "@item()?['_ta_requisition_value']"),
        ),
        (
            "If_no_resume",
            condition(
                {"and": [{"equals": ["@length(body('Applications_with_resume'))", 0]}]},
                [
                    (
                        "Say_no_resume",
                        update_row(
                            "ta_candidates",
                            f"@{{{candidate}}}",
                            {"ta_lastrun": f"Check open requisitions: no parsed resume yet at {NOW}", "ta_fitrequestedat": None},
                        ),
                    ),
                    ("Nothing_to_match", {"type": "Terminate", "inputs": {"runStatus": "Succeeded"}}),
                ],
            ),
        ),
        ("Get_resume", list_rows("ta_resumes", f"ta_resumeid eq @{{{source}?['_ta_currentresume_value']}}", None, 1)),
        (
            "List_open_requisitions",
            list_rows(
                "ta_requisitions",
                f"statecode eq 0 and _ta_currentcriteriaversion_value ne null and ({open_statuses})",
                "modifiedon desc",
                20,
            ),
        ),
        (
            "Not_applied",
            filter_array(
                "@outputs('List_open_requisitions')?['body/value']",
                f"@not(contains({applied}, item()?['ta_requisitionid']))",
            ),
        ),
        ("For_each_requisition", foreach("@body('Not_applied')", per_requisition)),
    ]
    summary = "Check open requisitions: matched against @{length(body('Not_applied'))} open requisitions"
    # Clearing Fit requested at tells the app the run is over (the trigger's condition skips the empty value).
    ok = {"ta_lastrun": f"{summary} at {NOW}", "ta_fitrequestedat": None}
    err_expr = truncate("join(body('Failed_messages'), ' | ')", 3500)
    message = (
        "@concat(item()?['name'], ': ', coalesce(item()?['error']?['message'], ''), ' ', string(coalesce("
        "item()?['outputs']?['body']?['error']?['message'], item()?['outputs']?['errors'], item()?['outputs']?['body']?['errors'], '')))"
    )
    actions = {
        "Try": scope(try_actions),
        "Finish": {**update_row("ta_candidates", f"@{{{candidate}}}", ok), "runAfter": {"Try": ["Succeeded"]}},
        "Failed_steps": {
            **filter_array("@result('Try')", "@equals(item()?['status'], 'Failed')"),
            "runAfter": {"Try": ["Failed", "TimedOut"]},
        },
        "Failed_messages": {**select("@body('Failed_steps')", message), "runAfter": {"Failed_steps": ["Succeeded"]}},
        "Catch": {
            **update_row(
                "ta_candidates",
                f"@{{{candidate}}}",
                {"ta_lastrun": f"Check open requisitions FAILED at {NOW}: @{{{err_expr}}}", "ta_fitrequestedat": None},
            ),
            "runAfter": {"Failed_messages": ["Succeeded"]},
        },
    }
    return definition(trigger, actions)


def flow_interview_kit(prompts: dict[str, str]) -> dict:
    app = "items('For_each_application')"
    q = "items('For_each_question')"
    p = "items('For_each_probe')"
    gap = {
        "criterion_id": "@item()?['_ta_criterion_value']",
        "evidence_item_id": "@item()?['ta_evidenceitemid']",
        "criterion": "@item()?['ta_name']",
        "verdict": "@item()?['ta_verdict@OData.Community.Display.V1.FormattedValue']",
        "quote": "@item()?['ta_quote']",
        "rationale": "@item()?['ta_rationale']",
    }
    kit_bind = bind("ta_interviewkits", "outputs('Create_kit')?['body/ta_interviewkitid']")
    probes_per_application = [
        (
            "List_gaps",
            list_rows(
                "ta_evidenceitems",
                f"_ta_evidenceversion_value eq @{{{app}?['_ta_currentevidenceversion_value']}} and ta_verdict ne {v('Verdict', 'Met')}",
            ),
        ),
        (
            "If_gaps",
            condition(
                {"and": [{"greater": ["@length(outputs('List_gaps')?['body/value'])", 0]}]},
                [
                    ("Select_gaps", select("@outputs('List_gaps')?['body/value']", gap)),
                    (
                        "Select_gap_criteria",
                        select("@outputs('List_gaps')?['body/value']", "@coalesce(item()?['_ta_criterion_value'], '')"),
                    ),
                    ("Select_gap_items", select("@outputs('List_gaps')?['body/value']", "@item()?['ta_evidenceitemid']")),
                    ("Run_probes_prompt", run_prompt(prompts["TA Probes v1"], {"gaps_json": "@{string(body('Select_gaps'))}"})),
                    ("Parse_probes", parse_json("Run_probes_prompt", "probes.v1.json")),
                    ("Number_probes", numbered("body('Parse_probes')?['probes']")),
                    (
                        "For_each_probe",
                        foreach(
                            "@body('Number_probes')",
                            [
                                (
                                    "Create_probe",
                                    create_row(
                                        "ta_kitquestions",
                                        {
                                            "ta_name": "@{" + truncate(f"{p}?['question']", 400) + "}",
                                            "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                                            "ta_interviewkit@odata.bind": kit_bind,
                                            "ta_criterion@odata.bind": bind_or_null(
                                                "ta_criterions", known_id(f"{p}?['criterion_id']", "body('Select_gap_criteria')")
                                            ),
                                            "ta_evidenceitem@odata.bind": bind_or_null(
                                                "ta_evidenceitems", known_id(f"{p}?['evidence_item_id']", "body('Select_gap_items')")
                                            ),
                                            "ta_application@odata.bind": bind("ta_applications", f"{app}?['ta_applicationid']"),
                                            "ta_kind": v("Question kind", "Probe"),
                                            "ta_gapreason": "@{" + truncate(f"{p}?['gap_reason']", 500) + "}",
                                            "ta_ordinal": "@item()?['ordinal']",
                                        },
                                    ),
                                )
                            ],
                        ),
                    ),
                ],
            ),
        ),
    ]
    try_actions = [
        # The kit is built right after the lock (Define the role), before screening: it needs locked criteria and moves
        # nothing further. Interviewing starts when a person moves the first candidate to Interview (ta_Transition).
        advance("Criteria locked"),
        *latest_criteria(must_have_only=False),
        ("Select_criteria", select("@outputs('List_criteria')?['body/value']", CRITERIA_JSON)),
        ("Select_criterion_ids", select("@outputs('List_criteria')?['body/value']", "@item()?['ta_criterionid']")),
        ("Run_prompt", run_prompt(prompts["TA Interview kit v1"], {"criteria_json": "@{string(body('Select_criteria'))}"})),
        ("Parse_questions", parse_json("Run_prompt", "interview-kit.v1.json")),
        ("List_kits", list_rows("ta_interviewkits", f"_ta_requisition_value eq {REQ}", "ta_version desc", 1)),
        ("Compose_version", compose(next_version("List_kits"))),
        (
            "Create_kit",
            create_row(
                "ta_interviewkits",
                {
                    "ta_name": f"{REQ_CODE} kit v@{{outputs('Compose_version')}} (criteria v@{{{first('List_criteria_versions', 'ta_version')}}})",
                    "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                    "ta_criteriaversion@odata.bind": bind("ta_criteriaversions", first("List_criteria_versions", "ta_criteriaversionid")),
                    "ta_version": "@outputs('Compose_version')",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_promptversion": "TA Interview kit v1",
                    "ta_model": MODEL_LABEL,
                    "ta_correlationid": CORR,
                },
            ),
        ),
        ("Number_questions", numbered("body('Parse_questions')?['questions']")),
        (
            "For_each_question",
            foreach(
                "@body('Number_questions')",
                [
                    (
                        "Create_question",
                        create_row(
                            "ta_kitquestions",
                            {
                                "ta_name": "@{" + truncate(f"{q}?['question']", 400) + "}",
                                "ta_requisition@odata.bind": bind("ta_requisitions", REQ_RAW),
                                "ta_interviewkit@odata.bind": kit_bind,
                                "ta_criterion@odata.bind": bind_or_null(
                                    "ta_criterions", known_id(f"{q}?['criterion_id']", "body('Select_criterion_ids')")
                                ),
                                "ta_kind": v("Question kind", "Question"),
                                "ta_ordinal": "@item()?['ordinal']",
                                "ta_rubricbelowbar": "@{" + truncate(f"{q}?['rubric']?['below_bar']", 1000) + "}",
                                "ta_rubricpartlymeets": "@{" + truncate(f"{q}?['rubric']?['partly_meets']", 1000) + "}",
                                "ta_rubricmeets": "@{" + truncate(f"{q}?['rubric']?['meets']", 1000) + "}",
                                "ta_rubricexceeds": "@{" + truncate(f"{q}?['rubric']?['exceeds']", 1000) + "}",
                            },
                        ),
                    )
                ],
            ),
        ),
        (
            "List_interview_applications",
            list_rows(
                "ta_applications",
                f"_ta_requisition_value eq {REQ} and ta_queue eq {v('Queue', 'Interview')} and _ta_currentevidenceversion_value ne null",
            ),
        ),
        ("For_each_application", foreach("@outputs('List_interview_applications')?['body/value']", probes_per_application)),
        *supersede_open("ta_interviewkits", "ta_interviewkitid", "Create_kit"),
        mark_proposed("ta_interviewkits", "outputs('Create_kit')?['body/ta_interviewkitid']"),
        # Next in Define the role: Optimize JD, when these locked criteria have no rewrite yet.
        (
            "List_lock_rewrites",
            list_rows(
                "ta_jdversions",
                f"_ta_requisition_value eq {REQ} and ta_kind eq 'Optimized' "
                f"and _ta_criteriaversion_value eq @{{{first('List_criteria_versions', 'ta_criteriaversionid')}}}",
                top=1,
            ),
        ),
    ]
    optimize_next = f"@if(equals(length(outputs('List_lock_rewrites')?['body/value']), 0), {v('Requested action', 'Optimize JD')}, null)"
    summary = (
        "kit v@{outputs('Compose_version')} with @{length(body('Parse_questions')?['questions'])} questions and probes for "
        "@{length(outputs('List_interview_applications')?['body/value'])} applications in Interview"
    )
    actions = {"Try": scope(try_actions)}
    actions.update(dict(finish("ta_requisitions", REQ, "Build interview kit", summary, {"ta_requestedaction": optimize_next})))
    return definition(row_trigger("ta_requisition", "ta_requestedaction", "Build interview kit"), actions)


# ---------------------------------------------------------------------------------------------------------------------
# Environment lookups and creation


def prompt_ids(dv: Dataverse) -> dict[str, str]:
    return {
        m["msdyn_name"]: m["msdyn_aimodelid"]
        for m in dv.get_all("msdyn_aimodels?$select=msdyn_name,msdyn_aimodelid&$filter=startswith(msdyn_name,'TA ')")
    }


def ocr_model_id(dv: Dataverse) -> str | None:
    """The prebuilt text recognition model AI Builder ships (an active msdyn_aimodel on the TextRecognition template)."""
    rows = dv.get_all("msdyn_aimodels?$select=msdyn_name,msdyn_aimodelid,statecode&$expand=msdyn_TemplateId($select=msdyn_uniquename)")
    for row in rows:
        tpl = row.get("msdyn_TemplateId") or {}
        blob = f"{row.get('msdyn_name', '')} {tpl.get('msdyn_uniquename', '')}".lower()
        if row.get("statecode") == 1 and ("textrecognition" in blob.replace(" ", "") or "ocr" in blob):
            return row["msdyn_aimodelid"]
    return None


def ensure_connection_reference(dv: Dataverse) -> str | None:
    """Create the shared Dataverse connection reference and give it a connection; returns the connection id, or None
    until a person has created a Microsoft Dataverse connection in this environment."""
    if not dv.first(
        f"connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq '{CONNECTION_REFERENCE}'"
    ):
        dv.create(
            "connectionreferences",
            {
                "connectionreferencelogicalname": CONNECTION_REFERENCE,
                "connectionreferencedisplayname": "TA OS Dataverse",
                "connectorid": DV_API,
                "description": "Dataverse connection used by every TA OS flow, including the AI Builder cards",
            },
            in_solution=True,
        )
        print(f"connection ref  {CONNECTION_REFERENCE} created")
    connection_id = dv.assign_connection(CONNECTION_REFERENCE, DV_CONN)
    if connection_id:
        print(f"connection ref  {CONNECTION_REFERENCE} has a connection")
    else:
        print(
            f"connection ref  {CONNECTION_REFERENCE} has no connection: create one (Power Automate > Connections > New connection > "
            "Microsoft Dataverse), then rerun; the flows stay off until then"
        )
    return connection_id


def connection_references() -> dict:
    return {
        DV_CONN: {
            "runtimeSource": "embedded",
            "connection": {"connectionReferenceLogicalName": CONNECTION_REFERENCE},
            "api": {"name": DV_CONN},
        }
    }


POLICY_HELP = """  The environment's Advanced Connector Policy blocks a Dataverse action this flow uses (Perform an unbound action,
  how flows call the kernel). An admin fixes it once: Power Platform admin center > Security > Data and privacy >
  Advanced connector policies > Environments tab > this environment > Manage connectors > Microsoft Dataverse >
  Edit actions > Perform an unbound action and Perform a bound action On > Save. If the environment is in the
  Default Environment Group, remove it from the group first (Manage > Environment groups). Then rerun this step."""


def upsert_flow(
    dv: Dataverse | None, name: str, description: str, defn: dict, has_connection: bool, refs: dict | None = None, row: dict | None = None
) -> None:
    """Create or replace a cloud flow in the solution and turn it on. `refs` adds connection references (step 11: Teams);
    `row` adds workflow columns (step 10: modernflowtype, so Copilot Studio lists the flow as an agent flow)."""
    references = {**connection_references(), **(refs or {})}
    clientdata = {"properties": {"connectionReferences": references, "definition": defn}, "schemaVersion": "1.0.0.0"}
    GENERATED.mkdir(exist_ok=True)
    (GENERATED / (logical(name.replace("TA - ", "")) + ".json")).write_text(json.dumps(clientdata, indent=2))
    if dv is None:
        print(f"flow written    {name} -> provision/generated/")
        return
    text = json.dumps(clientdata)
    existing = dv.first(f"workflows?$select=workflowid,statecode&$filter=name eq '{name}' and category eq 5")
    if existing:
        flow_id = existing["workflowid"]
        if existing["statecode"] == 1:
            dv.update("workflows", flow_id, {"statecode": 0})
        dv.update("workflows", flow_id, {"clientdata": text, "description": description, **(row or {})})
        verb = "updated"
    else:
        flow_id = dv.create(
            "workflows",
            {
                "category": 5,
                "name": name,
                "type": 1,
                "primaryentity": "none",
                "description": description,
                "clientdata": text,
                **(row or {}),
            },
            True,
        )
        verb = "created"
    if not has_connection:
        print(f"flow {verb:8} {name} (off until the connection reference has a connection)")
        return
    try:
        dv.update("workflows", flow_id, {"statecode": 1})
        print(f"flow {verb:8} {name} (on)")
    except RuntimeError as exc:
        if "ApiPolicyConnectorActionViolation" in str(exc):
            print(f"flow {verb:8} {name} (OFF: blocked by the connector policy)\n{POLICY_HELP}")
        else:
            print(f"flow {verb:8} {name} (OFF: {str(exc)[:1500]})")


def build_all(prompts: dict[str, str], ocr: str) -> list[tuple[str, str, dict]]:
    return [
        (
            "TA - Extract criteria",
            "Requested action = Extract criteria: JD text -> criteria version (Proposed)",
            flow_extract_criteria(prompts),
        ),
        (
            "TA - Auto extract criteria",
            "JD version saved with text -> Requested action = Extract criteria on its requisition",
            flow_auto_extract(),
        ),
        (
            "TA - Auto read JD file",
            "JD version saved with a file and no text -> text recognition -> Text (which starts Auto extract criteria)",
            flow_auto_read_jd(ocr),
        ),
        (
            "TA - Optimize JD",
            "Requested action = Optimize JD: original JD + locked criteria -> optimized JD version (Proposed) for approval",
            flow_optimize_jd(prompts),
        ),
        (
            "TA - Build market brief",
            "Requested action = Build market brief: the newest web research the Teams assistant saved -> verified market data -> brief with sourced findings",
            flow_market_brief(prompts),
        ),
        (
            "TA - Fetch market data",
            "Requested action = Fetch market data: a Market fetch waiting for the TA OS assistant's web research (ADR 0008)",
            flow_fetch_market(prompts),
        ),
        (
            "TA - Auto build market brief",
            "Market fetch research arrives (workflow or Teams) -> Requested action = Build market brief on its requisition",
            flow_auto_market_brief(),
        ),
        (
            "TA - Parse resume",
            "Requested action = Parse resume (Resume): original file -> parsed text -> ta_Redact",
            flow_parse_resume(ocr),
        ),
        (
            "TA - Auto parse resume",
            "File uploaded to a resume -> name and requisition from its application, Requested action = Parse resume",
            flow_auto_parse(),
        ),
        (
            "TA - Run matching",
            "Requested action = Run matching: every parsed resume against the latest criteria -> evidence per criterion",
            flow_run_matching(prompts),
        ),
        (
            "TA - Auto match",
            "An application's Current resume is set (its resume was parsed) -> that application against the locked criteria, when not matched yet (ADR 0022)",
            flow_auto_match(prompts),
        ),
        (
            "TA - Auto match on lock",
            "A criteria version becomes Locked -> every application with a parsed resume is handed to TA - Auto match (ADR 0022)",
            flow_auto_match_on_lock(),
        ),
        (
            "TA - Match open requisitions",
            "Candidate Fit requested at set (a resume parsed, or Check open requisitions) -> each open requisition's locked must-haves -> verified matches (ADR 0013)",
            flow_match_open(prompts),
        ),
        (
            "TA - Build interview kit",
            "Requested action = Build interview kit: questions and rubric per criterion, probes per application in Interview",
            flow_interview_kit(prompts),
        ),
    ]


NEEDED = [
    "TA Extract criteria v5",
    "TA Market fetch v1",
    "TA Market brief v2",
    "TA Match evidence v2",
    "TA Interview kit v1",
    "TA Probes v1",
    "TA Optimize JD v3",
    "TA Market sample v1",
]
PLACEHOLDER = "00000000-0000-0000-0000-000000000000"
KERNEL_APIS = ["ta_Redact", "ta_Screen", "ta_Transition", "ta_VerifyMarket", "ta_VerifyFit"]


SETTINGS = [
    (
        AUTO_LOCK_VARIABLE,
        "Lock criteria automatically",
        "Yes: Extract criteria locks what it drafts, flagged criteria left out, no person named (ADR 0020). "
        "No: a person locks them on the card or in the app.",
        "Yes",
    ),
    (
        AUTO_MATCH_VARIABLE,
        "Match candidates automatically",
        "Yes: a candidate is matched to the locked criteria when their resume is parsed, and waiting candidates when criteria "
        "are locked (ADR 0022). No: a person presses Run AI match.",
        "Yes",
    ),
    (
        MARKET_SOURCE_VARIABLE,
        "Market data source",
        "Web research: the assistant searches the web (ADR 0008). Sample data: a prompt writes illustrative figures, "
        "labelled as sample, where the assistant cannot run (ADR 0023).",
        "Web research",
    ),
]


def ensure_settings(dv: Dataverse) -> None:
    """The environment variables the flows read as settings, created in the solution with their defaults. An environment
    changes one by setting its current value."""
    for schema, display, description, default in SETTINGS:
        if dv.first(f"environmentvariabledefinitions?$select=environmentvariabledefinitionid&$filter=schemaname eq '{schema}'"):
            print(f"env variable    {schema} exists")
            continue
        dv.create(
            "environmentvariabledefinitions",
            {"schemaname": schema, "displayname": display, "description": description, "type": 100000000, "defaultvalue": default},
            in_solution=True,
        )
        print(f"env variable    {schema} created (default {default})")


def run(dv: Dataverse) -> None:
    ensure_settings(dv)
    prompts = prompt_ids(dv)
    missing = [n for n in NEEDED if n not in prompts]
    if missing:
        raise RuntimeError("prompts missing: " + ", ".join(missing) + ". Run 06_prompts.py first.")
    ocr = ocr_model_id(dv)
    if not ocr:
        print(
            "ocr model       not found: the Parse resume flow is created with a placeholder model id; pick the model in the designer once"
        )
    # Power Automate refuses to save a flow that calls a Custom API that does not exist.
    missing_apis = [a for a in KERNEL_APIS if dv.first(f"customapis?$select=customapiid&$filter=uniquename eq '{a}'") is None]
    if missing_apis:
        raise StepSkipped(f"the kernel is not registered ({', '.join(missing_apis)} missing); run step 9 first")
    connection_id = ensure_connection_reference(dv)
    failed = []
    for name, description, defn in build_all({n: prompts[n] for n in NEEDED}, ocr or PLACEHOLDER):
        try:
            upsert_flow(dv, name, description, defn, bool(connection_id))
        except RuntimeError as exc:
            print(f"flow FAILED     {name}: {str(exc)[:1500]}")
            failed.append(name)
    if failed:
        raise RuntimeError("flows refused: " + ", ".join(failed))


def write_only() -> None:
    for name, description, defn in build_all({n: PLACEHOLDER for n in NEEDED}, PLACEHOLDER):
        upsert_flow(None, name, description, defn, False)


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--dump", metavar="NAME", help="Print one flow's definition JSON and exit")
    p.add_argument("--write-only", action="store_true", help="Generate the JSON into provision/generated/ without signing in")
    args = p.parse_args()
    print(
        "11 flows: Extract criteria (and its auto starts from text or a file), Optimize JD, Build market brief, Parse resume (and its auto start), Run matching (and the two automatic matches), Build interview kit"
    )
    if args.write_only:
        write_only()
        return
    if args.dry_run:
        return
    try:
        dv = connect(args)
        if args.dump:
            flow = dv.first(f"workflows?$select=workflowid,name,clientdata,statecode&$filter=name eq '{args.dump}' and category eq 5")
            if not flow:
                raise RuntimeError(f"no cloud flow named {args.dump!r}")
            print(json.dumps(json.loads(flow["clientdata"]), indent=2))
            return
        run(dv)
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
