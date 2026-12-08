"""Step 11: the six Teams cards, one Power Automate flow each, posted by the Flow bot: five decisions and the scorecard.

Each flow fires on a Dataverse change, posts the card from cards/<name>.json ("Post adaptive card and wait for a
response", Chat with Flow bot) to one person, and on the click records the decision: an Activity log row of kind
Decision (Outcome for the outcome card) with the person who clicked as actor, the artifact change, and, for status and
queue moves, ta_Transition. A card whose artifact has moved on since it was posted changes nothing (stale check).

  Card                 Fires when                                        To            Click
  criteria-review      criteria version becomes Proposed                 hiring mgr    Lock (version Locked, Advance to
                                                                                       Criteria locked) | Request changes
  market-brief         market brief becomes Proposed                     recruiter     Acknowledge (brief Acknowledged)
  candidate-evidence   ta_Screen puts an application in a screened queue recruiter     Move to interview | Put on hold
  kit-ready            interview kit becomes Proposed                    hiring mgr    Publish | Request changes
  scorecard            a pending scorecard with an interviewer           interviewer   Submit scorecard (ratings, evidence,
                                                                                       notes; ADR 0009)
  record-outcome       an application's OUTCOME_AFTER-th scorecard is in hiring mgr    Proceed | Hold | Close (Outcome row)

The recruiter is the requisition's Recruiter, else its Hiring manager, else its owner; the hiring manager likewise
falls back to the owner. Cards name candidates by code only and never total or rank anything.

A card's comment is optional and logged as "(no comment)" when empty, except where TA OS requires one: moving a candidate
(Move to interview, Put on hold) and recording an outcome need a reason. The card marks the box required, so Teams does
not send the click without it; the flow still checks, and without a reason nothing changes and the clicker gets the
not-recorded notice. The README's repost-with-validationMessage loop is not built.

Connections: the flows use the Dataverse reference from step 7 and a Teams reference, ta_teams, created here. A person
creates a Microsoft Teams connection once and assigns it to "TA OS Teams" in the solution; until then the flows are
saved but stay off. Safe to rerun.
Two more flows are called by the code app (Power Apps V2 trigger), each running the same steps as its card with Source
App and the person the app sends, and answering result and message: "TA - App criteria decision" (lock_steps,
request_changes_steps), "TA - App record outcome" (outcome_steps, which also stops a second outcome for the same
application and kit, from the card or the app), "TA - App kit decision" (kit_decision_steps) and "TA - App brief
acknowledge" (brief_acknowledge_steps). "TA - App JD decision" (jd_decision_steps) approves an optimized JD; it has
no card, because JD approval is an app page.

The candidate card's Open button goes to the screening screen of the TA OS code app (ADR 0004) with the application
open. Every link is built when the flow runs from the environment variable ta_CodeAppUrl (the app's play URL), so a
solution imported into another environment links to that environment's app; `scripts/deploy.py` sets it there.
Likewise the criteria card's Edit button, the kit card's and the brief card's Open buttons open the code app's
Criteria, Interview kit and Market screens, and the scorecard card's Open in TA OS opens the interviewer's scorecard on
My scorecards, where drafts are. "TA - Notify scorecard assigned", the link-only notice it replaces, is turned off.
`--code-app-url <url>` stores it (the URL `pa app push` prints, without its query string).

Usage: python provision/11_cards.py --env-url https://<org>.crm.dynamics.com [--write-only] [--code-app-url <url>]
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

from dv import REPO, Dataverse, StepSkipped, connect, parser


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


F = _load("flows07", "07_flows.py")
A = _load("agent10", "10_agent.py")
v, list_rows, create_row, update_row, unbound_action = F.v, F.list_rows, F.create_row, F.update_row, F.unbound_action
compose, select, filter_array, condition, scope, first, bind_or_null = (
    F.compose,
    F.select,
    F.filter_array,
    F.condition,
    F.scope,
    F.first,
    F.bind_or_null,
)

CARDS = REPO / "cards"
TEAMS_API = "/providers/Microsoft.PowerApps/apis/shared_teams"
TEAMS_CONN = "shared_teams"
TEAMS_REFERENCE = "ta_teams"
OUTCOME_AFTER = 2  # submitted scorecards per application on a kit before the outcome card goes out (POC: no panel table)
NL = "decodeUriComponent('%0A')"
SCREENED = ["Strong evidence", "Mixed", "Unclear", "Needs review"]

T = "triggerOutputs()?['body/{}']".format
TRIGGER_ROW = "triggerOutputs()?['body']"
REQ_ROW = "first(outputs('Get_requisition')?['body/value'])"
ACTOR = "first(outputs('Get_actor')?['body/value'])?['systemuserid']"
CLICK = "body('Post_card')?['data']"


def fmt(row: str, column: str) -> str:
    return f"{row}?['{column}@OData.Community.Display.V1.FormattedValue']"


# A row trigger carries a lookup's id but not its display label, so codes and versions shown on a card are read from
# their own rows.
CANDIDATE_CODE = "coalesce(first(outputs('Get_candidate')?['body/value'])?['ta_candidatecode'], 'a candidate')"


def candidate_steps(candidate_id: str) -> list[tuple[str, dict]]:
    return [("Get_candidate", list_rows("ta_candidates", f"ta_candidateid eq @{{{candidate_id}}}", None, 1))]


def application_candidate_steps(app_id: str) -> list[tuple[str, dict]]:
    app = "first(outputs('Get_application_row')?['body/value'])"
    return [
        ("Get_application_row", list_rows("ta_applications", f"ta_applicationid eq @{{{app_id}}}", None, 1)),
        *candidate_steps(f"{app}?['_ta_candidate_value']"),
    ]


def row_trigger(entity: str, column: str, when: str, message: int = 3) -> dict:
    """Dataverse 'row added or modified' with a column filter; message 3 = update, 4 = create or update."""
    return {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": F.DV_API, "connectionName": F.DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": message,
                "subscriptionRequest/entityname": entity,
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": column,
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [{"expression": when}],
    }


def definition(trigger: dict, actions: dict) -> dict:
    return {
        "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        "contentVersion": "1.0.0.0",
        "parameters": {
            "$connections": {"defaultValue": {}, "type": "Object"},
            "$authentication": {"defaultValue": {}, "type": "SecureObject"},
            **F.APP_PARAMETER,
        },
        "triggers": {"When_a_row_is_changed": trigger},
        "actions": actions,
    }


def card(name: str, values: dict[str, str], raw: frozenset[str] = frozenset()) -> dict:
    """The template from cards/ with every ${placeholder} replaced by a flow expression (string interpolation). A key in
    `raw` fills a whole value with the expression's own type (a list of choices, a true/false), not a string."""
    template = json.loads((CARDS / f"{name}.json").read_text())
    template.pop("$schema", None)
    missing = set()

    def fill(node):
        if isinstance(node, dict):
            return {k: fill(val) for k, val in node.items()}
        if isinstance(node, list):
            return [fill(val) for val in node]
        whole = re.fullmatch(r"\$\{(\w+)\}", node) if isinstance(node, str) else None
        if whole and whole.group(1) in raw:
            return "@" + values[whole.group(1)]
        if isinstance(node, str):

            def sub(match: re.Match) -> str:
                key = match.group(1)
                if key not in values:
                    missing.add(key)
                    return match.group(0)
                return "@{" + values[key] + "}"

            return re.sub(r"\$\{(\w+)\}", sub, node)
        return node

    filled = fill(template)
    if missing:
        raise ValueError(f"cards/{name}.json: no value for {', '.join(sorted(missing))}")
    return filled


RECEIVED = "Received. GTAOS is recording your decision; if it cannot, you will get a message saying why."


def post_card(recipient_upn: str, update_message: str = RECEIVED) -> dict:
    return {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": TEAMS_API, "connectionName": TEAMS_CONN, "operationId": "PostCardAndWaitForResponse"},
            "parameters": {
                "poster": "Flow bot",
                "location": "Chat with Flow bot",
                "body/body/recipient/to": f"@{{{recipient_upn}}};",
                "body/body/messageBody": "@{string(outputs('Compose_card'))}",
                "body/body/updateMessage": update_message,
            },
            "authentication": "@parameters('$authentication')",
        },
    }


def post_notice(recipient_upn: str, compose_step: str = "Compose_card") -> dict:
    """Post a card to one person without waiting: a notice with a link, not a decision."""
    return {
        "type": "OpenApiConnection",
        "inputs": {
            "host": {"apiId": TEAMS_API, "connectionName": TEAMS_CONN, "operationId": "PostCardToConversation"},
            "parameters": {
                "poster": "Flow bot",
                "location": "Chat with Flow bot",
                "body/recipient": f"@{{{recipient_upn}}};",
                "body/messageBody": f"@{{string(outputs('{compose_step}'))}}",
            },
            "authentication": "@parameters('$authentication')",
        },
    }


RESPONDER = "coalesce(body('Post_card')?['responder']?['userPrincipalName'], body('Post_card')?['responder']?['email'])"


def not_recorded(name: str, what: str, why_expr: str) -> list[tuple[str, dict]]:
    """Tell the person who clicked a card that their click changed nothing, and why (cards/not-recorded.json). The
    card itself only says "Received": Teams shows that text before the flow knows the outcome."""
    return [
        (f"Compose_{name}", compose(card("not-recorded", {"what": f"'{what}'", "why": why_expr}))),
        (f"Post_{name}", post_notice(RESPONDER, f"Compose_{name}")),
    ]


NO_REASON = "'A reason is required, as in GTAOS. Nothing moved; record the decision with its reason in GTAOS.'"

STALE = "'This card is out of date: the item changed after it was sent (a newer version, or a decision made in GTAOS).'"


def people_steps(req_id: str, who: str) -> list[tuple[str, dict]]:
    """Read the requisition and the card's recipient (who = 'recruiter' or 'manager')."""
    manager = f"coalesce({REQ_ROW}?['_ta_hiringmanager_value'], {REQ_ROW}?['_ownerid_value'])"
    person = manager if who == "manager" else f"coalesce({REQ_ROW}?['_ta_recruiter_value'], {manager})"
    return [
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_recipient", list_rows("systemusers", f"systemuserid eq @{{{person}}}", None, 1)),
    ]


def check_click() -> dict:
    """Parse JSON of the click against schemas/card-payload.json, verbatim. A click that does not match fails the run, and
    the clicker gets the not-recorded notice from with_catch."""
    schema = json.loads((F.SCHEMAS / "card-payload.json").read_text())
    schema.pop("$schema", None)
    schema.pop("title", None)
    return {"type": "ParseJson", "inputs": {"content": f"@{CLICK}", "schema": schema}}


def after_click() -> list[tuple[str, dict]]:
    return [
        ("Post_card", post_card("first(outputs('Get_recipient')?['body/value'])?['domainname']")),
        ("Check_click", check_click()),
        ("Get_actor", list_rows("systemusers", "azureactivedirectoryobjectid eq @{body('Post_card')?['responder']?['objectId']}", None, 1)),
    ]


def log_row(
    req_id: str,
    kind: str,
    action_expr: str,
    artifact: str,
    artifact_id: str,
    version: str,
    comment: str,
    application: str | None = None,
    with_actor: bool = True,
    source: str = "Card",
) -> dict:
    """An Activity log row; the actor is the person who clicked the card (with_actor=False before anyone has)."""
    row = {
        "ta_name": f"@{{concat({action_expr}, ' by {source.lower()} at ', utcNow())}}",
        "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
        "ta_kind": v("Log kind", kind),
        "ta_action": f"@{{{action_expr}}}",
        "ta_artifact": artifact,
        "ta_artifactid": f"@{{{artifact_id}}}",
        "ta_artifactversion": f"@{version}",
        "ta_comment": f"@{{{comment}}}",
        "ta_source": v("Action source", source),
        "ta_occurredat": "@{utcNow()}",
        "ta_correlationid": f"@{{{REQ_ROW}?['ta_correlationid']}}",
    }
    if with_actor:
        row["ta_actor@odata.bind"] = bind_or_null("systemusers", ACTOR)
    if application:
        row["ta_application@odata.bind"] = f"/ta_applications(@{{{application}}})"
    return create_row("ta_activitylogs", row)


def comment_of(field: str = "comment") -> str:
    return f"if(empty(trim(coalesce({CLICK}?['{field}'], ''))), '(no comment)', {CLICK}?['{field}'])"


