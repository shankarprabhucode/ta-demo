"""Step 8: one demo requisition with its JD as version 1, and its synthetic candidates' applications with resumes.

Each synthetic resume is one candidate (the person, ADR 0005), found again by External ref `synthetic:<manifest code>`;
its code is Dataverse's own autonumber. The candidate applies to the requisition: one application, named
"<candidate code> on <requisition code>", holding the resume.

Source: evals/synthetic/output (manifest.json, jds/, resumes/). All synthetic. The resume PDF goes into Original file,
the text into Parsed text, and Redacted text is produced from the manifest's planted personal data (the kernel's
ta_Redact replaces this once the plugin is registered; Redaction version says which did it).
Demo scorecards (after Run matching and Build interview kit): two demo candidates are moved to the Interview queue,
with an Activity log decision by the recruiter account, and each gets a submitted scorecard from two interviewer
accounts on the newest kit. Every rating and note is synthetic, generated here from a fixed seed and the candidate's
evidence, and says so in Overall notes; in real use only interviewers enter ratings. Skipped until a kit exists.
With --demo-state (or TA_DEMO_STATE=1, which build_env.py --demo-state sets) the requisition is also brought to "ready to
present": it clicks the AI buttons (Extract criteria, Build market brief, Run matching, Build interview kit) and records
the human decisions in between as seeded demo decisions, each logged with "Demo data" in its comment: the criteria are
locked with the flagged ones left out, the brief is acknowledged, two candidates go to Interview, the kit is published,
and the scorecards are seeded. Without it, every decision stays a person's click.
Demo video interview (ADR 0003, with --demo-state or --video): the first application in the Interview queue gets one
video interview taken through ta_Transition to Submitted, with three answers. There are no recordings until the
interview site exists, and the proctoring events and flags are synthetic, written here to match each other (in real
use the kernel's Proctoring makes the flags). The candidate's link token is thrown away, so the link cannot be used.
Skipped when the requisition is not Interviewing, there is no published kit, or the application already has one.
Safe to rerun: the requisition is matched by name, candidates by External ref, applications by requisition and
candidate, scorecards by application, interviewer and kit;
each demo-state stage is skipped when it is already done.
Usage: python provision/08_demo_data.py --env-url https://<org>.crm.dynamics.com [--jd REQ-0001] [--demo-state] [--video]
       --video seeds only the demo video interview, on a requisition that already exists.
"""

from __future__ import annotations

import hashlib
import json
import os
import random
import secrets
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

from dv import REPO, Dataverse, StepSkipped, choice_value, connect, parser

OUTPUT = REPO / "evals/synthetic/output"
DEFAULT_JD = "REQ-0001"
DEMO_INTERVIEW = [
    "C-0001",
    "C-0003",
]  # manifest codes of the demo candidates moved to Interview, so the kit has probes and scorecards exist
DEMO_INTERVIEWERS = ["Panel 1", "HR Manager 1"]  # demo accounts; falls back to the signed-in user
DEMO_RECRUITER = "Recruiter 1"
DEMO_MANAGER = "HR Manager 1"  # locks criteria and publishes the kit in --demo-state; falls back to the signed-in user
DEMO_NOTE = "Demo data: synthetic scorecard seeded by provision/08_demo_data.py. Not a real interview."
RATINGS = ["1 Below bar", "2 Partly meets", "3 Meets", "4 Exceeds"]
# Ratings an interviewer might give for each evidence verdict; one is picked per candidate, criterion and interviewer.
LIKELY = {"Met": [3, 3, 4], "Partly met": [2, 3, 3], "Unclear": [1, 2, 2, 3]}
HEARD = {
    1: "Could not give an example of {c}. Answers stayed general when probed.",
    2: "Described some work on {c}, but the example was small or the candidate's own part was unclear.",
    3: "Gave a concrete example of {c} with their own decisions and the outcome.",
    4: "Gave two detailed examples of {c}, explained trade-offs, and what they would change next time.",
}


