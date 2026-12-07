"""Step 12: Inbox intake (ADR 0007). Three flows bring applications in from Outlook folders the recruiters choose.

  Flow                   Starts                                   Does
  TA - Inbox intake      every 5 minutes                          reads each active Inbox source's folder for mail
                                                                  received since Checked up to; one Inbox message
                                                                  the source's rules decide (a requisition, the one
                                                                  whose posting title is in the subject, Needs you, or
                                                                  ignore); one Inbox message per new email kept, with
                                                                  its first readable attachment, then Matched,
                                                                  Unmatched or No resume
  TA - App check inbox   Refresh on the app's Inbox page          the same check as TA - Inbox intake, now; answers
                                                                  the app with how many new emails it kept
  TA - Inbox import      an Inbox message becomes Matched         finds the returning candidate by Applicant key or
                         (by intake, or Assign in the app)        adds one, adds the application and the resume, whose
                                                                  upload starts TA - Auto parse resume; Imported,
                                                                  Already applied or Failed

The sources are rows, so recruiters add, pause and remove folders in the code app without touching a flow: own
mailbox or shared, any number of folders. Mail is read with the Office 365 Outlook connector's "Send an HTTP request"
(Microsoft Graph /users/<mailbox>/mailFolders/<id>/messages), so the read is exact to the second and the folder is
data, not design-time. The flow reads only mailboxes its connection's account can open: its own, shared mailboxes it
has Full Access to, and folders other people have shared with it.

Connections: ta_dataverse from step 7 and ta_outlook, created here. A person gives ta_outlook a connection once per
environment (Power Automate > Connections > New connection > Office 365 Outlook), signed in as the intake account.

Phase 1 reads synthetic mail only (rule 1): point sources at demo mailboxes that receive synthetic applications.

Usage: python provision/12_inbox.py --env-url https://<org>.crm.dynamics.com [--write-only]
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

from dv import Dataverse, StepSkipped, connect, parser


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


F = _load("flows07", "07_flows.py")
v, list_rows, create_row, update_row, dv_action = F.v, F.list_rows, F.create_row, F.update_row, F.dv_action
compose, filter_array, select, condition, scope, seq, first, bind, bind_or_null = (
    F.compose,
    F.filter_array,
    F.select,
    F.condition,
    F.scope,
    F.seq,
    F.first,
    F.bind,
    F.bind_or_null,
)
truncate, odata_text = F.truncate, F.odata_text

OUTLOOK_API = "/providers/Microsoft.PowerApps/apis/shared_office365"
OUTLOOK_CONN = "shared_office365"
OUTLOOK_REFERENCE = "ta_outlook"
GRAPH = "https://graph.microsoft.com/v1.0"
# What AI Builder text recognition reads (TA - Parse resume): PDF and images. Word files arrive as No resume.
READABLE = [".pdf", ".png", ".jpg", ".jpeg", ".bmp"]
PAGE = 50  # emails per source per run; a fuller folder carries on from the last one read in the next run
NOW = "@{utcNow()}"
# A failed step as "<step>: <error>", for Last run and Detail (the same as finish() in step 7).
FAILED_MESSAGE = (
    "@concat(item()?['name'], ': ', coalesce(item()?['error']?['message'], ''), ' ', string(coalesce("
    "item()?['outputs']?['body']?['error']?['message'], '')))"
)
FAILURES = "join(body('Failed_messages'), ' | ')"


def status(item: str) -> int:
    return v("Inbox status", item)


def graph_get(uri_expr: str) -> dict:
    """Office 365 Outlook "Send an HTTP request": a Microsoft Graph GET as the connection's account."""
    return {
        "type": "OpenApiConnection",
        "inputs": {
            "host": {"apiId": OUTLOOK_API, "connectionName": OUTLOOK_CONN, "operationId": "HttpRequest"},
            "parameters": {"Uri": uri_expr, "Method": "GET", "ContentType": "application/json"},
            "authentication": "@parameters('$authentication')",
        },
    }


def upload_file(entity_set: str, record_id: str, column: str, content: str, file_name: str) -> dict:
    return dv_action(
        "UpdateEntityFileImageFieldContent",
        {"entityName": entity_set, "recordId": record_id, "fileImageFieldName": column, "item": content, "x-ms-file-name": file_name},
    )