def transition(scope_name: str, target: str, action: str, to: str | None, comment: str, source: str = "Card") -> dict:
    params = {
        "Scope": scope_name,
        "TargetId": f"@{{{target}}}",
        "Action": action,
        "ActorId": f"@{{coalesce({ACTOR}, '')}}",
        "Source": source,
        "Comment": f"@{{{comment}}}",
        "CorrelationId": f"@{{{REQ_ROW}?['ta_correlationid']}}",
    }
    if to:
        params["To"] = to
    return unbound_action("ta_Transition", params)


def is_action(name: str) -> dict:
    return {"and": [{"equals": [f"@{CLICK}?['action']", name]}]}


def with_catch(try_actions: list[tuple[str, dict]], title: str, req_id: str) -> dict:
    """Try scope, then on failure an Activity log row of kind Error naming the failed steps (shown on the requisition)."""
    message = (
        "@concat(item()?['name'], ': ', coalesce(item()?['error']?['message'], ''), ' ', string(coalesce("
        "item()?['outputs']?['body']?['error']?['message'], item()?['outputs']?['errors'], '')))"
    )
    return {
        "Try": scope(try_actions),
        "Failed_steps": {
            **filter_array("@result('Try')", "@equals(item()?['status'], 'Failed')"),
            "runAfter": {"Try": ["Failed", "TimedOut"]},
        },
        "Failed_messages": {**select("@body('Failed_steps')", message), "runAfter": {"Failed_steps": ["Succeeded"]}},
        "Log_error": {
            **error_row(req_id, f"{title} card", "join(body('Failed_messages'), ' | ')"),
            "runAfter": {"Failed_messages": ["Succeeded"]},
        },
        # A card was answered before the failure (for example ta_Transition refused): its "Received" is not the end.
        "Answered_card": {
            **filter_array("@result('Try')", "@and(equals(item()?['name'], 'Post_card'), equals(item()?['status'], 'Succeeded'))"),
            "runAfter": {"Log_error": ["Succeeded", "Failed"]},
        },
        "If_card_answered": {
            **condition(
                {"and": [{"greater": ["@length(body('Answered_card'))", 0]}]},
                not_recorded(
                    "failed",
                    "Your response was not recorded",
                    "concat('GTAOS could not record it: ', " + F.truncate("join(body('Failed_messages'), ' | ')", 600) + ")",
                ),
            ),
            "runAfter": {"Answered_card": ["Succeeded"]},
        },
    }


KERNEL_ERROR = "coalesce(outputs('{}')?['body']?['error']?['message'], 'see the flow run')"


def error_row(req_id: str, title: str, message_expr: str) -> dict:
    """An Activity log row of kind Error on the requisition (shown on its case file)."""
    return create_row(
        "ta_activitylogs",
        {
            "ta_name": f"{title} FAILED at @{{utcNow()}}",
            "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
            "ta_kind": v("Log kind", "Error"),
            "ta_action": title,
            "ta_comment": "@{" + F.truncate(message_expr, 3900) + "}",
            "ta_source": v("Action source", "Flow"),
            "ta_occurredat": "@{utcNow()}",
            "ta_correlationid": "@{coalesce(triggerOutputs()?['body/ta_correlationid'], workflow()?['run']?['name'])}",
        },
    )


def record_url(app_url: str, entity: str, id_expr: str) -> str:
    return f"concat('{app_url}&pagetype=entityrecord&etn={entity}&id=', {id_expr})"


def code_app_url(base: str, req_id: str, app_id: str) -> str:
    return f"concat('{base}?page=queues&reqId=', {req_id}, '&applicationId=', {app_id})"


def common(req_id: str, version: str, artifact_id: str) -> dict[str, str]:
    return {
        "reqCode": f"{REQ_ROW}?['ta_requisitioncode']",
        "roleTitle": f"{REQ_ROW}?['ta_name']",
        "reqId": req_id,
        "correlationId": f"coalesce({REQ_ROW}?['ta_correlationid'], '')",
        "version": version,
        "artifactId": artifact_id,
        "validationMessage": "''",
    }


def proposed(entity_row: str) -> str:
    return f"@equals({entity_row}, {v('Version status', 'Proposed')})"


# ---------------------------------------------------------------------------------------------------------------------
# The five card flows


def lock_steps(
    req_id: str, cv_id: str, version: str, criteria: str, leave_out: str, comment: str, source: str, transition_comment: str
) -> tuple[list[tuple[str, dict]], dict]:
    """Lock a criteria version: shared by the Teams card and the code app (one implementation of the decision).

    Every criterion in `criteria` (a list expression) gets Included in lock = not in `leave_out` (an id array
    expression); the version becomes Locked by the actor; ta_Transition advances the requisition; the decision is
    logged. If the kernel refuses, the version goes back to Draft and the refusal is logged (the second return value,
    to be added next to the steps so it runs after Advance_status fails)."""
    lock = [
        (
            "For_each_criterion",
            F.foreach(
                f"@{criteria}",
                [
                    (
                        "Set_included",
                        update_row(
                            "ta_criterions",
                            "@{items('For_each_criterion')?['ta_criterionid']}",
                            {"ta_includedinlock": f"@not(contains({leave_out}, items('For_each_criterion')?['ta_criterionid']))"},
                        ),
                    )
                ],
            ),
        ),
        ("Filter_left_out", filter_array(f"@{criteria}", f"@contains({leave_out}, item()?['ta_criterionid'])")),
        ("Select_left_out", select("@body('Filter_left_out')", "@item()?['ta_name']")),
        (
            "Lock_version",
            update_row(
                "ta_criteriaversions",
                f"@{{{cv_id}}}",
                {
                    "ta_versionstatus": v("Version status", "Locked"),
                    "ta_lockedby@odata.bind": bind_or_null("systemusers", ACTOR),
                    "ta_lockedat": "@{utcNow()}",
                },
            ),
        ),
        # The kernel checks the lock (it reads the version just locked) before anything is logged as decided.
        ("Advance_status", transition("Requisition", req_id, "Advance", "Criteria locked", transition_comment, source)),
        (
            "Log_lock",
            log_row(
                req_id,
                "Decision",
                "'LockCriteria'",
                "Criteria version",
                cv_id,
                version,
                f"concat({comment}, ' | left out of the lock: ', if(empty(body('Select_left_out')), 'none', join(body('Select_left_out'), '; ')))",
                source=source,
            ),
        ),
        # Define the role is one process: the lock presses Optimize JD (no interview kit for interviewers, ADR 0015).
        # Only when no other AI action is waiting, so a run already under way is never cut short.
        ("Read_requested", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}} and ta_requestedaction eq null")),
        (
            "If_free",
            condition(
                {"and": [{"greater": ["@length(outputs('Read_requested')?['body/value'])", 0]}]},
                [
                    (
                        "Start_rewrite",
                        update_row(
                            "ta_requisitions",
                            f"@{{{req_id}}}",
                            {
                                "ta_requestedaction": v("Requested action", "Optimize JD"),
                                "ta_lastrun": f"Optimize JD: started after the criteria v@{{{version}}} lock at @{{utcNow()}}",
                            },
                        ),
                    )
                ],
            ),
        ),
    ]
    refused = {
        # ta_Transition refused (for example a closed requisition): the version goes back to Draft (Proposed would post
        # the card again on every refused click) and the reason is logged. Setting it to Proposed later re-sends the card.
        "Undo_lock": {
            **update_row(
                "ta_criteriaversions",
                f"@{{{cv_id}}}",
                {"ta_versionstatus": v("Version status", "Draft"), "ta_lockedat": None, "ta_lockedby@odata.bind": None},
            ),
            "runAfter": {"Advance_status": ["Failed"]},
        },
        "Log_refused": {
            **error_row(
                req_id,
                f"Criteria {source.lower()} decision",
                "concat('Lock refused by ta_Transition, version set back to Draft: ', " + KERNEL_ERROR.format("Advance_status") + ")",
            ),
            "runAfter": {"Undo_lock": ["Succeeded"]},
        },
    }
    return lock, refused


def request_changes_steps(req_id: str, cv_id: str, version: str, comment: str, source: str) -> list[tuple[str, dict]]:
    return [
        ("Back_to_draft", update_row("ta_criteriaversions", f"@{{{cv_id}}}", {"ta_versionstatus": v("Version status", "Draft")})),
        ("Log_changes", log_row(req_id, "Decision", "'RequestChanges'", "Criteria version", cv_id, version, comment, source=source)),
    ]


def flow_criteria_review(app_url: str, code_app: str | None = None) -> dict:
    req_id, cv_id, version = T("_ta_requisition_value"), T("ta_criteriaversionid"), T("ta_version")
    must = f"equals(item()?['ta_criteriontype'], {v('Criterion type', 'Must have')})"
    line = "concat('- ', item()?['ta_name'], if(equals(item()?['ta_includedinlock'], false), ' (left out of the lock)', ''))"
    flagged = (
        "concat('- ', item()?['ta_name'], ': **', item()?['ta_flag@OData.Community.Display.V1.FormattedValue'], '**. ', "
        "coalesce(item()?['ta_flagreason'], ''))"
    )
    values = {
        **common(req_id, version, cv_id),
        "mustHaveCount": "length(body('Filter_must'))",
        "niceToHaveCount": "length(body('Filter_nice'))",
        "flaggedCount": "length(body('Filter_flagged'))",
        "mustHaveText": f"join(body('Select_must'), {NL})",
        "niceToHaveText": f"join(body('Select_nice'), {NL})",
        "flaggedText": f"if(empty(body('Select_flagged')), 'None', join(body('Select_flagged'), {NL}))",
        "editUrl": f"concat('{code_app}?page=criteria&reqId=', {req_id})" if code_app else record_url(app_url, "ta_criteriaversion", cv_id),
        # One "leave out" checkbox per flagged criterion, all ticked: a flagged criterion stays in the lock only if the
        # manager unticks it, so a quick click on Lock never keeps a criterion the agent flagged.
        "flaggedChoices": "body('Select_flagged_choices')",
        "flaggedIds": "join(body('Select_flagged_ids'), ',')",
        "hasFlagged": "greater(length(body('Filter_flagged')), 0)",
    }
    lock, refused = lock_steps(
        req_id,
        cv_id,
        version,
        "body('Filter_flagged')",
        f"split(coalesce({CLICK}?['leaveOut'], ''), ',')",
        comment_of(),
        "Card",
        "'Criteria locked from the Teams card'",
    )
    changes = request_changes_steps(req_id, cv_id, version, comment_of(), "Card")
    try_actions = [
        *people_steps(req_id, "manager"),
        ("List_criteria", list_rows("ta_criterions", f"_ta_criteriaversion_value eq @{{{cv_id}}}", "ta_ordinal asc")),
        ("Filter_must", filter_array("@outputs('List_criteria')?['body/value']", f"@{must}")),
        ("Filter_nice", filter_array("@outputs('List_criteria')?['body/value']", f"@not({must})")),
        (
            "Filter_flagged",
            filter_array("@outputs('List_criteria')?['body/value']", f"@not(equals(item()?['ta_flag'], {v('Criterion flag', 'None')}))"),
        ),
        ("Select_must", select("@body('Filter_must')", f"@{line}")),
        ("Select_nice", select("@body('Filter_nice')", f"@{line}")),
        ("Select_flagged", select("@body('Filter_flagged')", f"@{flagged}")),
        (
            "Select_flagged_choices",
            select(
                "@body('Filter_flagged')",
                {
                    "title": "@concat(string(item()?['ta_ordinal']), '. ', item()?['ta_name'])",
                    "value": "@item()?['ta_criterionid']",
                },
            ),
        ),
        ("Select_flagged_ids", select("@body('Filter_flagged')", "@item()?['ta_criterionid']")),
        ("Compose_card", compose(card("criteria-review", values, raw=frozenset({"flaggedChoices", "hasFlagged"})))),
        *after_click(),
        ("Get_version_now", list_rows("ta_criteriaversions", f"ta_criteriaversionid eq @{{{cv_id}}}", None, 1)),
        (
            "If_still_proposed",
            condition(
                {"and": [{"equals": [f"@{first('Get_version_now', 'ta_versionstatus')}", v("Version status", "Proposed")]}]},
                [
                    (
                        "If_lock",
                        {
                            "type": "If",
                            "expression": is_action("LockCriteria"),
                            "actions": {**F.seq(lock), **refused},
                            "else": {"actions": F.seq(changes)},
                        },
                    )
                ],
                not_recorded("stale", "Your decision was not recorded", STALE),
            ),
        ),
    ]
    trigger = row_trigger("ta_criteriaversion", "ta_versionstatus", proposed(T("ta_versionstatus")))
    return definition(trigger, with_catch(try_actions, "Criteria review", req_id))