def manifest() -> dict:
    path = OUTPUT / "manifest.json"
    if not path.exists():
        raise StepSkipped(f"{path.relative_to(REPO)} missing: run `make synth` first")
    return json.loads(path.read_text())


def redact(text: str, pii: dict[str, str]) -> tuple[str, dict[str, str]]:
    """Replace every planted value (and each part of the name) with a placeholder. Deterministic, manifest-driven."""
    mapping: dict[str, str] = {}
    kinds = [("email", "EMAIL"), ("phone", "PHONE"), ("linkedin", "URL"), ("address", "ADDRESS"), ("name", "NAME")]
    for key, tag in kinds:
        value = pii.get(key)
        if not value:
            continue
        placeholder = f"[{tag}_1]"
        mapping[placeholder] = value
        text = text.replace(value, placeholder)
        if key == "name":
            for part in value.split():
                if len(part) >= 3:
                    text = text.replace(part, placeholder)
    return text, mapping


def ensure_requisition(dv: Dataverse, jd: dict) -> tuple[str, str]:
    row = dv.first(f"ta_requisitions?$select=ta_requisitionid,ta_requisitioncode&$filter=ta_name eq '{jd['title']}'")
    if row:
        print(f"requisition exists   {row['ta_requisitioncode']} {jd['title']}")
        return row["ta_requisitionid"], row["ta_requisitioncode"]
    req_id = dv.create(
        "ta_requisitions",
        {
            "ta_name": jd["title"],
            "ta_level": jd["level"],
            "ta_location": jd["location"],
            "ta_openedat": datetime.now(timezone.utc).isoformat(),
            "ta_correlationid": str(uuid.uuid4()),
        },
    )
    # Status comes only from the kernel (CLAUDE.md rule 10): Open sets Draft and logs it.
    dv.call("POST", "ta_Transition", {"Scope": "Requisition", "TargetId": req_id, "Action": "Open", "Source": "Flow"}, in_solution=False)
    code = dv.get(f"ta_requisitions({req_id})?$select=ta_requisitioncode")["ta_requisitioncode"]
    print(f"requisition created  {code} {jd['title']}")
    return req_id, code


def ensure_jd_version(dv: Dataverse, req_id: str, code: str, jd: dict) -> None:
    if dv.first(f"ta_jdversions?$select=ta_jdversionid&$filter=_ta_requisition_value eq {req_id} and ta_version eq 1"):
        print("jd version exists    v1")
        return
    path = REPO / jd["file"]
    jd_id = dv.create(
        "ta_jdversions",
        {
            "ta_name": f"{code} JD v1 original",
            "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
            "ta_version": 1,
            "ta_kind": "Original",
            "ta_versionstatus": choice_value("Version status", "Draft"),
            "ta_text": path.read_text(),
            "ta_correlationid": str(uuid.uuid4()),
        },
    )
    dv.upload_file("ta_jdversions", jd_id, "ta_sourcefile", path.name, path.read_bytes())
    dv.update("ta_requisitions", req_id, {"ta_currentjdversion@odata.bind": f"/ta_jdversions({jd_id})"})
    print("jd version created   v1 (text and source file)")


def external_ref(manifest_code: str) -> str:
    return f"synthetic:{manifest_code}"


def ensure_person(dv: Dataverse, manifest_code: str) -> tuple[str, str]:
    """The candidate for one synthetic resume: (id, candidate code). Its code is the autonumber, copied into Name."""
    ref = external_ref(manifest_code)
    row = dv.first(f"ta_candidates?$select=ta_candidateid,ta_candidatecode&$filter=ta_externalref eq '{ref}'")
    if row:
        return row["ta_candidateid"], row["ta_candidatecode"]
    cand_id = dv.create("ta_candidates", {"ta_name": ref, "ta_externalref": ref, "ta_correlationid": str(uuid.uuid4())})
    code = dv.get(f"ta_candidates({cand_id})?$select=ta_candidatecode")["ta_candidatecode"]
    dv.update("ta_candidates", cand_id, {"ta_name": code})
    return cand_id, code