def recurrence_definition(actions: dict) -> dict:
    defn = F.definition({}, actions)
    defn["triggers"] = {"Every_5_minutes": {"type": "Recurrence", "recurrence": {"frequency": "Minute", "interval": 5}}}
    return defn


# ---------------------------------------------------------------------------------------------------------------------
# TA - Inbox intake

SRC = "items('For_each_source')"
MSG = "items('For_each_message')"
SUBJECT = f"{MSG}?['subject']"
SENDER = f"{MSG}?['from']?['emailAddress']?['address']"
BODY = f"{MSG}?['body']?['content']"
KEY_OUT = "outputs('Applicant_key')"
# A source without rules: every email by the job title in its subject (DEFAULT_RULES in the code app).
DEFAULT_RULES = '{"version":1,"rules":[],"otherwise":{"then":"title"}}'
RULES = "outputs('Source_rules')"
THEN = "outputs('Decision')?['then']"
RULE_REQ = "toLower(coalesce(outputs('Decision')?['requisitionId'], ''))"
# Senders that are never the applicant: job-board and notification addresses.
NO_REPLY = ["noreply", "no-reply", "donotreply", "do-not-reply", "notifications", "mailer-daemon", "@linkedin.com"]


def lower(expr: str) -> str:
    return f"toLower(coalesce({expr}, ''))"


def applicant_key() -> str:
    """The profile slug of the first linkedin.com/in/ link in the body (a /comm/ tracking link counts too), else the
    sender's address unless it is a no-reply or job-board address. Empty when neither: the applicant is then new."""
    body = f"replace(coalesce({MSG}?['body']?['content'], ''), 'linkedin.com/comm/in/', 'linkedin.com/in/')"
    slug = f"split({body}, 'linkedin.com/in/')[1]"
    for stop in ["/", '"', "?", "<", " ", "''"]:
        slug = f"first(split({slug}, '{stop}'))"
    sender = lower(SENDER)
    no_reply = ", ".join(f"contains({sender}, '{n}')" for n in NO_REPLY)
    return (
        f"@if(contains({body}, 'linkedin.com/in/'), concat('linkedin:', toLower({slug})), "
        f"if(or(empty({sender}), {no_reply}), '', concat('email:', {sender})))"
    )


def rule_matches() -> str:
    """Filter over the source's rules: the rule's field (subject, sender or body) contains its text, in any case."""
    field = (
        f"if(equals(item()?['field'], 'sender'), {lower(SENDER)}, if(equals(item()?['field'], 'body'), {lower(BODY)}, {lower(SUBJECT)}))"
    )
    text = "toLower(trim(coalesce(item()?['contains'], '')))"
    return f"@and(not(empty({text})), contains({field}, {text}))"


def matched_requisition() -> str:
    """requisition: the rule's, while it is open. title: the one open requisition whose posting title (or name) is in
    the subject. Otherwise, or two titles or none: unmatched, for a person to assign."""
    by_title = "if(equals(length(body('Requisitions_in_subject')), 1), first(body('Requisitions_in_subject'))?['id'], '')"
    return (
        f"@if(equals({THEN}, 'requisition'), if(contains(body('Open_requisition_ids'), {RULE_REQ}), {RULE_REQ}, ''), "
        f"if(equals({THEN}, 'title'), {by_title}, ''))"
    )


def unmatched_reason() -> str:
    return (
        f"if(equals({THEN}, 'person'), 'A folder rule leaves this email for you: assign it', "
        f"if(equals({THEN}, 'requisition'), 'The requisition in the folder rule is closed: assign one', "
        "'No single open requisition matches the subject: assign one'))"
    )


