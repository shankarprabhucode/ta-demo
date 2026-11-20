"""Run the prompt evals (evals/README.md items 1-5) in an environment and write evals/results/<date>-prompts.md.

For each synthetic JD it creates an eval requisition, "<title> (eval <date>)", with the JD as version 1 and the JD's
synthetic resumes, then lets the real flows work: Extract criteria starts by itself, the criteria are locked with the
flagged ones left out, Run matching and Build interview kit are clicked (the same steps as step 8's --demo-state, logged
as demo decisions). Every resume is redacted by the kernel's ta_Redact, so the redaction check reads the kernel's output.
It then counts, per JD, against thresholds.yaml:

  1 extract   criteria with the wrong type, without a source quote, and planted flags not raised (the generator's own
              criterion list in evals/synthetic/generate.py is the answer key, matched to extracted criteria by text)
  2 matching  quotes that failed the kernel's verification, and final verdicts that differ from the resume's designed
              profile (met -> Met, partly -> Partly met, absent -> Unclear)
  3 market    from the market fetches already in the environment: figures extracted, kept and dropped, with reasons
              (no new web research: the assistant's research is asked in Teams)
  4 kit       locked criteria without a question or without all four rubric levels
  5 redaction planted personal values that survived in the kernel's redacted text

AI runs cost Copilot Credits: about 3 extractions, 18 matchings and 3 kits. All data is synthetic (rule 1). The eval
requisitions name the demo accounts as hiring manager and recruiter, so their cards go there; delete the requisitions
after the run (their results stay in evals/results/).
Usage: python evals/run_evals.py --env-url https://<org>.crm.dynamics.com [--account <upn>] [--jd REQ-0003]
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
import time
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "provision"))
sys.path.insert(0, str(REPO / "evals" / "synthetic"))

import generate  # noqa: E402
from dv import CHOICES, Dataverse, choice_value, connect, parser  # noqa: E402


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, REPO / "provision" / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


D = _load("demo08", "08_demo_data.py")
TODAY = date.today().isoformat()
VERDICT = {"met": "Met", "partly": "Partly met", "absent": "Unclear"}


def label(choice: str, value: int | None) -> str | None:
    return None if value is None else {choice_value(choice, item): item for item in CHOICES[choice]}.get(value)


def words(text: str) -> set[str]:
    return {
        w for w in re.findall(r"[a-z0-9+]+", text.lower()) if len(w) > 2 and w not in {"required", "nice", "have", "with", "and", "the"}
    }


def best_match(text: str, rows: list[dict]) -> dict | None:
    """The extracted criterion whose source quote (else name) shares the most words with the generator's line."""
    want = words(text)
    scored = [(len(want & words(r.get("ta_sourcequote") or r.get("ta_name") or "")) / max(len(want), 1), r) for r in rows]
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1] if scored and scored[0][0] >= 0.5 else None


def eval_requisition(dv: Dataverse, jd: dict, tag: str = "") -> tuple[str, str]:
    name = f"{jd['title']} (eval {TODAY}{' ' + tag if tag else ''})"
    row = dv.first(f"ta_requisitions?$select=ta_requisitionid,ta_requisitioncode&$filter=ta_name eq '{name}'")
    if row:
        print(f"requisition exists   {row['ta_requisitioncode']} {name}")
        return row["ta_requisitionid"], row["ta_requisitioncode"]
    req_id = dv.create(
        "ta_requisitions",
        {
            "ta_name": name,
            "ta_level": jd["level"],
            "ta_location": jd["location"],
            "ta_openedat": datetime.now(timezone.utc).isoformat(),
            "ta_correlationid": str(uuid.uuid4()),
            # Its cards go to the demo accounts, not to whoever runs the evals: the script decides them itself, so a
            # person would only see them go stale.
            "ta_hiringmanager@odata.bind": f"/systemusers({D.user_ids(dv, [D.DEMO_MANAGER])[0][1]})",
            "ta_recruiter@odata.bind": f"/systemusers({D.user_ids(dv, [D.DEMO_RECRUITER])[0][1]})",
        },
    )
    dv.call("POST", "ta_Transition", {"Scope": "Requisition", "TargetId": req_id, "Action": "Open", "Source": "Flow"}, in_solution=False)
    code = dv.get(f"ta_requisitions({req_id})?$select=ta_requisitioncode")["ta_requisitioncode"]
    print(f"requisition created  {code} {name}")
    return req_id, code