def find_application(dv: Dataverse, req_id: str, manifest_code: str, columns: str = "ta_applicationid") -> dict | None:
    """A demo candidate's application on this requisition, by the candidate's manifest code."""
    person = dv.first(f"ta_candidates?$select=ta_candidateid&$filter=ta_externalref eq '{external_ref(manifest_code)}'")
    if not person:
        return None
    return dv.first(
        f"ta_applications?$select={columns}&$filter=_ta_requisition_value eq {req_id} and _ta_candidate_value eq {person['ta_candidateid']}"
    )


def ensure_application(dv: Dataverse, req_id: str, req_code: str, resume: dict) -> None:
    cand_id, code = ensure_person(dv, resume["candidate_code"])
    row = dv.first(
        f"ta_applications?$select=ta_applicationid&$filter=_ta_requisition_value eq {req_id} and _ta_candidate_value eq {cand_id}"
    )
    if row:
        app_id = row["ta_applicationid"]
    else:
        app_id = dv.create(
            "ta_applications",
            {
                "ta_name": f"{code} on {req_code}",
                "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
                "ta_candidate@odata.bind": f"/ta_candidates({cand_id})",
                "ta_correlationid": str(uuid.uuid4()),
            },
        )
    if dv.first(f"ta_resumes?$select=ta_resumeid&$filter=_ta_application_value eq {app_id}"):
        print(f"application exists   {code} on {req_code}")
        return
    text_path = REPO / resume["text_file"]
    pdf_path = REPO / resume["pdf_file"]
    parsed = text_path.read_text()
    redacted, mapping = redact(parsed, resume["planted_pii"])
    resume_id = dv.create(
        "ta_resumes",
        {
            "ta_name": f"{code} resume",
            "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
            "ta_application@odata.bind": f"/ta_applications({app_id})",
            "ta_parsedtext": parsed,
            "ta_redactedtext": redacted,
            "ta_redactionmap": json.dumps(mapping),
            "ta_parsestatus": choice_value("Parse status", "Parsed"),
            "ta_redactionversion": "seed-manifest",
            "ta_correlationid": str(uuid.uuid4()),
        },
    )
    if pdf_path.exists():
        dv.upload_file("ta_resumes", resume_id, "ta_originalfile", pdf_path.name, pdf_path.read_bytes())
    profile = ", ".join(f"{k}={v}" for k, v in resume["designed_profile"].items())
    print(f"application created  {code} on {req_code} ({len(mapping)} placeholders; designed: {profile})")


def user_ids(dv: Dataverse, names: list[str]) -> list[tuple[str, str]]:
    rows = dv.get_all("systemusers?$select=systemuserid,fullname&$filter=isdisabled eq false and applicationid eq null")
    by_name = {r.get("fullname"): r["systemuserid"] for r in rows}
    found = [(n, by_name[n]) for n in names if n in by_name]
    return found or [("you", dv.whoami())]


def ensure_interview_queue(dv: Dataverse, req_id: str) -> None:
    """Move the demo candidates to Interview through ta_Transition, as the recruiter (a seeded stand-in for the click).
    Only screened candidates can move; before Run matching they are Unscreened and are left alone."""
    interview = choice_value("Queue", "Interview")
    unscreened = choice_value("Queue", "Unscreened")
    actor = user_ids(dv, [DEMO_RECRUITER])[0][1]
    for code in DEMO_INTERVIEW:
        app = find_application(dv, req_id, code, "ta_applicationid,ta_queue")
        if not app or app.get("ta_queue") == interview:
            continue
        if app.get("ta_queue") in (None, unscreened):
            print(f"queue                {code} is Unscreened: click Run matching, then rerun step 8")
            continue
        _, out = dv.call(
            "POST",
            "ta_Transition",
            {
                "Scope": "Application",
                "TargetId": app["ta_applicationid"],
                "Action": "MoveToInterview",
                "ActorId": actor,
                "Source": "App",
                "Comment": "Demo data: synthetic decision seeded by provision/08_demo_data.py.",
                "CorrelationId": str(uuid.uuid4()),
            },
            in_solution=False,
        )
        print(f"queue                {code} {out['From']} -> {out['To']} (ta_Transition, actor {DEMO_RECRUITER})")