def message_steps() -> list[tuple[str, dict]]:
    """One email: the first rule it matches (or otherwise) decides. Ignored: counted, never recorded. Else skipped when
    an Inbox message already has its Internet message id, or recorded and matched."""
    msg_id = f"coalesce({MSG}?['internetMessageId'], {MSG}?['id'])"
    readable = ", ".join(f"endsWith(toLower(coalesce(item()?['name'], '')), '{ext}')" for ext in READABLE)
    record = [
        (
            "Get_attachments",
            graph_get(
                f"{GRAPH}/users/@{{encodeUriComponent({SRC}?['ta_mailbox'])}}/messages/@{{encodeUriComponent({MSG}?['id'])}}/attachments"
            ),
        ),
        (
            "Readable_attachments",
            filter_array(
                "@coalesce(body('Get_attachments')?['value'], json('[]'))",
                f"@and(equals(item()?['@odata.type'], '#microsoft.graph.fileAttachment'), not(equals(item()?['isInline'], true)), or({readable}))",
            ),
        ),
        ("Applicant_key", compose(applicant_key())),
        (
            "Requisitions_in_subject",
            filter_array(
                "@body('Requisition_titles')",
                f"@and(not(empty(item()?['title'])), contains(toLower(coalesce({SUBJECT}, '')), item()?['title']))",
            ),
        ),
        ("Matched_requisition", compose(matched_requisition())),
        (
            "Create_message",
            create_row(
                "ta_inboxmessages",
                {
                    "ta_name": f"@{{{truncate(SUBJECT, 400)}}}",
                    "ta_inboxsource@odata.bind": bind("ta_inboxsources", f"{SRC}?['ta_inboxsourceid']"),
                    "ta_requisition@odata.bind": bind_or_null("ta_requisitions", "outputs('Matched_requisition')"),
                    "ta_messageid": f"@{{{truncate(msg_id, 400)}}}",
                    "ta_receivedat": f"@{{{MSG}?['receivedDateTime']}}",
                    "ta_sender": f"@{{{truncate(SENDER, 320)}}}",
                    "ta_applicantkey": f"@{{{truncate(KEY_OUT, 200)}}}",
                    "ta_inboxstatus": status("Received"),
                    "ta_correlationid": "@{guid()}",
                },
            ),
        ),
        (
            "If_resume_attached",
            condition(
                {"and": [{"greater": ["@length(body('Readable_attachments'))", 0]}]},
                [
                    (
                        "Save_attachment",
                        upload_file(
                            "ta_inboxmessages",
                            "@{outputs('Create_message')?['body/ta_inboxmessageid']}",
                            "ta_attachment",
                            "@base64ToBinary(first(body('Readable_attachments'))?['contentBytes'])",
                            "@{first(body('Readable_attachments'))?['name']}",
                        ),
                    )
                ],
            ),
        ),
        # The status is the last write: Matched starts TA - Inbox import, after the attachment is in place.
        (
            "Set_status",
            update_row(
                "ta_inboxmessages",
                "@{outputs('Create_message')?['body/ta_inboxmessageid']}",
                {
                    "ta_inboxstatus": f"@if(equals(length(body('Readable_attachments')), 0), {status('No resume')}, "
                    f"if(empty(outputs('Matched_requisition')), {status('Unmatched')}, {status('Matched')}))",
                    "ta_detail": "@{if(equals(length(body('Readable_attachments')), 0), "
                    "'No PDF or image attached: add the resume to the candidate by hand, or dismiss', "
                    f"if(empty(outputs('Matched_requisition')), {unmatched_reason()}, "
                    "'Matched; adding the candidate'))}",
                },
            ),
        ),
        ("Count_added", {"type": "IncrementVariable", "inputs": {"name": "Added", "value": 1}}),
    ]
    kept = [
        (
            "Already_read",
            list_rows("ta_inboxmessages", f"ta_messageid eq '@{{{odata_text(truncate(msg_id, 400))}}}'", None, 1),
        ),
        ("If_new", condition({"and": [{"equals": ["@empty(outputs('Already_read')?['body/value'])", True]}]}, record)),
    ]
    return [
        ("Matching_rules", filter_array(f"@coalesce({RULES}?['rules'], json('[]'))", rule_matches())),
        ("Decision", compose(f"@if(empty(body('Matching_rules')), {RULES}?['otherwise'], first(body('Matching_rules')))")),
        (
            "If_kept",
            condition(
                {"and": [{"not": {"equals": [f"@{THEN}", "ignore"]}}]},
                kept,
                [("Count_ignored", {"type": "IncrementVariable", "inputs": {"name": "Ignored", "value": 1}})],
            ),
        ),
    ]