APP_INPUTS = {
    "criteriaVersionId": "The criteria version the screen showed",
    "decision": "LockCriteria or RequestChanges",
    "leaveOut": "Comma-separated criterion ids to leave out of the lock",
    "comment": "The person's comment; required for RequestChanges",
    "actorId": "System user id of the person who decided",
    "rowVersion": "The version's row version when the screen read it; empty skips the check",
}
TB = "triggerBody()?['{}']".format


def app_trigger(inputs: dict[str, str], required: list[str]) -> dict:
    """'When Power Apps calls a flow (V2)' with text inputs; the GTAOS code app calls it (pa app add flow)."""
    return {
        "type": "Request",
        "kind": "PowerAppV2",
        "inputs": {
            "schema": {
                "type": "object",
                "properties": {
                    key: {
                        "title": key,
                        "type": "string",
                        "x-ms-dynamically-added": True,
                        "description": description,
                        "x-ms-content-hint": "TEXT",
                    }
                    for key, description in inputs.items()
                },
                "required": required,
            }
        },
    }


def app_respond(name: str, run_after: dict[str, list[str]], result: str, message: str) -> dict:
    """'Respond to a PowerApp or flow' with result (ok | refused | failed) and a message for the screen."""
    return {
        "type": "Response",
        "kind": "PowerApp",
        "inputs": {
            "statusCode": 200,
            "body": {"result": result, "message": message},
            "schema": {
                "type": "object",
                "properties": {
                    "result": {"title": "result", "x-ms-dynamically-added": True, "type": "string"},
                    "message": {"title": "message", "x-ms-dynamically-added": True, "type": "string"},
                },
            },
        },
        "runAfter": run_after,
    }


def set_var(name: str, value: str) -> dict:
    return {"type": "SetVariable", "inputs": {"name": name, "value": value}}


def flow_app_criteria_decision() -> dict:
    """The code app's Lock criteria and Request changes: the same steps as the Teams card, started from the screen.

    Refuses when the version is no longer Proposed or changed since the screen read it. The person is the actorId
    input (the code app's signed-in user); Source is App."""
    cv_row = "first(outputs('Get_version')?['body/value'])"
    req_id, cv_id, version = f"{cv_row}?['_ta_requisition_value']", f"{cv_row}?['ta_criteriaversionid']", f"{cv_row}?['ta_version']"
    comment = f"if(empty(trim(coalesce({TB('comment')}, ''))), '(no comment)', {TB('comment')})"
    leave_out = f"split(coalesce({TB('leaveOut')}, ''), ',')"
    lock, refused = lock_steps(
        req_id,
        cv_id,
        version,
        "outputs('List_criteria')?['body/value']",
        leave_out,
        comment,
        "App",
        "'Criteria locked from the GTAOS app'",
    )
    refused["Set_refused"] = {
        **set_var(
            "message",
            "@{concat('The kernel refused the lock, so the version went back to Draft: ', " + KERNEL_ERROR.format("Advance_status") + ")}",
        ),
        "runAfter": {"Log_refused": ["Succeeded"]},
    }
    lock_branch = {
        **F.seq([("List_criteria", list_rows("ta_criterions", f"_ta_criteriaversion_value eq @{{{cv_id}}}", "ta_ordinal asc")), *lock]),
        **refused,
    }
    lock_branch["Set_locked"] = {**set_var("result", "ok"), "runAfter": {"Log_lock": ["Succeeded"]}}
    changes = [
        *request_changes_steps(req_id, cv_id, version, comment, "App"),
        ("Set_changed", set_var("result", "ok")),
    ]
    no_comment = [("Set_need_comment", set_var("message", "A comment is required to request changes."))]
    current = {
        "and": [
            {"equals": [f"@{cv_row}?['ta_versionstatus']", v("Version status", "Proposed")]},
            {
                "or": [
                    {"equals": [f"@empty(coalesce({TB('rowVersion')}, ''))", True]},
                    {"equals": [f"@string({cv_row}?['versionnumber'])", f"@{TB('rowVersion')}"]},
                ]
            },
        ]
    }
    decide = {
        "type": "If",
        "expression": {"and": [{"equals": [f"@{TB('decision')}", "LockCriteria"]}]},
        "actions": lock_branch,
        "else": {
            "actions": {
                "If_comment": condition({"and": [{"equals": [f"@empty(trim(coalesce({TB('comment')}, '')))", False]}]}, changes, no_comment)
            }
        },
    }
    stale = [
        (
            "Set_stale",
            set_var(
                "message",
                "@{concat('Criteria v', string("
                + version
                + "), ' is no longer Proposed or changed since the screen loaded. Refresh and try again.')}",
            ),
        )
    ]
    try_actions = [
        ("Get_version", list_rows("ta_criteriaversions", f"ta_criteriaversionid eq @{{{TB('criteriaVersionId')}}}", None, 1)),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        ("If_current", {**condition(current, [], stale), "actions": {"Decide": {**decide, "runAfter": {}}}}),
    ]
    return app_flow(try_actions, req_id, "App criteria decision", APP_INPUTS, ["criteriaVersionId", "decision", "actorId"])


OUTCOME_INPUTS = {
    "applicationId": "The application the screen showed",
    "interviewKitId": "The interview kit the scorecards were built on; empty when the interviews had no kit (ADR 0015)",
    "decision": "Proceed, Hold or Close",
    "reason": "The person's reason; required for every outcome",
    "actorId": "System user id of the person who decided",
}


def flow_app_record_outcome() -> dict:
    """The code app's Record outcome: the outcome card's own steps, started from the Ratings screen. Refuses an unknown
    decision, an outcome without a reason, and a second outcome for the same application and kit."""
    app_row = "first(outputs('Get_application')?['body/value'])"
    kit_row = "first(outputs('Get_kit')?['body/value'])"
    # No kit (ADR 0015): the outcome is still one per application, recorded against the empty id.
    req_id, app_id, kit_id, kit_version = (
        f"{app_row}?['_ta_requisition_value']",
        f"{app_row}?['ta_applicationid']",
        f"coalesce({kit_row}?['ta_interviewkitid'], '{NO_KIT}')",
        f"{kit_row}?['ta_version']",
    )
    decision = f"trim(coalesce({TB('decision')}, ''))"
    reason = f"if(empty(trim(coalesce({TB('reason')}, ''))), '(no reason)', {TB('reason')})"
    steps = outcome_steps(req_id, app_id, kit_id, kit_version, decision, reason, "App")
    if_recorded = dict(steps[1][1])
    if_recorded["actions"] = {
        **if_recorded["actions"],
        "Set_recorded": {**set_var("result", "ok"), "runAfter": {"Log_outcome": ["Succeeded"]}},
    }
    if_recorded["else"] = {
        "actions": {
            **if_recorded["else"]["actions"],
            "Set_not_recorded": {
                **set_var(
                    "message",
                    "@{if(greater(length(outputs('List_outcomes')?['body/value']), 0), "
                    "'An outcome is already recorded for this application.', 'Choose Proceed, Hold or Close.')}",
                ),
                "runAfter": {"Log_not_recorded": ["Succeeded"]},
            },
        }
    }
    needs_reason = {"and": [{"equals": [f"@empty(trim(coalesce({TB('reason')}, '')))", True]}]}
    try_actions = [
        ("Get_application", list_rows("ta_applications", f"ta_applicationid eq @{{{TB('applicationId')}}}", None, 1)),
        (
            "Get_kit",
            list_rows(
                "ta_interviewkits",
                f"ta_interviewkitid eq @{{if(empty({TB('interviewKitId')}), '{NO_KIT}', {TB('interviewKitId')})}}",
                None,
                1,
            ),
        ),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        (
            "If_reason_missing",
            {
                **condition(needs_reason, [("Set_need_reason", set_var("message", "A reason is required for every outcome."))]),
                "else": {"actions": F.seq([steps[0], ("If_recorded", if_recorded)])},
            },
        ),
    ]
    return app_flow(try_actions, req_id, "App record outcome", OUTCOME_INPUTS, ["applicationId", "decision", "actorId"])


KIT_INPUTS = {
    "interviewKitId": "The interview kit the screen showed",
    "decision": "Publish or RequestChanges",
    "comment": "The person's comment; required for RequestChanges",
    "actorId": "System user id of the person who decided",
    "rowVersion": "The kit's row version when the screen read it; empty skips the check",
}


def flow_app_kit_decision() -> dict:
    """The code app's Publish and Request changes for an interview kit: the kit card's own steps, started from the
    Interview kit screen. Refuses when the kit is no longer Proposed or changed since the screen read it, and Request
    changes without a comment."""
    kit_row = "first(outputs('Get_kit')?['body/value'])"
    req_id, kit_id, version = f"{kit_row}?['_ta_requisition_value']", f"{kit_row}?['ta_interviewkitid']", f"{kit_row}?['ta_version']"
    comment = f"if(empty(trim(coalesce({TB('comment')}, ''))), '(no comment)', {TB('comment')})"
    publish, changes = kit_decision_steps(req_id, kit_id, version, comment, "App")
    current = {
        "and": [
            {"equals": [f"@{kit_row}?['ta_versionstatus']", v("Version status", "Proposed")]},
            {
                "or": [
                    {"equals": [f"@empty(coalesce({TB('rowVersion')}, ''))", True]},
                    {"equals": [f"@string({kit_row}?['versionnumber'])", f"@{TB('rowVersion')}"]},
                ]
            },
        ]
    }
    no_comment = [("Set_need_comment", set_var("message", "A comment is required to request changes."))]
    decide = condition(
        {"and": [{"equals": [f"@{TB('decision')}", "Publish"]}]},
        [*publish, ("Set_published", set_var("result", "ok"))],
        [
            (
                "If_comment",
                condition(
                    {"and": [{"equals": [f"@empty(trim(coalesce({TB('comment')}, '')))", False]}]},
                    [*changes, ("Set_changed", set_var("result", "ok"))],
                    no_comment,
                ),
            )
        ],
    )
    stale = [
        (
            "Set_stale",
            set_var(
                "message",
                "@{concat('Interview kit v', string(" + version + "), ' is no longer Proposed or changed since the screen loaded. "
                "Refresh and try again.')}",
            ),
        )
    ]
    try_actions = [
        ("Get_kit", list_rows("ta_interviewkits", f"ta_interviewkitid eq @{{{TB('interviewKitId')}}}", None, 1)),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        ("If_current", {**condition(current, [], stale), "actions": {"Decide": {**decide, "runAfter": {}}}}),
    ]
    return app_flow(try_actions, req_id, "App kit decision", KIT_INPUTS, ["interviewKitId", "decision", "actorId"])


def jd_decision_steps(
    req_id: str, jd_id: str, version: str, comment: str, source: str
) -> tuple[list[tuple[str, dict]], list[tuple[str, dict]]]:
    """Approve an optimized JD, or send it back to Draft. Approving supersedes the JD approved before it and makes this
    one the requisition's JD in use. Only the code app's JD page decides this (CLAUDE.md: JD approval is an app page)."""
    approve = [
        (
            "Approve_jd",
            update_row(
                "ta_jdversions",
                f"@{{{jd_id}}}",
                {
                    "ta_versionstatus": v("Version status", "Approved"),
                    "ta_approvedby@odata.bind": bind_or_null("systemusers", ACTOR),
                    "ta_approvedat": "@{utcNow()}",
                },
            ),
        ),
        (
            "List_approved_before",
            list_rows(
                "ta_jdversions",
                f"_ta_requisition_value eq @{{{req_id}}} and ta_jdversionid ne @{{{jd_id}}} "
                f"and ta_versionstatus eq {v('Version status', 'Approved')}",
            ),
        ),
        (
            "For_each_approved_before",
            F.foreach(
                "@outputs('List_approved_before')?['body/value']",
                [
                    (
                        "Supersede_jd",
                        update_row(
                            "ta_jdversions",
                            "@{items('For_each_approved_before')?['ta_jdversionid']}",
                            {"ta_versionstatus": v("Version status", "Superseded")},
                        ),
                    )
                ],
            ),
        ),
        (
            "Set_jd_in_use",
            update_row("ta_requisitions", f"@{{{req_id}}}", {"ta_currentjdversion@odata.bind": f"/ta_jdversions(@{{{jd_id}}})"}),
        ),
        ("Log_approve", log_row(req_id, "Decision", "'Approve'", "JD version", jd_id, version, comment, source=source)),
    ]
    changes = [
        ("Back_to_draft", update_row("ta_jdversions", f"@{{{jd_id}}}", {"ta_versionstatus": v("Version status", "Draft")})),
        ("Log_changes", log_row(req_id, "Decision", "'RequestChanges'", "JD version", jd_id, version, comment, source=source)),
    ]
    return approve, changes