def ensure_scorecards(dv: Dataverse, req_id: str) -> None:
    kit = dv.first(
        f"ta_interviewkits?$select=ta_interviewkitid,ta_name,_ta_criteriaversion_value&$filter=_ta_requisition_value eq {req_id}"
        "&$orderby=ta_version desc&$top=1"
    )
    if not kit:
        print("scorecards           skipped: no interview kit yet (Run matching, Build interview kit, then rerun step 8)")
        return
    criteria = dv.get_all(
        f"ta_criterions?$select=ta_criterionid,ta_name&$filter=_ta_criteriaversion_value eq {kit['_ta_criteriaversion_value']}"
        " and ta_includedinlock eq true&$orderby=ta_ordinal asc"
    )
    verdict_label = {choice_value("Verdict", v): v for v in LIKELY}
    interviewers = user_ids(dv, DEMO_INTERVIEWERS)
    for code in DEMO_INTERVIEW:
        app = find_application(dv, req_id, code, "ta_applicationid,ta_name,_ta_currentevidenceversion_value")
        if not app:
            continue
        verdicts: dict[str, str] = {}
        if app.get("_ta_currentevidenceversion_value"):
            for item in dv.get_all(
                f"ta_evidenceitems?$select=_ta_criterion_value,ta_verdict&$filter=_ta_evidenceversion_value eq {app['_ta_currentevidenceversion_value']}"
            ):
                verdicts[item["_ta_criterion_value"]] = verdict_label.get(item.get("ta_verdict"), "Unclear")
        for name, user_id in interviewers:
            if dv.first(
                f"ta_scorecards?$select=ta_scorecardid&$filter=_ta_application_value eq {app['ta_applicationid']}"
                f" and _ta_interviewer_value eq {user_id} and _ta_interviewkit_value eq {kit['ta_interviewkitid']}"
            ):
                print(f"scorecard exists     {code} by {name}")
                continue
            now = datetime.now(timezone.utc).isoformat()
            card_id = dv.create(
                "ta_scorecards",
                {
                    "ta_name": f"{app['ta_name']} by {name}",
                    "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
                    "ta_application@odata.bind": f"/ta_applications({app['ta_applicationid']})",
                    "ta_interviewkit@odata.bind": f"/ta_interviewkits({kit['ta_interviewkitid']})",
                    "ta_interviewer@odata.bind": f"/systemusers({user_id})",
                    "ta_scorecardstatus": "Submitted",
                    "ta_dueat": now,
                    "ta_submittedat": now,
                    "ta_overallnotes": DEMO_NOTE,
                    "ta_correlationid": str(uuid.uuid4()),
                },
            )
            for crit in criteria:
                rng = random.Random(f"{code}|{crit['ta_name']}|{name}")
                rating = rng.choice(LIKELY[verdicts.get(crit["ta_criterionid"], "Unclear")])
                short = crit["ta_name"].rstrip(".")
                short = short[0].lower() + short[1:] if short else short
                dv.create(
                    "ta_scorecarditems",
                    {
                        "ta_name": crit["ta_name"][:100],
                        "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
                        "ta_scorecard@odata.bind": f"/ta_scorecards({card_id})",
                        "ta_criterion@odata.bind": f"/ta_criterions({crit['ta_criterionid']})",
                        "ta_rating": choice_value("Rating", RATINGS[rating - 1]),
                        "ta_evidenceheard": HEARD[rating].format(c=short),
                    },
                )
            print(f"scorecard created    {code} by {name} on {kit['ta_name']} ({len(criteria)} ratings)")


DEMO_DECISION = "Demo data: seeded decision by provision/08_demo_data.py --demo-state. Not a real review."
STATUS = {
    choice_value("Version status", s): s for s in ["Draft", "Proposed", "Locked", "Published", "Approved", "Acknowledged", "Superseded"]
}