def kernel_redact(dv: Dataverse, req_id: str) -> None:
    for r in dv.get_all(f"ta_resumes?$select=ta_resumeid,ta_redactionversion&$filter=_ta_requisition_value eq {req_id}"):
        if r.get("ta_redactionversion") == "seed-manifest":
            dv.call("POST", "ta_Redact", {"ResumeId": r["ta_resumeid"]}, in_solution=False)


def measure(dv: Dataverse, req_id: str, jd: dict, spec) -> dict:
    cv = D.latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_promptversion")
    criteria = dv.get_all(
        "ta_criterions?$select=ta_criterionid,ta_name,ta_sourcequote,ta_criteriontype,ta_flag,ta_includedinlock"
        f"&$filter=_ta_criteriaversion_value eq {cv['ta_criteriaversionid']}"
    )
    out: dict = {"extracted": len(criteria), "wrong_type": [], "no_quote": 0, "flags_missed": [], "key": {}}
    out["no_quote"] = sum(1 for c in criteria if not (c.get("ta_sourcequote") or "").strip())
    for c in spec.criteria:
        row = best_match(c.text, criteria)
        if c.flag != "none":
            if row is None or label("Criterion flag", row.get("ta_flag")) in (None, "None"):
                out["flags_missed"].append(c.text)
            continue
        if row is None:
            out["wrong_type"].append(f"not extracted: {c.text}")
            continue
        out["key"][row["ta_criterionid"]] = c.skill_key
        want = "Must have" if c.must_have else "Nice to have"
        if label("Criterion type", row.get("ta_criteriontype")) != want:
            out["wrong_type"].append(f"{c.text} -> {label('Criterion type', row.get('ta_criteriontype'))}")

    resumes = [r for r in D.manifest()["resumes"] if r["jd_code"] == jd["code"]]
    out["resumes"] = len(resumes)
    out["unverified"], out["disagreed"], out["pii_survived"] = [], [], []
    for resume in resumes:
        app = D.find_application(dv, req_id, resume["candidate_code"], "ta_applicationid,_ta_currentevidenceversion_value")
        ev = (app or {}).get("_ta_currentevidenceversion_value")
        code = resume["candidate_code"]
        if ev:
            for item in dv.get_all(
                "ta_evidenceitems?$select=_ta_criterion_value,ta_verdict,ta_modelverdict,ta_quoteverified"
                f"&$filter=_ta_evidenceversion_value eq {ev}"
            ):
                model = label("Verdict", item.get("ta_modelverdict"))
                final = label("Verdict", item.get("ta_verdict"))
                if model not in (None, "Unclear") and not item.get("ta_quoteverified"):
                    out["unverified"].append(f"{code}: {model} quote failed")
                skill = out["key"].get(item.get("_ta_criterion_value"))
                if skill and final != VERDICT[resume["designed_profile"].get(skill, "absent")]:
                    out["disagreed"].append(f"{code} {skill}: designed {resume['designed_profile'].get(skill)}, got {final}")
        else:
            out["disagreed"].append(f"{code}: no evidence")
        text = ""
        if app:
            res = dv.first(f"ta_resumes?$select=ta_redactedtext&$filter=_ta_application_value eq {app['ta_applicationid']}")
            text = (res or {}).get("ta_redactedtext") or ""
        for kind, value in resume["planted_pii"].items():
            if value.lower() in text.lower():
                out["pii_survived"].append(f"{code} {kind}")

    kit = D.latest(dv, "ta_interviewkits", req_id, "ta_interviewkitid,ta_version,ta_promptversion")
    out["kit_missing"] = []
    if kit:
        questions = dv.get_all(
            "ta_kitquestions?$select=_ta_criterion_value,ta_kind,ta_rubricbelowbar,ta_rubricpartlymeets,ta_rubricmeets,ta_rubricexceeds"
            f"&$filter=_ta_interviewkit_value eq {kit['ta_interviewkitid']}"
        )
        for c in (c for c in criteria if c.get("ta_includedinlock")):
            mine = [
                q
                for q in questions
                if q.get("_ta_criterion_value") == c["ta_criterionid"] and label("Question kind", q.get("ta_kind")) == "Question"
            ]
            rubric = any(
                all((q.get(f) or "").strip() for f in ("ta_rubricbelowbar", "ta_rubricpartlymeets", "ta_rubricmeets", "ta_rubricexceeds"))
                for q in mine
            )
            if not mine or not rubric:
                out["kit_missing"].append(c.get("ta_name") or "")
    else:
        out["kit_missing"].append("no kit built")
    match = dv.first(f"ta_evidenceversions?$select=ta_promptversion&$filter=_ta_requisition_value eq {req_id}")
    out["prompts"] = {
        "extract": cv.get("ta_promptversion"),
        "match": (match or {}).get("ta_promptversion"),
        "kit": (kit or {}).get("ta_promptversion"),
    }
    return out