JD_INPUTS = {
    "jdVersionId": "The JD version the screen showed",
    "decision": "Approve or RequestChanges",
    "comment": "The person's comment; required for RequestChanges",
    "actorId": "System user id of the person who decided",
    "rowVersion": "The JD version's row version when the screen read it; empty skips the check",
}


def flow_app_jd_decision() -> dict:
    """The code app's Approve and Request changes for an optimized JD. Refuses when the version is no longer Proposed or
    changed since the screen read it, and Request changes without a comment."""
    jd_row = "first(outputs('Get_jd')?['body/value'])"
    req_id, jd_id, version = f"{jd_row}?['_ta_requisition_value']", f"{jd_row}?['ta_jdversionid']", f"{jd_row}?['ta_version']"
    comment = f"if(empty(trim(coalesce({TB('comment')}, ''))), '(no comment)', {TB('comment')})"
    approve, changes = jd_decision_steps(req_id, jd_id, version, comment, "App")
    current = {
        "and": [
            {"equals": [f"@{jd_row}?['ta_versionstatus']", v("Version status", "Proposed")]},
            {
                "or": [
                    {"equals": [f"@empty(coalesce({TB('rowVersion')}, ''))", True]},
                    {"equals": [f"@string({jd_row}?['versionnumber'])", f"@{TB('rowVersion')}"]},
                ]
            },
        ]
    }
    decide = condition(
        {"and": [{"equals": [f"@{TB('decision')}", "Approve"]}]},
        [*approve, ("Set_approved", set_var("result", "ok"))],
        [
            (
                "If_comment",
                condition(
                    {"and": [{"equals": [f"@empty(trim(coalesce({TB('comment')}, '')))", False]}]},
                    [*changes, ("Set_changed", set_var("result", "ok"))],
                    [("Set_need_comment", set_var("message", "A comment is required to request changes."))],
                ),
            )
        ],
    )
    stale = [
        (
            "Set_stale",
            set_var(
                "message",
                "@{concat('JD v', string(" + version + "), ' is no longer Proposed or changed since the screen loaded. "
                "Refresh and try again.')}",
            ),
        )
    ]
    try_actions = [
        ("Get_jd", list_rows("ta_jdversions", f"ta_jdversionid eq @{{{TB('jdVersionId')}}}", None, 1)),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        ("If_current", {**condition(current, [], stale), "actions": {"Decide": {**decide, "runAfter": {}}}}),
    ]
    return app_flow(try_actions, req_id, "App JD decision", JD_INPUTS, ["jdVersionId", "decision", "actorId"])


BRIEF_INPUTS = {
    "marketBriefId": "The market brief the screen showed",
    "comment": "Optional comment",
    "actorId": "System user id of the person who acknowledged",
    "rowVersion": "The brief's row version when the screen read it; empty skips the check",
}


def flow_app_brief_acknowledge() -> dict:
    """The code app's Acknowledge on the Market page: the brief card's own steps. Refuses when the brief is no longer
    Proposed or changed since the screen read it."""
    brief_row = "first(outputs('Get_brief')?['body/value'])"
    req_id, brief_id, version = (
        f"{brief_row}?['_ta_requisition_value']",
        f"{brief_row}?['ta_marketbriefid']",
        f"{brief_row}?['ta_version']",
    )
    comment = f"if(empty(trim(coalesce({TB('comment')}, ''))), 'Brief acknowledged', {TB('comment')})"
    current = {
        "and": [
            {"equals": [f"@{brief_row}?['ta_versionstatus']", v("Version status", "Proposed")]},
            {
                "or": [
                    {"equals": [f"@empty(coalesce({TB('rowVersion')}, ''))", True]},
                    {"equals": [f"@string({brief_row}?['versionnumber'])", f"@{TB('rowVersion')}"]},
                ]
            },
        ]
    }
    stale = [
        (
            "Set_stale",
            set_var(
                "message",
                "@{concat('Market brief v', string(" + version + "), ' is no longer Proposed or changed since the screen loaded. "
                "Refresh and try again.')}",
            ),
        )
    ]
    acknowledge = [*brief_acknowledge_steps(req_id, brief_id, version, comment, "App"), ("Set_acknowledged", set_var("result", "ok"))]
    try_actions = [
        ("Get_brief", list_rows("ta_marketbriefs", f"ta_marketbriefid eq @{{{TB('marketBriefId')}}}", None, 1)),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        ("If_current", condition(current, acknowledge, stale)),
    ]
    return app_flow(try_actions, req_id, "App brief acknowledge", BRIEF_INPUTS, ["marketBriefId", "actorId"])


def app_flow(try_actions: list[tuple[str, dict]], req_id: str, title: str, inputs: dict[str, str], required: list[str]) -> dict:
    """A flow the code app calls: result/message variables, the steps in a Try scope, an Error row if they fail, and
    the answer to the app."""
    actions = {
        "Init_result": {"type": "InitializeVariable", "inputs": {"variables": [{"name": "result", "type": "string", "value": "refused"}]}},
        "Init_message": {
            "type": "InitializeVariable",
            "inputs": {"variables": [{"name": "message", "type": "string", "value": ""}]},
            "runAfter": {"Init_result": ["Succeeded"]},
        },
        "Try": {**scope(try_actions), "runAfter": {"Init_message": ["Succeeded"]}},
        "Log_error": {
            **error_row(req_id, title, "concat('Failed: ', coalesce(variables('message'), ''), ' (see the flow run)')"),
            "runAfter": {"Try": ["Failed", "TimedOut"]},
        },
        "Respond": app_respond(
            "Respond",
            {"Log_error": ["Succeeded", "Failed", "Skipped"]},
            "@{variables('result')}",
            "@{if(empty(variables('message')), if(equals(variables('result'), 'ok'), 'Done.', "
            "'The decision failed; the Activity log or the flow run says why.'), variables('message'))}",
        ),
    }
    return {
        "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        "contentVersion": "1.0.0.0",
        "parameters": {
            "$connections": {"defaultValue": {}, "type": "Object"},
            "$authentication": {"defaultValue": {}, "type": "SecureObject"},
        },
        "triggers": {"manual": app_trigger(inputs, required)},
        "actions": actions,
    }


def brief_acknowledge_steps(req_id: str, brief_id: str, version: str, comment: str, source: str) -> list[tuple[str, dict]]:
    """Acknowledge a market brief: shared by the Teams brief card and the code app."""
    return [
        (
            "Acknowledge_brief",
            update_row(
                "ta_marketbriefs",
                f"@{{{brief_id}}}",
                {
                    "ta_versionstatus": v("Version status", "Acknowledged"),
                    "ta_acknowledgedby@odata.bind": bind_or_null("systemusers", ACTOR),
                    "ta_acknowledgedat": "@{utcNow()}",
                },
            ),
        ),
        ("Log_acknowledge", log_row(req_id, "Decision", "'Acknowledge'", "Market brief", brief_id, version, comment, source=source)),
    ]


def flow_market_brief(app_url: str, code_app: str | None = None) -> dict:
    req_id, brief_id, version = T("_ta_requisition_value"), T("ta_marketbriefid"), T("ta_version")
    finding = (
        "concat('- **', item()?['ta_category@OData.Community.Display.V1.FormattedValue'], '** (', "
        "item()?['ta_confidence@OData.Community.Display.V1.FormattedValue'], ' confidence): ', item()?['ta_name'], "
        "if(empty(item()?['ta_citation']), '', concat(' [', item()?['ta_citation'], ']')))"
    )
    sample = "startsWith(coalesce(first(outputs('Get_fetch')?['body/value'])?['ta_source'], ''), 'Sample data')"
    values = {
        **common(req_id, version, brief_id),
        "querySummary": f"coalesce({T('ta_querysummary')}, '')",
        "guardResult": "'Role, location and criterion names only'",
        # A brief built on sample research (ADR 0023) says so where the source and the advice line are.
        "asOf": f"if({sample}, 'SAMPLE DATA: written by AI, not real market figures (ADR 0023)', 'Public web sources, fetched for this brief (ADR 0008)')",
        "advisory": f"if({sample}, 'Sample data, not real market figures: the figures are illustrative and written by AI, for a demonstration "
        "where live web research is not available. Do not use them for a pay decision. Only the role, location and skill names were sent.', "
        "'Advisory only. Every finding cites a figure from public web sources, checked against its source text, with a confidence label. "
        "Only the role, location and skill names were sent.')",
        "findingsText": f"join(body('Select_findings'), {NL})",
        "briefUrl": f"concat('{code_app}?page=market&reqId=', {req_id})" if code_app else record_url(app_url, "ta_marketbrief", brief_id),
    }
    acknowledge = brief_acknowledge_steps(req_id, brief_id, version, "'Brief acknowledged'", "Card")
    try_actions = [
        *people_steps(req_id, "recruiter"),
        ("List_findings", list_rows("ta_marketfindings", f"_ta_marketbrief_value eq @{{{brief_id}}}", "ta_category asc")),
        ("Select_findings", select("@outputs('List_findings')?['body/value']", f"@{finding}")),
        (
            "Get_fetch",
            list_rows(
                "ta_marketfetches",
                f"ta_marketfetchid eq @{{coalesce({T('_ta_marketfetch_value')}, '00000000-0000-0000-0000-000000000000')}}",
                None,
                1,
            ),
        ),
        ("Compose_card", compose(card("market-brief", values))),
        *after_click(),
        ("Get_brief_now", list_rows("ta_marketbriefs", f"ta_marketbriefid eq @{{{brief_id}}}", None, 1)),
        (
            "If_still_proposed",
            condition(
                {"and": [{"equals": [f"@{first('Get_brief_now', 'ta_versionstatus')}", v("Version status", "Proposed")]}]},
                acknowledge,
                not_recorded("stale", "Your decision was not recorded", STALE),
            ),
        ),
    ]
    trigger = row_trigger("ta_marketbrief", "ta_versionstatus", proposed(T("ta_versionstatus")))
    return definition(trigger, with_catch(try_actions, "Market brief", req_id))


def flow_candidate_evidence(app_url: str, code_app: str | None = None) -> dict:
    req_id, app_id = T("_ta_requisition_value"), T("ta_applicationid")
    ev = "first(outputs('Get_evidence')?['body/value'])"
    ev_id, version = f"{ev}?['ta_evidenceversionid']", f"{ev}?['ta_version']"
    item = (
        "concat('- ', coalesce(item()?['_ta_criterion_value@OData.Community.Display.V1.FormattedValue'], item()?['ta_name']), ': **', "
        "item()?['ta_verdict@OData.Community.Display.V1.FormattedValue'], '**', "
        "if(empty(item()?['ta_quote']), '', concat(' \"', item()?['ta_quote'], '\"')), if(equals(item()?['ta_quoteverified'], true), ' ✓', ''))"
    )
    values = {
        **common(req_id, version, ev_id),
        "applicationId": app_id,
        "candidateCode": CANDIDATE_CODE,
        "queue": fmt(TRIGGER_ROW, "ta_queue"),
        "triageReason": f"coalesce({ev}?['ta_triagereason'], '')",
        "criteriaVersion": "string(coalesce(first(outputs('Get_criteria_version')?['body/value'])?['ta_version'], '?'))",
        "evidenceText": f"join(body('Select_items'), {NL})",
        "applicationUrl": code_app_url(code_app, req_id, app_id) if code_app else record_url(app_url, "ta_application", app_id),
    }

    def move(action: str) -> list[tuple[str, dict]]:
        # The kernel moves the queue first; the decision is logged only if it accepted the move. A move needs a reason,
        # as in the app; without one nothing moves and the clicker is told.
        no_reason = {"and": [{"equals": [f"@empty(trim(coalesce({CLICK}?['reason'], '')))", True]}]}
        steps = [
            (f"Transition_{action}", transition("Application", app_id, action, None, comment_of("reason"))),
            (
                f"Log_{action}",
                log_row(req_id, "Decision", f"'{action}'", "Evidence version", ev_id, version, comment_of("reason"), app_id),
            ),
        ]
        return [
            (
                f"If_{action}_reason",
                condition(
                    no_reason,
                    not_recorded(f"reason_{action}", "Your decision was not recorded", NO_REASON),
                    steps,
                ),
            )
        ]

    screened = "or(" + ", ".join(f"equals({T('ta_queue')}, {v('Queue', q)})" for q in SCREENED) + ")"
    when = f"@and({screened}, not(empty({T('_ta_currentevidenceversion_value')})))"
    try_actions = [
        *people_steps(req_id, "recruiter"),
        (
            "Get_evidence",
            list_rows("ta_evidenceversions", f"ta_evidenceversionid eq @{{{T('_ta_currentevidenceversion_value')}}}", None, 1),
        ),
        ("List_items", list_rows("ta_evidenceitems", f"_ta_evidenceversion_value eq @{{{ev_id}}}", "createdon asc")),
        ("Select_items", select("@outputs('List_items')?['body/value']", f"@{item}")),
        *candidate_steps(T("_ta_candidate_value")),
        (
            "Get_criteria_version",
            list_rows("ta_criteriaversions", f"ta_criteriaversionid eq @{{{ev}?['_ta_criteriaversion_value']}}", None, 1),
        ),
        ("Compose_card", compose(card("candidate-evidence", values))),
        *after_click(),
        ("Get_application_now", list_rows("ta_applications", f"ta_applicationid eq @{{{app_id}}}", None, 1)),
        (
            "If_same_evidence",
            condition(
                {
                    "and": [
                        {"equals": [f"@{first('Get_application_now', '_ta_currentevidenceversion_value')}", f"@{ev_id}"]},
                        {"equals": [f"@{first('Get_application_now', 'ta_queue')}", f"@{T('ta_queue')}"]},
                    ]
                },
                [("If_interview", condition(is_action("MoveToInterview"), move("MoveToInterview"), move("PutOnHold")))],
                not_recorded("stale", "Your decision was not recorded", STALE),
            ),
        ),
    ]
    trigger = row_trigger("ta_application", "ta_queue", when)
    return definition(trigger, with_catch(try_actions, "Candidate evidence", req_id))