def click(dv: Dataverse, req_id: str, action: str, minutes: int = 20) -> str:
    """Pick an AI button on the requisition and wait for its flow to clear it; returns Last run, raises on FAILED."""
    before = (dv.get(f"ta_requisitions({req_id})?$select=ta_lastrun") or {}).get("ta_lastrun")
    dv.update("ta_requisitions", req_id, {"ta_requestedaction": choice_value("Requested action", action)})
    print(f"demo state           {action}: running", flush=True)
    for _ in range(minutes * 6):
        time.sleep(10)
        row = dv.get(f"ta_requisitions({req_id})?$select=ta_requestedaction,ta_lastrun") or {}
        if row.get("ta_requestedaction") is None and row.get("ta_lastrun") != before:
            last = row.get("ta_lastrun") or ""
            if "FAILED" in last:
                raise RuntimeError(f"{action} failed: {last[:600]}")
            print(f"demo state           {last[:160]}")
            return last
    raise RuntimeError(f"{action} did not finish in {minutes} minutes; check that the flows are on (steps 7 and 11)")


def latest(dv: Dataverse, entity_set: str, req_id: str, columns: str) -> dict | None:
    return dv.first(f"{entity_set}?$select={columns}&$filter=_ta_requisition_value eq {req_id}&$orderby=ta_version desc&$top=1")


def demo_decision(dv: Dataverse, req_id: str, action: str, artifact: str, artifact_id: str, version: int, actor: str) -> None:
    dv.create(
        "ta_activitylogs",
        {
            "ta_name": f"{action} (demo data)",
            "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
            "ta_kind": choice_value("Log kind", "Decision"),
            "ta_action": action,
            "ta_artifact": artifact,
            "ta_artifactid": artifact_id,
            "ta_artifactversion": version,
            "ta_actor@odata.bind": f"/systemusers({actor})",
            "ta_comment": DEMO_DECISION,
            "ta_source": choice_value("Action source", "App"),
            "ta_occurredat": datetime.now(timezone.utc).isoformat(),
            "ta_correlationid": str(uuid.uuid4()),
        },
    )


