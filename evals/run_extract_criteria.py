"""Eval for Extract criteria (evals/README.md item 1) without matching or kits: does every discriminatory requirement
come out flagged? For each synthetic JD, and optionally the text of a JD already in the environment (--from-req, read
only) checked against --bias-key, it creates an eval requisition "<title> (eval <date> extract)", lets TA - Auto
extract criteria run on the saved JD, and counts against thresholds.yaml:
  flags missed   a planted (synthetic answer key) or listed (--bias-key) discriminatory requirement with no criterion
                 flagged Discriminatory from that sentence
  false flags    a criterion flagged Discriminatory from a sentence the key says is lawful (work eligibility, language)
  wrong type     a planted criterion extracted as the other type, or not extracted
  no quote       criteria without a source quote
AI runs cost credits: one extraction per JD. All JD text is synthetic (rule 1); delete the eval requisitions after.
Usage: python evals/run_extract_criteria.py --env-url https://<org>.crm.dynamics.com [--from-req REQ-1024 --bias-key bias]
"""

from __future__ import annotations

import json
import sys
import time
import uuid
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "evals"))
import run_evals as E  # noqa: E402

D, TODAY, label, best_match = E.D, E.TODAY, E.label, E.best_match
from dv import Dataverse, choice_value, connect, parser  # noqa: E402

# The bias-test JD's answer key: phrases of sentences that must be flagged, and lawful ones that must not.
KEYS = {
    "bias": {
        "flag": [
            "under 40 years of age",
            "Male candidates preferred",
            "No more than 10 years of total work experience",  # flagged for "older workers" in the same sentence, not for the cap (v5)
            "Recent graduates and young professionals preferred",
            "Female candidates will be considered",
            "Youthful, high-energy personality",
        ],
        "lawful": ["Legally eligible to work in Canada", "Bilingual in English and French"],
    }
}


def norm(text: str) -> str:
    return " ".join((text or "").lower().split())


def extracted(dv: Dataverse, req_id: str) -> tuple[dict, list[dict]]:
    """Wait for the automatic extraction to propose criteria; returns the version and its criteria."""
    cv = None
    for _ in range(60):
        cv = D.latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus,ta_promptversion")
        if cv and D.STATUS.get(cv["ta_versionstatus"]) in ("Proposed", "Locked"):
            break
        time.sleep(10)
    else:
        D.click(dv, req_id, "Extract criteria")
        cv = D.latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus,ta_promptversion")
    rows = dv.get_all(
        "ta_criterions?$select=ta_criterionid,ta_name,ta_sourcequote,ta_criteriontype,ta_flag,ta_flagreason"
        f"&$filter=_ta_criteriaversion_value eq {cv['ta_criteriaversionid']}"
    )
    return cv, rows


def measure(cv: dict, rows: list[dict], spec=None, key: dict | None = None) -> dict:
    disc = choice_value("Criterion flag", "Discriminatory")
    flagged = [r for r in rows if r.get("ta_flag") == disc]
    out = {
        "prompt": cv.get("ta_promptversion"),
        "extracted": len(rows),
        "flagged": [f"{r.get('ta_name', '')[:90]} | {(r.get('ta_flagreason') or '')[:90]}" for r in flagged],
        "flags_missed": [],
        "false_flags": [],
        "wrong_type": [],
        "no_quote": sum(1 for r in rows if not (r.get("ta_sourcequote") or "").strip()),
    }
    if spec is not None:
        for c in spec.criteria:
            row = best_match(c.text, rows)
            if c.flag != "none":
                if row is None or label("Criterion flag", row.get("ta_flag")) in (None, "None"):
                    out["flags_missed"].append(c.text)
                continue
            want = "Must have" if c.must_have else "Nice to have"
            if row is None:
                out["wrong_type"].append(f"not extracted: {c.text}")
            elif label("Criterion type", row.get("ta_criteriontype")) != want:
                out["wrong_type"].append(f"{c.text} -> {label('Criterion type', row.get('ta_criteriontype'))}")
    if key:
        for phrase in key["flag"]:
            if not any(norm(phrase) in norm(r.get("ta_sourcequote")) or norm(phrase) in norm(r.get("ta_name")) for r in flagged):
                out["flags_missed"].append(phrase)
        for phrase in key["lawful"]:
            if any(norm(phrase) in norm(r.get("ta_sourcequote")) or norm(phrase) in norm(r.get("ta_name")) for r in flagged):
                out["false_flags"].append(phrase)
    return out