RATINGS = ["1 Below bar", "2 Partly meets", "3 Meets", "4 Exceeds"]


def flow_scorecard_card(app_url: str, code_app: str | None = None) -> dict:
    """A new pending scorecard: the scorecard card to its interviewer, filled in and submitted on the card (ADR 0009).

    One block per criterion of the kit's criteria version, must-haves first: the criterion, the rubric's meets line,
    the kit's questions and this candidate's probes behind a toggle, a rating and the evidence heard. On submit it
    writes nothing unless the scorecard is still Pending with the same interviewer and the app's two rules hold
    (domain/scorecards.ts submitProblems: every must-have rated, every rating with its evidence); otherwise it posts the
    interviewer cards/scorecard-not-saved.json. Then one item per criterion (created, or updated over an app draft),
    the notes, status Submitted and a Decision row. Submitted fires the outcome card, as a submit in the app does."""
    req_id, card_id, app_id = T("_ta_requisition_value"), T("ta_scorecardid"), T("_ta_application_value")
    kit = "first(outputs('Get_kit')?['body/value'])"
    kit_version = f"{kit}?['ta_version']"
    interviewer = "first(outputs('Get_interviewer')?['body/value'])"
    now = "first(outputs('Get_scorecard_now')?['body/value'])"
    url = (
        f"concat('{code_app}?page=scorecards&reqId=', {req_id}, '&scorecardId=', {card_id})"
        if code_app
        else record_url(app_url, "ta_scorecard", card_id)
    )
    must_have = v("Criterion type", "Must have")
    probe = v("Question kind", "Probe")
    crit = "items('For_each_criterion')"
    cid = f"{crit}?['ta_criterionid']"
    is_must = f"equals({crit}?['ta_criteriontype'], {must_have})"
    lines = "body('Select_lines')"
    # The rubric is on the kit's questions; probes have none, and can sort first (both number from 1).
    meets = "first(body('Filter_kit_questions'))?['ta_rubricmeets']"
    block = {
        "type": "Container",
        "separator": True,
        "spacing": "Large",
        "items": [
            {
                "type": "TextBlock",
                "wrap": True,
                "weight": "Bolder",
                "text": f"@{{if({is_must}, 'Must have', 'Nice to have')}} · @{{{crit}?['ta_name']}}",
            },
            {
                "type": "TextBlock",
                "wrap": True,
                "isSubtle": True,
                "size": "Small",
                "text": f"@{{if(empty({meets}), ' ', concat('Meets: ', {meets}))}}",
            },
            {
                "type": "ActionSet",
                "actions": [
                    {"type": "Action.ToggleVisibility", "title": "Show questions", "targetElements": [f"@{{concat('q_', {cid})}}"]}
                ],
            },
            {
                "type": "Container",
                "id": f"@{{concat('q_', {cid})}}",
                "isVisible": False,
                "items": [
                    {
                        "type": "TextBlock",
                        "wrap": True,
                        "size": "Small",
                        "text": f"@{{if(empty({lines}), 'No questions for this criterion in the kit.', join({lines}, {NL}))}}",
                    }
                ],
            },
            {
                "type": "Input.ChoiceSet",
                "id": f"@{{concat('rating_', {cid})}}",
                "label": "Rating",
                "style": "compact",
                "placeholder": "Choose a rating",
                "isRequired": f"@{is_must}",
                "errorMessage": "Rate this must-have",
                "choices": [{"title": r, "value": str(v("Rating", r))} for r in RATINGS],
            },
            {
                "type": "Input.Text",
                "id": f"@{{concat('evidence_', {cid})}}",
                "label": "Evidence heard",
                "isMultiline": True,
                "maxLength": 2000,
                "isRequired": f"@{is_must}",
                "errorMessage": "Add the evidence you heard",
            },
        ],
    }
    build_blocks = [
        (
            "Filter_questions",
            filter_array(
                "@outputs('List_questions')?['body/value']",
                f"@and(equals(item()?['_ta_criterion_value'], {cid}), or(not(equals(item()?['ta_kind'], {probe})), equals(item()?['_ta_application_value'], {app_id})))",
            ),
        ),
        ("Filter_kit_questions", filter_array("@body('Filter_questions')", f"@not(equals(item()?['ta_kind'], {probe}))")),
        (
            "Select_lines",
            select(
                "@body('Filter_questions')", f"@concat('- ', if(equals(item()?['ta_kind'], {probe}), 'Probe: ', ''), item()?['ta_name'])"
            ),
        ),
        ("Append_block", {"type": "AppendToArrayVariable", "inputs": {"name": "Blocks", "value": block}}),
    ]
    values = {
        **common(req_id, f"string(coalesce({T('versionnumber')}, ''))", card_id),
        "applicationId": app_id,
        "candidateCode": CANDIDATE_CODE,
        "kitVersion": f"string(coalesce({kit_version}, '?'))",
        "dueText": f"if(empty({T('ta_dueat')}), 'No due date', formatDateTime({T('ta_dueat')}, 'd MMM yyyy'))",
        "scorecardUrl": url,
        "criteriaBlocks": "variables('Blocks')",
    }
    rating = f"{CLICK}?[concat('rating_', {{id}})]"
    evidence = f"{CLICK}?[concat('evidence_', {{id}})]"
    r_item, e_item = rating.format(id="item()?['ta_criterionid']"), evidence.format(id="item()?['ta_criterionid']")
    problem = (
        f"@if(and(equals(item()?['ta_criteriontype'], {must_have}), empty(coalesce({r_item}, ''))), "
        f"concat('Rate the must-have \"', item()?['ta_name'], '\".'), "
        f"if(and(not(empty(coalesce({r_item}, ''))), empty(trim(coalesce({e_item}, '')))), "
        f"concat('Add the evidence you heard for \"', item()?['ta_name'], '\".'), ''))"
    )
    each = "items('For_each_rated')"
    r_each = rating.format(id=f"{each}?['ta_criterionid']")
    e_each = evidence.format(id=f"{each}?['ta_criterionid']")
    rating_value = f"@if(empty(coalesce({r_each}, '')), null, int({r_each}))"
    evidence_value = f"@{{coalesce({e_each}, '')}}"
    existing = "first(body('Filter_item'))?['ta_scorecarditemid']"
    write_items = [
        (
            "Filter_item",
            filter_array("@outputs('List_items')?['body/value']", f"@equals(item()?['_ta_criterion_value'], {each}?['ta_criterionid'])"),
        ),
        (
            "If_item_exists",
            condition(
                {"and": [{"greater": ["@length(body('Filter_item'))", 0]}]},
                [
                    (
                        "Update_item",
                        update_row(
                            "ta_scorecarditems", f"@{{{existing}}}", {"ta_rating": rating_value, "ta_evidenceheard": evidence_value}
                        ),
                    )
                ],
                [
                    (
                        "Create_item",
                        create_row(
                            "ta_scorecarditems",
                            {
                                "ta_name": "@{" + F.truncate(f"{each}?['ta_name']", 400) + "}",
                                "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
                                "ta_scorecard@odata.bind": f"/ta_scorecards(@{{{card_id}}})",
                                "ta_criterion@odata.bind": f"/ta_criterions(@{{{each}?['ta_criterionid']}})",
                                "ta_rating": rating_value,
                                "ta_evidenceheard": evidence_value,
                            },
                        ),
                    )
                ],
            ),
        ),
    ]
    not_saved = {**values, "problems": "''"}
    submit = [
        ("List_items", list_rows("ta_scorecarditems", f"_ta_scorecard_value eq @{{{card_id}}} and statecode eq 0")),
        ("For_each_rated", F.foreach("@outputs('List_criteria')?['body/value']", write_items)),
        (
            "Update_scorecard",
            update_row(
                "ta_scorecards",
                f"@{{{card_id}}}",
                {
                    "ta_overallnotes": f"@{{coalesce({CLICK}?['overallNotes'], '')}}",
                    "ta_scorecardstatus": "Submitted",
                    "ta_submittedat": "@{utcNow()}",
                },
            ),
        ),
        (
            "Log_submitted",
            log_row(req_id, "Decision", "'SubmitScorecard'", "Scorecard", card_id, kit_version, "'Submitted on the Teams card'", app_id),
        ),
    ]
    refuse_problems = [
        ("Compose_problems", compose(card("scorecard-not-saved", {**not_saved, "problems": f"join(body('Filter_problems'), {NL})"}))),
        ("Post_problems", post_notice(f"{interviewer}?['domainname']", "Compose_problems")),
    ]
    refuse_stale = [
        (
            "Compose_stale",
            compose(
                card(
                    "scorecard-not-saved",
                    {**not_saved, "problems": "'This scorecard was already submitted, or given to another interviewer, in GTAOS.'"},
                )
            ),
        ),
        ("Post_stale", post_notice(f"{interviewer}?['domainname']", "Compose_stale")),
    ]
    try_actions = [
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_kit", list_rows("ta_interviewkits", f"ta_interviewkitid eq @{{{T('_ta_interviewkit_value')}}}", None, 1)),
        ("Get_interviewer", list_rows("systemusers", f"systemuserid eq @{{{T('_ta_interviewer_value')}}}", None, 1)),
        (
            "List_criteria",
            list_rows(
                "ta_criterions",
                f"_ta_criteriaversion_value eq @{{{kit}?['_ta_criteriaversion_value']}} and statecode eq 0 and ta_includedinlock ne false",
                "ta_criteriontype asc,ta_ordinal asc",
            ),
        ),
        (
            "List_questions",
            list_rows(
                "ta_kitquestions", f"_ta_interviewkit_value eq @{{{T('_ta_interviewkit_value')}}} and statecode eq 0", "ta_ordinal asc"
            ),
        ),
        ("For_each_criterion", F.foreach("@outputs('List_criteria')?['body/value']", build_blocks)),
        *application_candidate_steps(app_id),
        ("Compose_card", compose(card("scorecard", values, raw=frozenset({"criteriaBlocks"})))),
        (
            "Post_card",
            post_card(
                f"{interviewer}?['domainname']", "Received. GTAOS is saving your scorecard; if anything is missing, you will get a message."
            ),
        ),
        ("Check_click", check_click()),
        ("Get_actor", list_rows("systemusers", "azureactivedirectoryobjectid eq @{body('Post_card')?['responder']?['objectId']}", None, 1)),
        ("Get_scorecard_now", list_rows("ta_scorecards", f"ta_scorecardid eq @{{{card_id}}}", None, 1)),
        ("Select_problems", select("@outputs('List_criteria')?['body/value']", problem)),
        ("Filter_problems", filter_array("@body('Select_problems')", "@not(empty(item()))")),
        (
            "If_still_pending",
            condition(
                {
                    "and": [
                        {"equals": [f"@{now}?['ta_scorecardstatus']", "Pending"]},
                        {"equals": [f"@{now}?['_ta_interviewer_value']", f"@{T('_ta_interviewer_value')}"]},
                    ]
                },
                [("If_rules_hold", condition({"and": [{"equals": ["@length(body('Filter_problems'))", 0]}]}, submit, refuse_problems))],
                refuse_stale,
            ),
        ),
    ]
    when = f"@and(equals({T('ta_scorecardstatus')}, 'Pending'), not(empty({T('_ta_interviewer_value')})))"
    # Added or modified, like every other row trigger here: "added" alone with a column filter did not fire on TA-Dev; this does.
    # The filter keeps saves of ratings and notes from firing it; a scorecard set back to Pending would post a new card.
    trigger = row_trigger("ta_scorecard", "ta_scorecardstatus", when, message=4)
    actions = {
        "Init_blocks": {"type": "InitializeVariable", "inputs": {"variables": [{"name": "Blocks", "type": "array", "value": []}]}},
        **with_catch(try_actions, "Scorecard", req_id),
    }
    actions["Try"]["runAfter"] = {"Init_blocks": ["Succeeded"]}
    return definition(trigger, actions)