def ensure_demo_state(dv: Dataverse, req_id: str) -> None:
    """Bring the requisition to 'ready to present' (see the module docstring); each stage is skipped if already done."""
    manager = user_ids(dv, [DEMO_MANAGER])[0][1]
    recruiter = user_ids(dv, [DEMO_RECRUITER])[0][1]
    cv = latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus")
    # Saving JD v1 starts Extract criteria by itself (TA - Auto extract criteria): wait for it before clicking again.
    for attempt in range(18):
        if cv is not None and STATUS.get(cv["ta_versionstatus"]) in ("Proposed", "Locked"):
            break
        pending = (dv.get(f"ta_requisitions({req_id})?$select=ta_requestedaction") or {}).get("ta_requestedaction")
        if cv is None and pending is None and attempt > 2:
            break  # nothing running: click below
        time.sleep(10)
        cv = latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus")
    if cv is None or STATUS.get(cv["ta_versionstatus"]) not in ("Proposed", "Locked"):
        last = click(dv, req_id, "Extract criteria")
        time.sleep(15)  # the flow marks the version Proposed as its last step
        cv = latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus")
        if cv is None or STATUS.get(cv["ta_versionstatus"]) not in ("Proposed", "Locked"):
            raise RuntimeError(f"Extract criteria produced no criteria to lock: {last[:300]}")
    if STATUS.get(cv["ta_versionstatus"]) == "Proposed":
        flagged = dv.get_all(
            f"ta_criterions?$select=ta_criterionid&$filter=_ta_criteriaversion_value eq {cv['ta_criteriaversionid']} "
            f"and ta_flag ne {choice_value('Criterion flag', 'None')}"
        )
        for c in flagged:
            dv.update("ta_criterions", c["ta_criterionid"], {"ta_includedinlock": False})
        dv.update(
            "ta_criteriaversions",
            cv["ta_criteriaversionid"],
            {
                "ta_versionstatus": choice_value("Version status", "Locked"),
                "ta_lockedby@odata.bind": f"/systemusers({manager})",
                "ta_lockedat": datetime.now(timezone.utc).isoformat(),
            },
        )
        dv.call(
            "POST",
            "ta_Transition",
            {
                "Scope": "Requisition",
                "TargetId": req_id,
                "Action": "Advance",
                "To": "Criteria locked",
                "ActorId": manager,
                "Source": "App",
                "Comment": DEMO_DECISION,
            },
            in_solution=False,
        )
        demo_decision(dv, req_id, "LockCriteria", "Criteria version", cv["ta_criteriaversionid"], cv["ta_version"], manager)
        print(f"demo state           criteria v{cv['ta_version']} locked ({len(flagged)} flagged left out)")

    brief_columns = "ta_marketbriefid,ta_version,ta_versionstatus,_ta_criteriaversion_value"
    brief = latest(dv, "ta_marketbriefs", req_id, brief_columns)
    # Rebuilt for new criteria, or when the newest is a Draft (half-built, or sent back by a person): never approve a Draft.
    stale = (
        brief is None
        or brief.get("_ta_criteriaversion_value") != cv["ta_criteriaversionid"]
        or STATUS.get(brief["ta_versionstatus"]) == "Draft"
    )
    # The brief is built from web research someone asked for (ADR 0008); without an answered fetch there is nothing to
    # build, and the rest of the demo (matching, interviews) does not need a brief.
    answered = dv.first(
        f"ta_marketfetches?$select=ta_marketfetchid&$filter=_ta_requisition_value eq {req_id} and ta_kept eq null and ta_researchtext ne null"
    )
    if stale and answered:
        click(dv, req_id, "Build market brief")
        time.sleep(15)
        brief = latest(dv, "ta_marketbriefs", req_id, brief_columns)
    elif stale:
        print(
            "demo state           market brief skipped: no web research yet. Ask the TA OS assistant in Teams "
            "'Fetch market data for <code>' (or Refetch on the Market tab), then rerun with FROM=8"
        )
    if brief is not None and STATUS.get(brief["ta_versionstatus"]) == "Proposed":
        dv.update(
            "ta_marketbriefs",
            brief["ta_marketbriefid"],
            {
                "ta_versionstatus": choice_value("Version status", "Acknowledged"),
                "ta_acknowledgedby@odata.bind": f"/systemusers({recruiter})",
                "ta_acknowledgedat": datetime.now(timezone.utc).isoformat(),
            },
        )
        demo_decision(dv, req_id, "Acknowledge", "Market brief", brief["ta_marketbriefid"], brief["ta_version"], recruiter)
        print(f"demo state           market brief v{brief['ta_version']} acknowledged")

    # Every application with a redacted resume needs evidence on these criteria; a run that stopped partway runs again.
    matched = {
        e["_ta_application_value"]
        for e in dv.get_all(
            f"ta_evidenceversions?$select=_ta_application_value&$filter=_ta_criteriaversion_value eq {cv['ta_criteriaversionid']}"
        )
    }
    readable = {
        r["_ta_application_value"]
        for r in dv.get_all(
            f"ta_resumes?$select=_ta_application_value&$filter=_ta_requisition_value eq {req_id} and ta_redactedtext ne null"
        )
    }
    if readable - matched:
        click(dv, req_id, "Run matching", minutes=40)
    ensure_interview_queue(dv, req_id)

    kit = latest(dv, "ta_interviewkits", req_id, "ta_interviewkitid,ta_version,ta_versionstatus,_ta_criteriaversion_value")
    if kit is None or kit.get("_ta_criteriaversion_value") != cv["ta_criteriaversionid"] or STATUS.get(kit["ta_versionstatus"]) == "Draft":
        click(dv, req_id, "Build interview kit", minutes=30)
        time.sleep(15)
        kit = latest(dv, "ta_interviewkits", req_id, "ta_interviewkitid,ta_version,ta_versionstatus,_ta_criteriaversion_value")
    if STATUS.get(kit["ta_versionstatus"]) == "Proposed":
        dv.update(
            "ta_interviewkits",
            kit["ta_interviewkitid"],
            {
                "ta_versionstatus": choice_value("Version status", "Published"),
                "ta_publishedby@odata.bind": f"/systemusers({manager})",
                "ta_publishedat": datetime.now(timezone.utc).isoformat(),
            },
        )
        demo_decision(dv, req_id, "Publish", "Interview kit", kit["ta_interviewkitid"], kit["ta_version"], manager)
        print(f"demo state           interview kit v{kit['ta_version']} published")