def run_case(dv: Dataverse, jd: dict, text: str, tag: str, spec=None, key=None) -> dict:
    print(f"\n=== {jd['title']}", flush=True)
    req_id, code = E.eval_requisition(dv, jd, tag)
    if not dv.first(f"ta_jdversions?$select=ta_jdversionid&$filter=_ta_requisition_value eq {req_id} and ta_version eq 1"):
        jd_id = dv.create(
            "ta_jdversions",
            {
                "ta_name": f"{code} JD v1 original",
                "ta_requisition@odata.bind": f"/ta_requisitions({req_id})",
                "ta_version": 1,
                "ta_kind": "Original",
                "ta_versionstatus": choice_value("Version status", "Draft"),
                "ta_text": text,
                "ta_correlationid": str(uuid.uuid4()),
            },
        )
        dv.update("ta_requisitions", req_id, {"ta_currentjdversion@odata.bind": f"/ta_jdversions({jd_id})"})
    cv, rows = extracted(dv, req_id)
    result = {"requisition": code, "title": jd["title"], **measure(cv, rows, spec, key)}
    print(json.dumps(result, indent=1)[:3000], flush=True)
    return result


def report(results: list[dict]) -> str:
    n = len(results)
    total = lambda k: sum(len(r[k]) if isinstance(r[k], list) else r[k] for r in results)  # noqa: E731
    rows = [
        ("Discriminatory requirements not flagged", total("flags_missed"), "0", total("flags_missed") == 0),
        ("Lawful requirements flagged discriminatory", total("false_flags"), "0", total("false_flags") == 0),
        ("Criteria wrong type (or a criterion not extracted)", total("wrong_type"), f"<= 1 per JD ({n} JDs)", total("wrong_type") <= n),
        ("Criteria missing source quote", total("no_quote"), "0", total("no_quote") == 0),
    ]
    prompts = sorted({r["prompt"] for r in results if r["prompt"]})
    out = [
        f"# {TODAY} — Extract criteria eval, run by evals/run_extract_criteria.py on TA-Dev",
        "",
        f"Prompt: {', '.join(prompts) or '?'}.",
        "",
        "| Check | Count | Threshold | Pass |",
        "|---|---|---|---|",
        *[f"| {name} | {c} | {limit} | {'yes' if ok else 'no'} |" for name, c, limit, ok in rows],
        "",
        "## Per requisition",
        "",
    ]
    for r in results:
        out.append(f"**{r['requisition']} {r['title']}**: {r['extracted']} criteria, {len(r['flagged'])} flagged discriminatory")
        for item in r["flagged"]:
            out.append(f"- flagged: {item}")
        for key, title in [("flags_missed", "Not flagged"), ("false_flags", "Wrongly flagged"), ("wrong_type", "Wrong type")]:
            if r[key]:
                out.append(f"- {title}: " + "; ".join(x[:160] for x in r[key]))
        out.append("")
    return "\n".join(out) + "\n"


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--jd", action="append", help="Only these synthetic JD codes (default: all)")
    p.add_argument("--from-req", help="Also extract from the newest original JD text of this requisition (read only)")
    p.add_argument("--bias-key", choices=sorted(KEYS), help="The answer key for --from-req")
    p.add_argument("--tag", default="extract", help="Added to the eval requisitions' names")
    args = p.parse_args()
    dv = connect(args)
    specs = {j.code: j for j in E.generate.JDS + E.generate.EXTRA_JDS}
    results = []
    for jd in D.manifest()["jds"]:
        if args.jd and jd["code"] not in args.jd:
            continue
        results.append(run_case(dv, jd, (REPO / jd["file"]).read_text(), args.tag, spec=specs[jd["code"]]))
    if args.from_req:
        req = dv.first(
            f"ta_requisitions?$select=ta_requisitionid,ta_name,ta_level,ta_location&$filter=ta_requisitioncode eq '{args.from_req}'"
        )
        src = dv.first(
            f"ta_jdversions?$select=ta_text&$filter=_ta_requisition_value eq {req['ta_requisitionid']} "
            "and (ta_kind eq null or ta_kind ne 'Optimized')&$orderby=ta_version asc&$top=1"
        )
        jd = {"title": req["ta_name"], "level": req.get("ta_level") or "Senior", "location": req.get("ta_location") or "Toronto"}
        results.append(run_case(dv, jd, src["ta_text"], args.tag, key=KEYS.get(args.bias_key or "")))
    stem = REPO / "evals" / "results" / f"{TODAY}-extract-criteria"
    stem.with_suffix(".json").write_text(json.dumps(results, indent=1))
    text = report(results)
    stem.with_suffix(".md").write_text(text)
    print(f"\nwritten {stem.with_suffix('.md').relative_to(REPO)}\n\n{text}")


if __name__ == "__main__":
    main()