RECOMMENDATIONS = ["Move ahead", "Hold", "Reject"]
NO_KIT = "00000000-0000-0000-0000-000000000000"  # an interview with no kit (ADR 0015) looks up a row that does not exist


def flow_interview_feedback(app_url: str, code_app: str | None = None) -> dict:
    """A scheduled interview (ADR 0011, 0015): the feedback card to its interviewer, with a recommendation (Move ahead,
    Hold, Reject) and the feedback; no interview kit. On submit it writes nothing unless the interview is still
    Scheduled with the same interviewer; then the recommendation and feedback, and ta_Transition SubmitFeedback, which
    checks both and logs it. A changed date or interviewer posts no new card."""
    req_id, iv_id, app_id = T("_ta_requisition_value"), T("ta_interviewid"), T("_ta_application_value")
    level = "first(outputs('Get_level')?['body/value'])"
    interviewer = "first(outputs('Get_interviewer')?['body/value'])"
    now = "first(outputs('Get_interview_now')?['body/value'])"
    url = (
        f"concat('{code_app}?page=queues&reqId=', {req_id}, '&applicationId=', {app_id})"
        if code_app
        else record_url(app_url, "ta_interview", iv_id)
    )
    values = {
        **common(req_id, f"string(coalesce({T('versionnumber')}, ''))", iv_id),
        "applicationId": app_id,
        "candidateCode": CANDIDATE_CODE,
        "levelName": f"coalesce({level}?['ta_name'], 'Interview')",
        "whenText": f"if(empty({T('ta_scheduledat')}), 'No date', formatDateTime({T('ta_scheduledat')}, 'd MMM yyyy, HH:mm'))",
        "recommendationChoices": "json('"
        + json.dumps([{"title": r, "value": str(v("Recommendation", r))} for r in RECOMMENDATIONS])
        + "')",
        "interviewUrl": url,
    }
    submit = [
        (
            "Write_feedback",
            update_row(
                "ta_interviews",
                f"@{{{iv_id}}}",
                {"ta_recommendation": f"@int({CLICK}?['recommendation'])", "ta_feedback": f"@{{trim(coalesce({CLICK}?['feedback'], ''))}}"},
            ),
        ),
        ("Submit_feedback", transition("Interview", iv_id, "SubmitFeedback", None, "'Submitted on the Teams card'")),
    ]
    try_actions = [
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_level", list_rows("ta_interviewlevels", f"ta_interviewlevelid eq @{{{T('_ta_interviewlevel_value')}}}", None, 1)),
        ("Get_interviewer", list_rows("systemusers", f"systemuserid eq @{{{T('_ta_interviewer_value')}}}", None, 1)),
        *application_candidate_steps(app_id),
        ("Compose_card", compose(card("interview-feedback", values, raw=frozenset({"recommendationChoices"})))),
        (
            "Post_card",
            post_card(
                f"{interviewer}?['domainname']", "Received. GTAOS is saving your feedback; if it cannot, you will get a message saying why."
            ),
        ),
        ("Check_click", check_click()),
        ("Get_actor", list_rows("systemusers", "azureactivedirectoryobjectid eq @{body('Post_card')?['responder']?['objectId']}", None, 1)),
        ("Get_interview_now", list_rows("ta_interviews", f"ta_interviewid eq @{{{iv_id}}}", None, 1)),
        (
            "If_still_scheduled",
            condition(
                {
                    "and": [
                        {"equals": [f"@{now}?['ta_interviewstatus']", v("Interview status", "Scheduled")]},
                        {"equals": [f"@{now}?['_ta_interviewer_value']", f"@{T('_ta_interviewer_value')}"]},
                    ]
                },
                submit,
                not_recorded(
                    "stale",
                    "Your feedback was not recorded",
                    "'This interview was cancelled, already has feedback, or was given to another interviewer in GTAOS.'",
                ),
            ),
        ),
    ]
    when = f"@and(equals({T('ta_interviewstatus')}, {v('Interview status', 'Scheduled')}), not(empty({T('_ta_interviewer_value')})))"
    trigger = row_trigger("ta_interview", "ta_interviewstatus", when, message=4)
    return definition(trigger, with_catch(try_actions, "Interview feedback", req_id))


def kit_decision_steps(
    req_id: str, kit_id: str, version: str, comment: str, source: str
) -> tuple[list[tuple[str, dict]], list[tuple[str, dict]]]:
    """Publish an interview kit, or send it back to Draft: shared by the Teams kit card and the code app. Publishing
    does not move the requisition status."""
    publish = [
        (
            "Publish_kit",
            update_row(
                "ta_interviewkits",
                f"@{{{kit_id}}}",
                {
                    "ta_versionstatus": v("Version status", "Published"),
                    "ta_publishedby@odata.bind": bind_or_null("systemusers", ACTOR),
                    "ta_publishedat": "@{utcNow()}",
                },
            ),
        ),
        ("Log_publish", log_row(req_id, "Decision", "'Publish'", "Interview kit", kit_id, version, comment, source=source)),
    ]
    changes = [
        ("Back_to_draft", update_row("ta_interviewkits", f"@{{{kit_id}}}", {"ta_versionstatus": v("Version status", "Draft")})),
        ("Log_changes", log_row(req_id, "Decision", "'RequestChanges'", "Interview kit", kit_id, version, comment, source=source)),
    ]
    return publish, changes


def flow_kit_ready(app_url: str, code_app: str | None = None) -> dict:
    req_id, kit_id, version = T("_ta_requisition_value"), T("ta_interviewkitid"), T("ta_version")
    is_question = f"equals(item()?['ta_kind'], {v('Question kind', 'Question')})"
    values = {
        **common(req_id, version, kit_id),
        "criteriaVersion": "string(coalesce(first(outputs('Get_criteria_version')?['body/value'])?['ta_version'], '?'))",
        "questionCount": "length(body('Filter_questions'))",
        "criterionCount": "length(union(body('Select_question_criteria'), body('Select_question_criteria')))",
        "probeCount": "length(body('Filter_probes'))",
        "candidateCount": "length(union(body('Select_probe_applications'), body('Select_probe_applications')))",
        "questionsText": f"join(body('Select_questions'), {NL})",
        "kitUrl": f"concat('{code_app}?page=kit&reqId=', {req_id})" if code_app else record_url(app_url, "ta_interviewkit", kit_id),
    }
    publish, changes = kit_decision_steps(req_id, kit_id, version, comment_of(), "Card")
    try_actions = [
        # The recruiter fills in and publishes the kit (ADR 0011).
        *people_steps(req_id, "recruiter"),
        ("List_questions", list_rows("ta_kitquestions", f"_ta_interviewkit_value eq @{{{kit_id}}}", "ta_ordinal asc")),
        ("Filter_questions", filter_array("@outputs('List_questions')?['body/value']", f"@{is_question}")),
        ("Filter_probes", filter_array("@outputs('List_questions')?['body/value']", f"@not({is_question})")),
        ("Select_questions", select("@body('Filter_questions')", "@concat(string(item()?['ta_ordinal']), '. ', item()?['ta_name'])")),
        ("Select_question_criteria", select("@body('Filter_questions')", "@coalesce(item()?['_ta_criterion_value'], '')")),
        ("Select_probe_applications", select("@body('Filter_probes')", "@coalesce(item()?['_ta_application_value'], '')")),
        (
            "Get_criteria_version",
            list_rows("ta_criteriaversions", f"ta_criteriaversionid eq @{{{T('_ta_criteriaversion_value')}}}", None, 1),
        ),
        ("Compose_card", compose(card("kit-ready", values))),
        *after_click(),
        ("Get_kit_now", list_rows("ta_interviewkits", f"ta_interviewkitid eq @{{{kit_id}}}", None, 1)),
        (
            "If_still_proposed",
            condition(
                {"and": [{"equals": [f"@{first('Get_kit_now', 'ta_versionstatus')}", v("Version status", "Proposed")]}]},
                [("If_publish", condition(is_action("Publish"), publish, changes))],
                not_recorded("stale", "Your decision was not recorded", STALE),
            ),
        ),
    ]
    trigger = row_trigger("ta_interviewkit", "ta_versionstatus", proposed(T("ta_versionstatus")))
    return definition(trigger, with_catch(try_actions, "Kit ready", req_id))


OUTCOMES = ["Proceed", "Hold", "Close"]


def outcome_steps(
    req_id: str, app_id: str, kit_id: str, kit_version: str, decision: str, reason: str, source: str
) -> list[tuple[str, dict]]:
    """Record an application's outcome for a kit: shared by the Teams outcome card and the code app.

    Writes one Activity log row of kind Outcome (Proceed, Hold or Close) unless one already exists for the application
    and kit, and refuses an empty decision; each refusal is an Error row. Ends with If_recorded, whose actions ran only
    when the outcome was written."""
    existing = f"_ta_application_value eq @{{{app_id}}} and ta_artifactid eq '@{{{kit_id}}}' and ta_kind eq {v('Log kind', 'Outcome')}"
    valid = {"or": [{"equals": [f"@{decision}", o]} for o in OUTCOMES]}
    return [
        ("List_outcomes", list_rows("ta_activitylogs", existing, None, 1)),
        (
            "If_recorded",
            condition(
                {"and": [valid, {"equals": ["@length(outputs('List_outcomes')?['body/value'])", 0]}]},
                [("Log_outcome", log_row(req_id, "Outcome", decision, "Outcome", kit_id, kit_version, reason, app_id, source=source))],
                [
                    (
                        "Log_not_recorded",
                        error_row(
                            req_id,
                            f"Record outcome {source.lower()}",
                            f"if(greater(length(outputs('List_outcomes')?['body/value']), 0), "
                            f"'An outcome was already recorded for this application and kit; nothing changed', "
                            f"concat('Not a decision: \"', {decision}, '\"; nothing recorded'))",
                        ),
                    ),
                    # The app shows its own message; a card's clicker is told here.
                    *(
                        not_recorded(
                            "outcome",
                            "Your outcome was not recorded",
                            "'An outcome was already recorded for this candidate and interview kit.'",
                        )
                        if source == "Card"
                        else []
                    ),
                ],
            ),
        ),
    ]