def intake_actions() -> dict:
    """What one check of the watched folders does; TA - Inbox intake runs it every 5 minutes and TA - App check inbox when
    a person presses Refresh in the app's Inbox."""
    since = f"addMinutes(coalesce({SRC}?['ta_checkedupto'], addDays(utcNow(), -7)), -10)"  # overlap; the id check skips repeats
    messages_uri = (
        f"{GRAPH}/users/@{{encodeUriComponent({SRC}?['ta_mailbox'])}}/mailFolders/@{{encodeUriComponent({SRC}?['ta_folderid'])}}/messages"
        f"?$top={PAGE}&$orderby=receivedDateTime&$select=id,internetMessageId,subject,from,receivedDateTime,hasAttachments,body"
        f"&$filter=receivedDateTime%20ge%20@{{formatDateTime({since}, 'yyyy-MM-ddTHH:mm:ssZ')}}"
    )
    emails = "coalesce(body('Get_emails')?['value'], json('[]'))"
    # A full page means more mail is waiting: carry on next run from the last one read, not from now.
    checked = f"@{{if(equals(length({emails}), {PAGE}), last({emails})?['receivedDateTime'], variables('RunStarted'))}}"
    read_source = [
        (
            "Source_rules",
            compose(f"@if(empty({SRC}?['ta_rules']), json('{DEFAULT_RULES}'), json({SRC}?['ta_rules']))"),
        ),
        ("Get_emails", graph_get(messages_uri)),
        ("For_each_message", F.foreach(f"@{emails}", message_steps())),
    ]
    source_actions = {
        "Reset_ignored": {"type": "SetVariable", "inputs": {"name": "Ignored", "value": 0}, "runAfter": {}},
        "Read_source": {**scope(read_source), "runAfter": {"Reset_ignored": ["Succeeded"]}},
        "Record_success": {
            **update_row(
                "ta_inboxsources",
                f"@{{{SRC}?['ta_inboxsourceid']}}",
                {
                    "ta_checkedupto": checked,
                    "ta_lastrun": f"Read @{{length({emails})}} emails, @{{variables('Ignored')}} ignored by the folder rules, at {NOW}",
                },
            ),
            "runAfter": {"Read_source": ["Succeeded"]},
        },
        "Failed_steps": {
            **filter_array("@result('Read_source')", "@equals(item()?['status'], 'Failed')"),
            "runAfter": {"Read_source": ["Failed", "TimedOut"]},
        },
        "Failed_messages": {**select("@body('Failed_steps')", FAILED_MESSAGE), "runAfter": {"Failed_steps": ["Succeeded"]}},
        "Record_failure": {
            **update_row(
                "ta_inboxsources",
                f"@{{{SRC}?['ta_inboxsourceid']}}",
                {"ta_lastrun": f"FAILED at {NOW}: @{{{truncate(FAILURES, 3500)}}}"},
            ),
            "runAfter": {"Failed_messages": ["Succeeded"]},
        },
    }
    titles = (
        "@if(empty(item()?['ta_postingtitle']), toLower(trim(coalesce(item()?['ta_name'], ''))), toLower(trim(item()?['ta_postingtitle'])))"
    )
    actions = seq(
        [
            (
                "Init_run_started",
                {"type": "InitializeVariable", "inputs": {"variables": [{"name": "RunStarted", "type": "string", "value": NOW}]}},
            ),
            ("Init_ignored", {"type": "InitializeVariable", "inputs": {"variables": [{"name": "Ignored", "type": "integer", "value": 0}]}}),
            ("Init_added", {"type": "InitializeVariable", "inputs": {"variables": [{"name": "Added", "type": "integer", "value": 0}]}}),
            ("List_sources", list_rows("ta_inboxsources", "statecode eq 0 and ta_active eq true")),
            (
                "List_open_requisitions",
                list_rows("ta_requisitions", f"statecode eq 0 and ta_status ne {v('Requisition status', 'Closed')}"),
            ),
            (
                "Requisition_titles",
                select("@outputs('List_open_requisitions')?['body/value']", {"id": "@item()?['ta_requisitionid']", "title": titles}),
            ),
            ("Open_requisition_ids", select("@outputs('List_open_requisitions')?['body/value']", "@toLower(item()?['ta_requisitionid'])")),
            (
                "For_each_source",
                {
                    "type": "Foreach",
                    "foreach": "@outputs('List_sources')?['body/value']",
                    "actions": source_actions,
                    "runtimeConfiguration": {"concurrency": {"repetitions": 1}},
                },
            ),
        ]
    )
    return actions