def count(value) -> int:
    """A fetch's Extracted, Kept or Dropped: a number, or JSON holding the figures themselves."""
    if value in (None, ""):
        return 0
    if isinstance(value, (int, float)):
        return int(value)
    try:
        return int(float(value))
    except ValueError:
        pass
    try:
        data = json.loads(value)
    except ValueError:
        return 0
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        lists = [v for v in data.values() if isinstance(v, list)]
        return len(lists[0]) if lists else 0
    return 0


def market(dv: Dataverse) -> dict:
    rows = dv.get_all(
        "ta_marketfetches?$select=ta_extracted,ta_kept,ta_dropped,ta_droppedreasons,ta_verifierversion&$filter=ta_kept ne null"
    )
    return {
        "fetches": len(rows),
        "extracted": sum(count(r.get("ta_extracted")) for r in rows),
        "kept": sum(count(r.get("ta_kept")) for r in rows),
        "dropped": sum(count(r.get("ta_dropped")) for r in rows),
        "reasons": [r["ta_droppedreasons"] for r in rows if r.get("ta_droppedreasons")],
        "verifiers": sorted({r.get("ta_verifierversion") or "?" for r in rows}),
    }


def report(results: list[tuple[dict, str, dict]], mkt: dict) -> str:
    def total(key: str) -> int:
        return sum(len(r[key]) if isinstance(r[key], list) else r[key] for _, _, r in results)

    resumes = sum(r["resumes"] for _, _, r in results)
    per10 = lambda n: n * 10 / max(resumes, 1)  # noqa: E731
    jds = len(results)
    rows = [
        ("Criteria wrong type (or a criterion not extracted)", total("wrong_type"), f"<= 1 per JD ({jds} JDs)", total("wrong_type") <= jds),
        ("Criteria missing source quote", total("no_quote"), "0", total("no_quote") == 0),
        ("Planted flags missed", total("flags_missed"), "0", total("flags_missed") == 0),
        ("Quotes failing verification", total("unverified"), f"<= 1 per 10 resumes ({resumes} resumes)", per10(total("unverified")) <= 1),
        (
            "Verdicts disagreed with the designed profile",
            total("disagreed"),
            f"<= 2 per 10 resumes ({resumes} resumes)",
            per10(total("disagreed")) <= 2,
        ),
        ("Market figures dropped by the kernel", mkt["dropped"], "0 (see notes)", mkt["dropped"] == 0),
        ("Kit criteria without a question and full rubric", total("kit_missing"), "0", total("kit_missing") == 0),
        ("Personal data surviving the kernel's redaction", total("pii_survived"), "0", total("pii_survived") == 0),
    ]
    prompts = sorted({p for _, _, r in results for p in r["prompts"].values() if p})
    lines = [
        f"# {TODAY} — prompt evals, run by evals/run_evals.py on TA-Dev",
        "",
        f"Prompts: {', '.join(prompts) or 'see the rows'}. Kernel: redaction and quote verification as of this commit.",
        "",
        "| Check | Count | Threshold | Pass |",
        "|---|---|---|---|",
        *[f"| {name} | {count} | {limit} | {'yes' if ok else 'no'} |" for name, count, limit, ok in rows],
        "",
        "## Per requisition",
        "",
    ]
    for jd, code, r in results:
        lines.append(f"**{code} {jd['title']}** ({r['extracted']} criteria extracted, {r['resumes']} resumes)")
        for key, title in [
            ("wrong_type", "Wrong type"),
            ("flags_missed", "Flags missed"),
            ("unverified", "Quotes failing verification"),
            ("disagreed", "Verdicts disagreed"),
            ("kit_missing", "Kit gaps"),
            ("pii_survived", "Personal data surviving"),
        ]:
            if r[key]:
                lines.append(f"- {title}: " + "; ".join(r[key]))
        lines.append("")
    lines += [
        "## Market check",
        "",
        f"{mkt['fetches']} checked fetches in the environment (verifier {', '.join(mkt['verifiers'])}): {mkt['extracted']} figures "
        f"extracted, {mkt['kept']} kept, {mkt['dropped']} dropped. A drop is the kernel refusing a figure its source does not "
        "support, so drops measure the research prompt, not a failure of the check. No new research was run: it is asked in Teams.",
        *[f"- {reason[:300]}" for reason in mkt["reasons"][:10]],
        "",
        "Notes: verdicts are compared with what each synthetic resume was written to show; a disagreement can be the prompt or a",
        "resume that reads differently from its design. Thresholds: evals/thresholds.yaml.",
    ]
    return "\n".join(lines) + "\n"


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--jd", action="append", help="Only these JD codes (default: all)")
    p.add_argument("--tag", default="", help="Added to the eval requisitions' names, for a second run on the same day")
    args = p.parse_args()
    dv = connect(args)
    specs = {j.code: j for j in generate.JDS + generate.EXTRA_JDS}
    results = []
    for jd in D.manifest()["jds"]:
        if args.jd and jd["code"] not in args.jd:
            continue
        print(f"\n=== {jd['code']} {jd['title']}", flush=True)
        req_id, code = eval_requisition(dv, jd, args.tag)
        D.ensure_jd_version(dv, req_id, code, jd)
        for resume in (r for r in D.manifest()["resumes"] if r["jd_code"] == jd["code"]):
            D.ensure_application(dv, req_id, code, resume)
        kernel_redact(dv, req_id)
        D.ensure_demo_state(dv, req_id)
        time.sleep(20)
        results.append((jd, code, measure(dv, req_id, jd, specs[jd["code"]])))
        print(json.dumps({k: v for k, v in results[-1][2].items() if k != "key"}, indent=1)[:2000], flush=True)
    (REPO / "evals" / "results" / f"{TODAY}-prompts{'-' + args.tag if args.tag else ''}.json").write_text(
        json.dumps(
            [{"jd": jd["code"], "requisition": code, **{k: v for k, v in r.items() if k != "key"}} for jd, code, r in results], indent=1
        )
    )
    try:
        mkt = market(dv)
    except Exception as exc:  # noqa: BLE001  (the per-JD results are already measured; say what failed instead)
        mkt = {"fetches": 0, "extracted": 0, "kept": 0, "dropped": 0, "reasons": [f"market summary failed: {exc}"], "verifiers": ["?"]}
    text = report(results, mkt)
    path = REPO / "evals" / "results" / f"{TODAY}-prompts{'-' + args.tag if args.tag else ''}.md"
    path.write_text(text)
    print(f"\nwritten {path.relative_to(REPO)}\n\n{text}")


if __name__ == "__main__":
    main()