def flow_record_outcome(app_url: str) -> dict:
    req_id, app_id, kit_id = T("_ta_requisition_value"), T("_ta_application_value"), T("_ta_interviewkit_value")
    kit = "first(outputs('Get_kit')?['body/value'])"
    kit_version = f"{kit}?['ta_version']"
    values = {
        **common(req_id, kit_version, kit_id),
        "applicationId": app_id,
        "candidateCode": CANDIDATE_CODE,
        "applicationUrl": code_app_url(F.APP_IN_STRING, req_id, app_id),
    }
    decision = f"trim(coalesce({CLICK}?['decision'], ''))"
    marker = "OutcomeCardPosted"
    markers = f"_ta_application_value eq @{{{app_id}}} and ta_artifactid eq '@{{{kit_id}}}' and ta_action eq '{marker}'"
    post = [
        *application_candidate_steps(app_id),
        ("Compose_card", compose(card("record-outcome", values))),
        *after_click(),
        (
            "If_no_reason",
            condition(
                {"and": [{"equals": [f"@empty(trim(coalesce({CLICK}?['reason'], '')))", True]}]},
                not_recorded("reason", "Your outcome was not recorded", NO_REASON),
                outcome_steps(req_id, app_id, kit_id, kit_version, decision, comment_of("reason"), "Card"),
            ),
        ),
    ]
    # One outcome card per application and kit, without queueing runs (each waits for days on its card): a run writes a
    # marker row, then posts only if its marker is the earliest. Two scorecards submitted together, or a re-submitted
    # one, never post a second card.
    complete = [
        *people_steps(req_id, "manager"),
        ("Get_kit", list_rows("ta_interviewkits", f"ta_interviewkitid eq @{{{kit_id}}}", None, 1)),
        (
            "Log_posted",
            log_row(req_id, "Reminder", f"'{marker}'", "Outcome", kit_id, kit_version, "'Outcome card sent'", app_id, with_actor=False),
        ),
        ("List_markers", list_rows("ta_activitylogs", markers, "createdon asc,ta_activitylogid asc")),
        (
            "If_first_marker",
            condition(
                {
                    "and": [
                        {"equals": [f"@{first('List_markers', 'ta_activitylogid')}", "@outputs('Log_posted')?['body/ta_activitylogid']"]}
                    ]
                },
                post,
            ),
        ),
    ]
    try_actions = [
        (
            "List_submitted",
            list_rows(
                "ta_scorecards",
                f"_ta_application_value eq @{{{app_id}}} and _ta_interviewkit_value eq @{{{kit_id}}} and ta_scorecardstatus eq 'Submitted'",
            ),
        ),
        ("List_posted", list_rows("ta_activitylogs", markers)),
        (
            "If_panel_complete",
            condition(
                {
                    "and": [
                        {"greaterOrEquals": ["@length(outputs('List_submitted')?['body/value'])", OUTCOME_AFTER]},
                        {"equals": ["@length(outputs('List_posted')?['body/value'])", 0]},
                    ]
                },
                complete,
            ),
        ),
    ]
    when = f"@and(equals({T('ta_scorecardstatus')}, 'Submitted'), not(empty({app_id})), not(empty({kit_id})))"
    trigger = row_trigger("ta_scorecard", "ta_scorecardstatus", when, message=4)
    return definition(trigger, with_catch(try_actions, "Record outcome", req_id))


# ---------------------------------------------------------------------------------------------------------------------
# Environment


def teams_reference() -> dict:
    return {
        TEAMS_CONN: {
            "runtimeSource": "embedded",
            "connection": {"connectionReferenceLogicalName": TEAMS_REFERENCE},
            "api": {"name": TEAMS_CONN},
        }
    }


def ensure_teams_reference(dv: Dataverse) -> str | None:
    """Create the Teams connection reference and give it a connection (see ensure_connection_reference in step 7)."""
    if not dv.first(f"connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq '{TEAMS_REFERENCE}'"):
        dv.create(
            "connectionreferences",
            {
                "connectionreferencelogicalname": TEAMS_REFERENCE,
                "connectionreferencedisplayname": "TA OS Teams",
                "connectorid": TEAMS_API,
                "description": "Teams connection the decision cards are posted with (Flow bot)",
            },
            in_solution=True,
        )
        print(f"connection ref  {TEAMS_REFERENCE} created")
    connection_id = dv.assign_connection(TEAMS_REFERENCE, TEAMS_CONN)
    if connection_id:
        print(f"connection ref  {TEAMS_REFERENCE} has a connection")
    else:
        print(
            f"connection ref  {TEAMS_REFERENCE} has no connection: create one (Power Automate > Connections > New connection > "
            "Microsoft Teams), then rerun; the card flows stay off until then"
        )
    return connection_id


CODE_APP_VARIABLE = "ta_CodeAppUrl"


def code_app_setting(dv: Dataverse, new_url: str | None) -> str | None:
    """The code app's play URL from the ta_CodeAppUrl environment variable, created in the solution on first use."""
    definition = dv.first(
        f"environmentvariabledefinitions?$select=environmentvariabledefinitionid,defaultvalue&$filter=schemaname eq '{CODE_APP_VARIABLE}'"
    )
    if not definition:
        def_id = dv.create(
            "environmentvariabledefinitions",
            {
                "schemaname": CODE_APP_VARIABLE,
                "displayname": "TA OS code app URL",
                "description": "Play URL of the TA OS code app; Teams cards open its screens when set (ADR 0004)",
                "type": 100000000,
            },
            in_solution=True,
        )
        definition = {"environmentvariabledefinitionid": def_id, "defaultvalue": None}
        print(f"env variable    {CODE_APP_VARIABLE} created")
    def_id = definition["environmentvariabledefinitionid"]
    value = dv.first(
        f"environmentvariablevalues?$select=environmentvariablevalueid,value&$filter=_environmentvariabledefinitionid_value eq {def_id}"
    )
    if new_url:
        url = new_url.split("?", 1)[0]
        if value:
            dv.update("environmentvariablevalues", value["environmentvariablevalueid"], {"value": url})
        else:
            dv.create(
                "environmentvariablevalues",
                {"value": url, "EnvironmentVariableDefinitionId@odata.bind": f"/environmentvariabledefinitions({def_id})"},
                in_solution=True,
            )
        print(f"env variable    {CODE_APP_VARIABLE} = {url}")
        return url
    url = (value or {}).get("value") or definition.get("defaultvalue")
    if not url:
        print(f"env variable    {CODE_APP_VARIABLE} is empty: the candidate card opens the model-driven application form")
    return url or None


# What the daily reminder looks for: (key, table, filter, who, what). who is "manager", "recruiter" or "interviewer".
PROPOSED = f"ta_versionstatus eq {v('Version status', 'Proposed')}"
PENDING = [
    ("criteria", "ta_criteriaversions", PROPOSED, "manager", "criteria v{n} to lock or send back"),
    ("jd", "ta_jdversions", PROPOSED, "manager", "optimized JD v{n} to approve"),
    ("brief", "ta_marketbriefs", PROPOSED, "recruiter", "market brief v{n} to acknowledge"),
    ("kit", "ta_interviewkits", PROPOSED, "manager", "interview kit v{n} to publish"),
    ("scorecard", "ta_scorecards", "ta_scorecardstatus eq 'Pending'", "interviewer", "your scorecard to submit"),
]
REMINDER_HOUR = 8
REMINDER_ZONE = "Eastern Standard Time"


def flow_daily_reminders(app_url: str, code_app: str | None = None) -> dict:
    """Once a day, one Teams notice per pending decision to the person it waits on (CLAUDE.md, Supervisor; ADR 0006:
    the primary hiring manager or recruiter, or the scorecard's interviewer), and a Reminder row in the Activity log.
    Requisitions that are Closed are skipped. Outcomes are not chased: the outcome card stays in the chat."""
    branches = []
    for key, table, filter_, who, what in PENDING:
        each = f"items('For_each_{key}')"
        req = f"first(outputs('Get_requisition_{key}')?['body/value'])"
        manager = f"coalesce({req}?['_ta_hiringmanager_value'], {req}?['_ownerid_value'])"
        person = {
            "manager": manager,
            "recruiter": f"coalesce({req}?['_ta_recruiter_value'], {manager})",
            "interviewer": f"{each}?['_ta_interviewer_value']",
        }[who]
        req_id = f"{each}?['_ta_requisition_value']"
        url = f"concat('{code_app}?reqId=', {req_id})" if code_app else record_url(app_url, "ta_requisition", req_id)
        text = what.replace("{n}", "', string(" + each + "?['ta_version']), '")
        values = {
            "reqCode": f"{req}?['ta_requisitioncode']",
            "roleTitle": f"{req}?['ta_name']",
            "what": f"concat('{text}')",
            "since": f"formatDateTime({each}?['modifiedon'], 'd MMM')",
            "url": url,
        }
        recipient = f"first(outputs('Get_recipient_{key}')?['body/value'])?['domainname']"
        remind = [
            ("Get_recipient_" + key, list_rows("systemusers", f"systemuserid eq @{{{person}}}", None, 1)),
            ("Compose_" + key, compose(card("reminder", values))),
            ("Post_" + key, post_notice(recipient, "Compose_" + key)),
            (
                "Log_" + key,
                create_row(
                    "ta_activitylogs",
                    {
                        "ta_name": f"@{{concat('Reminder: ', {values['what']})}}",
                        "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
                        "ta_kind": v("Log kind", "Reminder"),
                        "ta_action": "Reminder",
                        "ta_comment": f"@{{concat('Sent to ', {recipient})}}",
                        "ta_source": v("Action source", "Flow"),
                        "ta_occurredat": "@{utcNow()}",
                        "ta_correlationid": f"@{{coalesce({req}?['ta_correlationid'], workflow()?['run']?['name'])}}",
                    },
                ),
            ),
        ]
        open_req = {
            "and": [
                {"not": {"equals": [f"@{req}?['ta_status']", v("Requisition status", "Closed")]}},
                {"not": {"equals": [f"@empty({person})", True]}},
            ]
        }
        branches += [
            ("List_" + key, list_rows(table, filter_)),
            (
                "For_each_" + key,
                F.foreach(
                    f"@outputs('List_{key}')?['body/value']",
                    [
                        ("Get_requisition_" + key, list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
                        ("If_open_" + key, condition(open_req, remind)),
                    ],
                ),
            ),
        ]
    trigger = {
        "type": "Recurrence",
        "recurrence": {"frequency": "Day", "interval": 1, "schedule": {"hours": [str(REMINDER_HOUR)]}, "timeZone": REMINDER_ZONE},
    }
    actions = F.seq(branches)
    # One person's failed notice does not stop the reminders of the other kinds.
    for key, *_ in PENDING[1:]:
        prev = next(iter(actions["List_" + key]["runAfter"]))
        actions["List_" + key]["runAfter"] = {prev: ["Succeeded", "Failed"]}
    defn = definition(trigger, actions)
    defn["triggers"] = {"Every_morning": defn["triggers"].pop("When_a_row_is_changed")}
    return defn


def build_all(app_url: str, code_app: str | None = None) -> list[tuple[str, str, dict]]:
    return [
        (
            "TA - Card criteria review",
            "Criteria version Proposed -> card to the hiring manager: lock or request changes",
            flow_criteria_review(app_url, code_app),
        ),
        ("TA - Card market brief", "Market brief Proposed -> card to the recruiter: acknowledge", flow_market_brief(app_url, code_app)),
        (
            "TA - Card candidate evidence",
            "Application triaged by ta_Screen -> card to the recruiter: move to interview or hold",
            flow_candidate_evidence(app_url, code_app),
        ),
        (
            "TA - Card kit ready",
            "Interview kit Proposed -> card to the recruiter: publish or request changes (ADR 0011)",
            flow_kit_ready(app_url, code_app),
        ),
        (
            "TA - Card scorecard",
            "New pending scorecard -> scorecard card to its interviewer: rate each criterion with the evidence heard, submit (ADR 0009)",
            flow_scorecard_card(app_url, code_app),
        ),
        (
            "TA - Card interview feedback",
            "Interview scheduled -> feedback card to its interviewer: one overall rating and the feedback, submit (ADR 0011)",
            flow_interview_feedback(app_url, code_app),
        ),
        (
            "TA - Card record outcome",
            f"{OUTCOME_AFTER} scorecards submitted -> card to the hiring manager: record the outcome",
            flow_record_outcome(app_url),
        ),
        (
            "TA - Daily reminders",
            f"Every day at {REMINDER_HOUR}:00 ({REMINDER_ZONE}) -> a reminder to each person a decision waits on",
            flow_daily_reminders(app_url, code_app),
        ),
    ]


REOPEN_INPUTS = {
    "criteriaVersionId": "The locked criteria version the screen showed",
    "actorId": "System user id of the person who reopened it",
    "rowVersion": "The version's row version when the screen read it; empty skips the check",
}


def flow_app_reopen_criteria() -> dict:
    """The code app's Reopen criteria (ADR 0020): a locked version is never edited, so the person gets an editable
    copy as the next version, Proposed, to change and lock themselves. Refuses unless the version is Locked, is the
    newest one, and is unchanged since the screen read it. The requisition goes back to Criteria review where the
    kernel allows it (ReopenCriteria); the locked version stays as it is, for what was screened against it."""
    cv_row = "first(outputs('Get_version')?['body/value'])"
    req_id, cv_id, version = f"{cv_row}?['_ta_requisition_value']", f"{cv_row}?['ta_criteriaversionid']", f"{cv_row}?['ta_version']"
    new_id = "outputs('Create_copy')?['body/ta_criteriaversionid']"
    new_version = f"add({version}, 1)"
    item = "items('For_each_criterion')"
    reopen = [
        ("List_criteria", list_rows("ta_criterions", f"_ta_criteriaversion_value eq @{{{cv_id}}}", "ta_ordinal asc")),
        (
            "Create_copy",
            create_row(
                "ta_criteriaversions",
                {
                    "ta_name": f"@{{{REQ_ROW}?['ta_requisitioncode']}} criteria v@{{{new_version}}}",
                    "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
                    "ta_jdversion@odata.bind": F.bind_or_null("ta_jdversions", f"{cv_row}?['_ta_jdversion_value']"),
                    "ta_version": f"@{new_version}",
                    "ta_versionstatus": v("Version status", "Draft"),
                    "ta_promptversion": f"@{{{cv_row}?['ta_promptversion']}}",
                    "ta_model": f"@{{{cv_row}?['ta_model']}}",
                    "ta_correlationid": f"@{{{REQ_ROW}?['ta_correlationid']}}",
                },
            ),
        ),
        (
            "For_each_criterion",
            F.foreach(
                "@outputs('List_criteria')?['body/value']",
                [
                    (
                        "Copy_criterion",
                        create_row(
                            "ta_criterions",
                            {
                                "ta_name": f"@{{{item}?['ta_name']}}",
                                "ta_requisition@odata.bind": f"/ta_requisitions(@{{{req_id}}})",
                                "ta_criteriaversion@odata.bind": f"/ta_criteriaversions(@{{{new_id}}})",
                                "ta_ordinal": f"@{item}?['ta_ordinal']",
                                "ta_criteriontype": f"@{item}?['ta_criteriontype']",
                                "ta_definition": f"@{{{item}?['ta_definition']}}",
                                "ta_evidencerule": f"@{{{item}?['ta_evidencerule']}}",
                                "ta_sourcequote": f"@{{{item}?['ta_sourcequote']}}",
                                "ta_flag": f"@{item}?['ta_flag']",
                                "ta_flagreason": f"@{{{item}?['ta_flagreason']}}",
                                "ta_includedinlock": f"@{item}?['ta_includedinlock']",
                            },
                        ),
                    )
                ],
            ),
        ),
        ("Mark_proposed", update_row("ta_criteriaversions", f"@{{{new_id}}}", {"ta_versionstatus": v("Version status", "Proposed")})),
        (
            "Reopen_status",
            transition("Requisition", req_id, "Advance", "Criteria review", "'Criteria reopened to edit, from the GTAOS app'", "App"),
        ),
        (
            "Log_reopen",
            log_row(
                req_id,
                "Decision",
                "'ReopenCriteria'",
                "Criteria version",
                new_id,
                new_version,
                f"concat('Criteria v', string({version}), ' reopened as v', string({new_version}), ' to edit and lock')",
                source="App",
            ),
        ),
        ("Set_reopened", set_var("result", "ok")),
        ("Set_reopened_message", set_var("message", f"@{{concat('Criteria v', string({new_version}), ' is ready to edit and lock.')}}")),
    ]
    current = {
        "and": [
            {"equals": [f"@{cv_row}?['ta_versionstatus']", v("Version status", "Locked")]},
            {"equals": ["@first(outputs('Get_newest')?['body/value'])?['ta_criteriaversionid']", f"@{cv_id}"]},
            {
                "or": [
                    {"equals": [f"@empty(coalesce({TB('rowVersion')}, ''))", True]},
                    {"equals": [f"@string({cv_row}?['versionnumber'])", f"@{TB('rowVersion')}"]},
                ]
            },
        ]
    }
    stale = [
        (
            "Set_stale",
            set_var(
                "message",
                "@{concat('Criteria v', string(" + version + "), ' is not the newest locked version any more. Refresh and try again.')}",
            ),
        )
    ]
    try_actions = [
        ("Get_version", list_rows("ta_criteriaversions", f"ta_criteriaversionid eq @{{{TB('criteriaVersionId')}}}", None, 1)),
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{req_id}}}", None, 1)),
        ("Get_actor", list_rows("systemusers", f"systemuserid eq @{{{TB('actorId')}}}", None, 1)),
        ("Get_newest", list_rows("ta_criteriaversions", f"_ta_requisition_value eq @{{{req_id}}}", "ta_version desc", 1)),
        ("If_current", condition(current, reopen, stale)),
    ]
    return app_flow(try_actions, req_id, "App reopen criteria", REOPEN_INPUTS, ["criteriaVersionId", "actorId"])