def flow_inbox_intake() -> dict:
    return recurrence_definition(intake_actions())


def flow_app_check_inbox() -> dict:
    """The Inbox page's Refresh (ADR 0007): the same check as TA - Inbox intake, now, with the count of new emails handed
    back to the app. The 5-minute flow stays as the background path; an email both of them see is kept once, by its
    message id. No inputs: it reads every active source, as the schedule does."""
    text = {"x-ms-dynamically-added": True, "type": "string"}

    def respond(result: str, message: str, run_after: dict) -> dict:
        return {
            "type": "Response",
            "kind": "PowerApp",
            "inputs": {
                "statusCode": 200,
                "body": {"result": result, "added": "@{variables('Added')}", "message": message},
                "schema": {"type": "object", "properties": {key: {"title": key, **text} for key in ["result", "added", "message"]}},
            },
            "runAfter": run_after,
        }

    actions = intake_actions()
    actions["Respond"] = respond("ok", "", {"For_each_source": ["Succeeded"]})
    actions["Respond_failed"] = respond(
        "failed", "The check did not finish; the flow run says why.", {"For_each_source": ["Failed", "TimedOut", "Skipped"]}
    )
    defn = F.definition({}, actions)
    defn["triggers"] = {
        "manual": {"type": "Request", "kind": "PowerAppV2", "inputs": {"schema": {"type": "object", "properties": {}, "required": []}}}
    }
    return defn


# ---------------------------------------------------------------------------------------------------------------------
# TA - Inbox import

MID = "triggerOutputs()?['body/ta_inboxmessageid']"
MREQ = "triggerOutputs()?['body/_ta_requisition_value']"
KEY = "triggerOutputs()?['body/ta_applicantkey']"