DEMO_VIDEO = "Demo data: synthetic video interview seeded by provision/08_demo_data.py. No recordings; not a real interview."
# Per answer: (seconds into the answer, event) pairs and the flags they make, both synthetic. Face samples every 2 s.
DEMO_ANSWERS = [
    ([], []),
    (
        [(30, "faces", 0), (32, "faces", 0), (34, "faces", 0), (36, "faces", 1), (62, "hidden", None), (62.4, "visible", None)],
        [{"kind": "no-face", "startMs": 30000, "endMs": 36000}, {"kind": "tab-hidden", "startMs": 62000, "endMs": 62400}],
    ),
    ([(0, "extended-display", None)], [{"kind": "second-display", "startMs": 0, "endMs": 0}]),
]
ANSWER_SECONDS = 120


def video_transition(dv: Dataverse, video_id: str, action: str, actor: str | None) -> None:
    body = {
        "Scope": "VideoInterview",
        "TargetId": video_id,
        "Action": action,
        "Source": "Kernel",
        "Comment": DEMO_VIDEO,
        "CorrelationId": str(uuid.uuid4()),
    }
    if actor:
        body["ActorId"] = actor
    dv.call("POST", "ta_Transition", body, in_solution=False)


def ensure_video_interview(dv: Dataverse, req_id: str) -> None:
    """One submitted demo video interview on the first shortlisted application (see the module docstring)."""
    req = dv.get(f"ta_requisitions({req_id})?$select=ta_status,ta_requisitioncode") or {}
    if req.get("ta_status") != choice_value("Requisition status", "Interviewing"):
        print("video interview      skipped: the requisition is not Interviewing")
        return
    kit = dv.first(
        f"ta_interviewkits?$select=ta_interviewkitid,ta_version&$filter=_ta_requisition_value eq {req_id} and "
        f"ta_versionstatus eq {choice_value('Version status', 'Published')}&$orderby=ta_version desc&$top=1"
    )
    if not kit:
        print("video interview      skipped: no published interview kit")
        return
    app = dv.first(
        f"ta_applications?$select=ta_applicationid,ta_name&$filter=_ta_requisition_value eq {req_id} and "
        f"ta_queue eq {choice_value('Queue', 'Interview')} and statecode eq 0&$orderby=ta_name asc&$top=1"
    )
    if not app:
        print("video interview      skipped: no application in the Interview queue")
        return
    if dv.first(f"ta_videointerviews?$select=ta_videointerviewid&$filter=_ta_application_value eq {app['ta_applicationid']}"):
        print(f"video interview      exists for {app['ta_name']}")
        return
    questions = dv.get_all(
        f"ta_kitquestions?$select=ta_kitquestionid,ta_ordinal&$filter=_ta_interviewkit_value eq {kit['ta_interviewkitid']} and "
        f"ta_kind eq {choice_value('Question kind', 'Question')} and statecode eq 0&$orderby=ta_ordinal asc"
    )[: len(DEMO_ANSWERS)]
    if not questions:
        print("video interview      skipped: the published kit has no questions")
        return

    recruiter = user_ids(dv, [DEMO_RECRUITER])[0][1]
    now = datetime.now(timezone.utc)
    token = secrets.token_bytes(32)  # thrown away: only its hash is kept, so the demo link cannot be opened
    video_id = dv.create(
        "ta_videointerviews",
        {
            "ta_name": f"{app['ta_name']} video (demo)",
            "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
            "ta_application@odata.bind": f"/ta_applications({app['ta_applicationid']})",
            "ta_interviewkit@odata.bind": f"/ta_interviewkits({kit['ta_interviewkitid']})",
            "ta_tokenhash": hashlib.sha256(token).hexdigest(),
            "ta_expiresat": (now + timedelta(days=7)).isoformat(),
            "ta_noticeversion": "demo-v1",
            "ta_correlationid": str(uuid.uuid4()),
        },
    )
    video_transition(dv, video_id, "Invite", recruiter)
    dv.update("ta_videointerviews", video_id, {"ta_consentedat": now.isoformat()})
    video_transition(dv, video_id, "Start", None)
    for i, (q, (events, flags)) in enumerate(zip(questions, DEMO_ANSWERS), start=1):
        started = now + timedelta(minutes=4 * i)
        dv.create(
            "ta_videoanswers",
            {
                "ta_name": f"{app['ta_name']} video answer {i}",
                "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
                "ta_videointerview@odata.bind": f"/ta_videointerviews({video_id})",
                "ta_kitquestion@odata.bind": f"/ta_kitquestions({q['ta_kitquestionid']})",
                "ta_ordinal": i,
                "ta_promptservedat": (started - timedelta(seconds=30)).isoformat(),
                "ta_answerstartedat": started.isoformat(),
                "ta_answerendedat": (started + timedelta(seconds=ANSWER_SECONDS)).isoformat(),
                "ta_proctoringevents": json.dumps(
                    [{"type": t, "atMs": int(s * 1000), **({"faces": f} if f is not None else {})} for s, t, f in events]
                ),
                "ta_flags": json.dumps(flags),
                "ta_correlationid": str(uuid.uuid4()),
            },
        )
    video_transition(dv, video_id, "Submit", None)
    print(f"video interview      {app['ta_name']}: Submitted with {len(questions)} answers (demo data, no recordings)")