ASSISTANT_PROMPT = "TA Assistant answer v4"
ASSISTANT_INPUTS = {
    "question": "The person's question, as typed",
    "historyJson": "The last turns of the conversation, a JSON array; [] when there are none",
    "factsJson": "The case file facts the app built: open requisitions, people as tokens, candidates as codes",
}


def flow_app_assistant_answer(prompts: dict[str, str]) -> dict:
    """The code app's in-app assistant (ADR 0018): one question in, one answer out. Runs the prompt on the facts the app
    sent, checks the answer against schemas/assistant-answer.v4.json and hands it back. It reads and writes no table:
    the app built the facts from what the person can already see, with people as tokens. When the prompt or the check
    fails it answers result "failed", and the app falls back to its fixed rules; there is no requisition to put an
    Error row on, so the failure is in the flow run history only."""
    try_actions = [
        (
            "Run_prompt",
            F.run_prompt(
                prompts[ASSISTANT_PROMPT],
                {
                    "question": f"@{{{TB('question')}}}",
                    "history_json": f"@{{{TB('historyJson')}}}",
                    "facts_json": f"@{{{TB('factsJson')}}}",
                },
            ),
        ),
        ("Parse_answer", F.parse_json("Run_prompt", "assistant-answer.v4.json")),
        ("Set_answer", set_var("answer", "@{string(body('Parse_answer'))}")),
        ("Set_ok", set_var("result", "ok")),
    ]
    text = {"x-ms-dynamically-added": True, "type": "string"}
    actions = {
        "Init_result": {"type": "InitializeVariable", "inputs": {"variables": [{"name": "result", "type": "string", "value": "failed"}]}},
        "Init_answer": {
            "type": "InitializeVariable",
            "inputs": {"variables": [{"name": "answer", "type": "string", "value": ""}]},
            "runAfter": {"Init_result": ["Succeeded"]},
        },
        "Try": {**scope(try_actions), "runAfter": {"Init_answer": ["Succeeded"]}},
        "Respond": {
            "type": "Response",
            "kind": "PowerApp",
            "inputs": {
                "statusCode": 200,
                "body": {
                    "result": "@{variables('result')}",
                    "answer": "@{variables('answer')}",
                    "promptversion": ASSISTANT_PROMPT,
                    "model": F.MODEL_LABEL,
                    "message": "@{if(equals(variables('result'), 'ok'), '', 'The prompt did not return a usable answer; the flow run says why.')}",
                },
                "schema": {
                    "type": "object",
                    "properties": {key: {"title": key, **text} for key in ["result", "answer", "promptversion", "model", "message"]},
                },
            },
            "runAfter": {"Try": ["Succeeded", "Failed", "TimedOut", "Skipped"]},
        },
    }
    return {
        "$schema": "https://schema.management.azure.com/providers/Microsoft.Logic/schemas/2016-06-01/workflowdefinition.json#",
        "contentVersion": "1.0.0.0",
        "parameters": {
            "$connections": {"defaultValue": {}, "type": "Object"},
            "$authentication": {"defaultValue": {}, "type": "SecureObject"},
        },
        "triggers": {"manual": app_trigger(ASSISTANT_INPUTS, ["question", "historyJson", "factsJson"])},
        "actions": actions,
    }


ASSISTANT_FLOW = (
    "TA - App assistant answer",
    "Called by the TA OS code app: the in-app assistant's answer to one question, written by a prompt from the facts the app sends (ADR 0018)",
)

APP_FLOWS = [
    (
        "TA - App criteria decision",
        "Called by the TA OS code app: lock criteria or request changes (the same steps as the criteria card)",
        flow_app_criteria_decision,
    ),
    (
        "TA - App record outcome",
        "Called by the TA OS code app: record Proceed, Hold or Close for an application (the same steps as the outcome card)",
        flow_app_record_outcome,
    ),
    (
        "TA - App kit decision",
        "Called by the TA OS code app: publish an interview kit or request changes (the same steps as the kit card)",
        flow_app_kit_decision,
    ),
    (
        "TA - App brief acknowledge",
        "Called by the TA OS code app: acknowledge a market brief (the same steps as the brief card)",
        flow_app_brief_acknowledge,
    ),
    (
        "TA - App JD decision",
        "Called by the TA OS code app: approve an optimized JD or request changes",
        flow_app_jd_decision,
    ),
    (
        "TA - App reopen criteria",
        "Called by the TA OS code app: an editable copy of locked criteria as the next version, for a person to change and lock (ADR 0020)",
        flow_app_reopen_criteria,
    ),
]


def assistant_flow(dv: Dataverse, dataverse: str | None) -> None:
    """The one app flow that runs a prompt, so it needs the prompt's id (step 6 creates it)."""
    prompts = F.prompt_ids(dv)
    if ASSISTANT_PROMPT not in prompts:
        raise RuntimeError(f"prompt missing: {ASSISTANT_PROMPT}. Run 06_prompts.py first.")
    F.upsert_flow(dv, *ASSISTANT_FLOW, flow_app_assistant_answer(prompts), bool(dataverse))


def run(dv: Dataverse, new_code_app_url: str | None = None, only_assistant: bool = False) -> None:
    dataverse = F.ensure_connection_reference(dv)
    if only_assistant:
        assistant_flow(dv, dataverse)
        return
    teams = ensure_teams_reference(dv)
    code_app_setting(dv, new_code_app_url)  # stores a new link if one is given; the flows read it when they run
    failed = []
    for name, description, build in APP_FLOWS:
        try:
            F.upsert_flow(dv, name, description, build(), bool(dataverse))
        except RuntimeError as exc:
            print(f"flow FAILED     {name}: {str(exc)[:1500]}")
            failed.append(name)
    try:
        assistant_flow(dv, dataverse)
    except RuntimeError as exc:
        print(f"flow FAILED     {ASSISTANT_FLOW[0]}: {str(exc)[:1500]}")
        failed.append(ASSISTANT_FLOW[0])
    for name, description, defn in build_all(A.app_url(dv), F.APP_IN_STRING):
        try:
            F.upsert_flow(dv, name, description, defn, bool(dataverse and teams), teams_reference())
        except RuntimeError as exc:
            print(f"flow FAILED     {name}: {str(exc)[:1500]}")
            failed.append(name)
    retire_flow(dv, RETIRED_FLOW)
    if failed:
        raise RuntimeError("flows refused: " + ", ".join(failed))


RETIRED_FLOW = "TA - Notify scorecard assigned"  # replaced by TA - Card scorecard (ADR 0009)


def retire_flow(dv: Dataverse, name: str) -> None:
    """Turn off a flow this step no longer builds, so an older environment does not post two cards. Not deleted."""
    old = dv.first(f"workflows?$select=workflowid,statecode&$filter=name eq '{name}' and category eq 5")
    if old and old["statecode"] == 1:
        dv.update("workflows", old["workflowid"], {"statecode": 0})
        print(f"flow turned off {name} (replaced)")


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--write-only", action="store_true", help="Generate the JSON into provision/generated/ without signing in")
    p.add_argument("--only-assistant", action="store_true", help="Create or update only TA - App assistant answer (ADR 0018)")
    p.add_argument("--code-app-url", help="Store the TA OS code app play URL in ta_CodeAppUrl (what `pa app push` prints)")
    args = p.parse_args()
    print(
        "6 card flows: criteria review, market brief, candidate evidence, kit ready, scorecard, record outcome; the daily reminders; 7 app flows: criteria decision, record outcome, kit decision, brief acknowledge, JD decision, reopen criteria, assistant answer"
    )
    if args.write_only:
        for name, description, build in APP_FLOWS:
            F.upsert_flow(None, name, description, build(), False)
        F.upsert_flow(None, *ASSISTANT_FLOW, flow_app_assistant_answer({ASSISTANT_PROMPT: F.PLACEHOLDER}), False)
        for name, description, defn in build_all(A.app_url(None), F.APP_IN_STRING):
            F.upsert_flow(None, name, description, defn, False, teams_reference())
        return
    if args.dry_run:
        return
    try:
        run(connect(args), args.code_app_url, args.only_assistant)
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