def flow_inbox_import() -> dict:
    trigger = {
        "type": "OpenApiConnectionWebhook",
        "inputs": {
            "host": {"apiId": F.DV_API, "connectionName": F.DV_CONN, "operationId": "SubscribeWebhookTrigger"},
            "parameters": {
                "subscriptionRequest/message": 4,  # added or modified (message 1 with a column filter never fires)
                "subscriptionRequest/entityname": "ta_inboxmessage",
                "subscriptionRequest/scope": 4,
                "subscriptionRequest/filteringattributes": "ta_inboxstatus",
            },
            "authentication": "@parameters('$authentication')",
        },
        "conditions": [{"expression": f"@and(equals(triggerOutputs()?['body/ta_inboxstatus'], {status('Matched')}), not(empty({MREQ})))"}],
    }
    candidate = "variables('CandidateId')"
    returning_filter = (
        f"@{{if(empty({KEY}), 'ta_inboxmessageid eq null', "
        f"concat('ta_applicantkey eq ', '''', {odata_text(KEY)}, ''' and _ta_candidate_value ne null and ta_inboxmessageid ne ', {MID}))}}"
    )
    code = first("Get_candidate", "ta_candidatecode")
    req_code = first("Get_requisition", "ta_requisitioncode")
    new_application = [
        (
            "Create_application",
            create_row(
                "ta_applications",
                {
                    "ta_name": f"@{{concat({code}, ' on ', {req_code})}}",
                    "ta_requisition@odata.bind": bind("ta_requisitions", MREQ),
                    "ta_candidate@odata.bind": bind("ta_candidates", candidate),
                    "ta_correlationid": "@{triggerOutputs()?['body/ta_correlationid']}",
                },
            ),
        ),
        (
            "Create_resume",
            create_row(
                "ta_resumes",
                {
                    "ta_name": f"@{{concat({code}, ' on ', {req_code}, ' resume')}}",
                    "ta_requisition@odata.bind": bind("ta_requisitions", MREQ),
                    "ta_application@odata.bind": bind("ta_applications", "outputs('Create_application')?['body/ta_applicationid']"),
                    "ta_correlationid": "@{triggerOutputs()?['body/ta_correlationid']}",
                },
            ),
        ),
        # The trigger carries no file name, so read it from the row.
        (
            "Get_attachment_name",
            F.dv_action(
                "ListRecords",
                {"entityName": "ta_inboxmessages", "$filter": f"ta_inboxmessageid eq @{{{MID}}}", "$select": "ta_attachment_name"},
            ),
        ),
        ("Download_attachment", F.download_file("ta_inboxmessages", f"@{{{MID}}}", "ta_attachment")),
        # The upload starts TA - Auto parse resume, which reads and redacts it.
        (
            "Upload_resume",
            upload_file(
                "ta_resumes",
                "@{outputs('Create_resume')?['body/ta_resumeid']}",
                "ta_originalfile",
                "@body('Download_attachment')",
                f"@{{coalesce({first('Get_attachment_name', 'ta_attachment_name')}, 'resume.pdf')}}",
            ),
        ),
        (
            "Mark_imported",
            update_row(
                "ta_inboxmessages",
                f"@{{{MID}}}",
                {
                    "ta_inboxstatus": status("Imported"),
                    "ta_candidate@odata.bind": bind("ta_candidates", candidate),
                    "ta_application@odata.bind": bind("ta_applications", "outputs('Create_application')?['body/ta_applicationid']"),
                    "ta_detail": f"Added @{{{code}}} to @{{{req_code}}}; the resume is being read at {NOW}",
                },
            ),
        ),
    ]
    already = [
        (
            "Mark_already_applied",
            update_row(
                "ta_inboxmessages",
                f"@{{{MID}}}",
                {
                    "ta_inboxstatus": status("Already applied"),
                    "ta_candidate@odata.bind": bind("ta_candidates", candidate),
                    "ta_application@odata.bind": bind("ta_applications", first("Existing_application", "ta_applicationid")),
                    "ta_detail": f"@{{{code}}} has already applied to @{{{req_code}}}: nothing added",
                },
            ),
        )
    ]
    steps = [
        ("Get_requisition", list_rows("ta_requisitions", f"ta_requisitionid eq @{{{MREQ}}}", None, 1)),
        ("Find_returning", list_rows("ta_inboxmessages", returning_filter, "createdon desc", 1)),
        (
            "If_returning",
            condition(
                {"and": [{"equals": ["@empty(outputs('Find_returning')?['body/value'])", False]}]},
                [
                    (
                        "Use_returning",
                        {
                            "type": "SetVariable",
                            "inputs": {"name": "CandidateId", "value": f"@{{{first('Find_returning', '_ta_candidate_value')}}}"},
                        },
                    )
                ],
                [
                    (
                        "Create_candidate",
                        create_row(
                            "ta_candidates",
                            {"ta_name": "New candidate", "ta_correlationid": "@{triggerOutputs()?['body/ta_correlationid']}"},
                        ),
                    ),
                    (
                        "Name_candidate",
                        update_row(
                            "ta_candidates",
                            "@{outputs('Create_candidate')?['body/ta_candidateid']}",
                            {"ta_name": "@{outputs('Create_candidate')?['body/ta_candidatecode']}"},
                        ),
                    ),
                    (
                        "Use_new",
                        {
                            "type": "SetVariable",
                            "inputs": {"name": "CandidateId", "value": "@{outputs('Create_candidate')?['body/ta_candidateid']}"},
                        },
                    ),
                ],
            ),
        ),
        ("Get_candidate", list_rows("ta_candidates", f"ta_candidateid eq @{{{candidate}}}", None, 1)),
        (
            "Existing_application",
            list_rows(
                "ta_applications",
                f"_ta_requisition_value eq @{{{MREQ}}} and _ta_candidate_value eq @{{{candidate}}} and statecode eq 0",
                None,
                1,
            ),
        ),
        (
            "If_already_applied",
            condition({"and": [{"equals": ["@empty(outputs('Existing_application')?['body/value'])", False]}]}, already, new_application),
        ),
    ]
    actions = {
        "Init_candidate": {
            "type": "InitializeVariable",
            "inputs": {"variables": [{"name": "CandidateId", "type": "string", "value": ""}]},
            "runAfter": {},
        },
        "Try": {**scope(steps), "runAfter": {"Init_candidate": ["Succeeded"]}},
        "Failed_steps": {
            **filter_array("@result('Try')", "@equals(item()?['status'], 'Failed')"),
            "runAfter": {"Try": ["Failed", "TimedOut"]},
        },
        "Failed_messages": {**select("@body('Failed_steps')", FAILED_MESSAGE), "runAfter": {"Failed_steps": ["Succeeded"]}},
        "Catch": {
            **update_row(
                "ta_inboxmessages",
                f"@{{{MID}}}",
                {"ta_inboxstatus": status("Failed"), "ta_detail": f"FAILED at {NOW}: @{{{truncate(FAILURES, 900)}}}"},
            ),
            "runAfter": {"Failed_messages": ["Succeeded"]},
        },
    }
    return F.definition(trigger, actions)