def run(dv: Dataverse, jd_codes: list[str] | None = None, demo_state: bool | None = None, video_only: bool = False) -> None:
    demo_state = os.environ.get("TA_DEMO_STATE") == "1" if demo_state is None else demo_state
    data = manifest()
    for jd_code in jd_codes or [DEFAULT_JD]:
        jd = next((j for j in data["jds"] if j["code"] == jd_code), None)
        if not jd:
            raise RuntimeError(f"{jd_code} is not in the manifest")
        if video_only:
            row = dv.first(f"ta_requisitions?$select=ta_requisitionid,ta_requisitioncode&$filter=ta_name eq '{jd['title']}'")
            if not row:
                print(f"video interview      skipped: no requisition named {jd['title']}")
                continue
            print(f"requisition exists   {row['ta_requisitioncode']} {jd['title']}")
            ensure_video_interview(dv, row["ta_requisitionid"])
            continue
        req_id, code = ensure_requisition(dv, jd)
        ensure_jd_version(dv, req_id, code, jd)
        for resume in data["resumes"]:
            if resume["jd_code"] == jd_code:
                ensure_application(dv, req_id, code, resume)
        if demo_state:
            ensure_demo_state(dv, req_id)
        ensure_interview_queue(dv, req_id)
        ensure_scorecards(dv, req_id)
        if demo_state:
            ensure_video_interview(dv, req_id)


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--jd", action="append", help=f"JD code from the manifest, repeatable (default {DEFAULT_JD})")
    p.add_argument("--demo-state", action="store_true", help="Also bring the requisition to 'ready to present' (seeded demo decisions)")
    p.add_argument("--video", action="store_true", help="Only seed the demo video interview on an existing requisition")
    args = p.parse_args()
    data = manifest()
    print(f"{len(data['jds'])} JDs and {len(data['resumes'])} resumes in the manifest")
    if args.dry_run:
        return
    try:
        run(connect(args), args.jd, args.demo_state, args.video)
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