# ---------------------------------------------------------------------------------------------------------------------
# Environment


def outlook_reference() -> dict:
    return {
        OUTLOOK_CONN: {
            "runtimeSource": "embedded",
            "connection": {"connectionReferenceLogicalName": OUTLOOK_REFERENCE},
            "api": {"name": OUTLOOK_CONN},
        }
    }


def ensure_outlook_reference(dv: Dataverse) -> str | None:
    """Create the Outlook connection reference and give it a connection (see ensure_connection_reference in step 7)."""
    if not dv.first(f"connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq '{OUTLOOK_REFERENCE}'"):
        dv.create(
            "connectionreferences",
            {
                "connectionreferencelogicalname": OUTLOOK_REFERENCE,
                "connectionreferencedisplayname": "TA OS Outlook",
                "connectorid": OUTLOOK_API,
                "description": "Office 365 Outlook connection Inbox intake reads the watched folders with (the intake account)",
            },
            in_solution=True,
        )
        print(f"connection ref  {OUTLOOK_REFERENCE} created")
    connection_id = dv.assign_connection(OUTLOOK_REFERENCE, OUTLOOK_CONN)
    if connection_id:
        print(f"connection ref  {OUTLOOK_REFERENCE} has a connection")
    else:
        print(
            f"connection ref  {OUTLOOK_REFERENCE} has no connection: create one (Power Automate > Connections > New connection > "
            "Office 365 Outlook, signed in as the intake account), then rerun; TA - Inbox intake stays off until then"
        )
    return connection_id


def build_all() -> list[tuple[str, str, dict, bool]]:
    # (name, description, definition, needs Outlook)
    return [
        (
            "TA - Inbox intake",
            "Every 5 minutes: new mail in each active Inbox source -> Inbox message, matched to a requisition or left to assign",
            flow_inbox_intake(),
            True,
        ),
        (
            "TA - App check inbox",
            "Called by the TA OS code app: the Inbox page's Refresh reads the watched folders now, as TA - Inbox intake does every 5 minutes (ADR 0007)",
            flow_app_check_inbox(),
            True,
        ),
        (
            "TA - Inbox import",
            "Inbox message Matched -> candidate (returning or new), application and resume, which starts Auto parse resume",
            flow_inbox_import(),
            False,
        ),
    ]


def run(dv: Dataverse) -> None:
    dataverse = F.ensure_connection_reference(dv)
    outlook = ensure_outlook_reference(dv)
    failed = []
    for name, description, defn, needs_outlook in build_all():
        try:
            if needs_outlook:
                F.upsert_flow(dv, name, description, defn, bool(dataverse and outlook), outlook_reference())
            else:
                F.upsert_flow(dv, name, description, defn, bool(dataverse))
        except RuntimeError as exc:
            print(f"flow FAILED     {name}: {str(exc)[:1500]}")
            failed.append(name)
    if failed:
        raise RuntimeError("flows refused: " + ", ".join(failed))


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--write-only", action="store_true", help="Generate the JSON into provision/generated/ without signing in")
    args = p.parse_args()
    print("3 flows: Inbox intake (every 5 minutes), App check inbox (Refresh in the app), Inbox import (an Inbox message becomes Matched)")
    if args.write_only:
        for name, description, defn, needs_outlook in build_all():
            F.upsert_flow(None, name, description, defn, False, outlook_reference() if needs_outlook else None)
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
