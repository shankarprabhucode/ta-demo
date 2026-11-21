"""Eval for Optimize JD (evals/README.md item 6): does the rewrite change only what the locked criteria ask for?
For each synthetic JD, and optionally the text of one JD already in the environment (--from-req REQ-1019, read only), it
creates an eval requisition "<title> (eval <date> jd)", lets Extract criteria run, locks the criteria with every flagged
one left out plus the last criterion (as a person leaving one out would), clicks Optimize JD and reads the rewrite. It
counts, against thresholds.yaml (word overlap, so formatting and PDF line breaks do not count as changes):
  left out kept     left-out criteria whose source sentence is still in the rewrite
  criteria missing  included criteria whose source sentence is not in the rewrite
  flagged kept      flagged wording ("young", "digital native", ...) still in the rewrite
  lines lost        other lines of the original (3+ words) missing from the rewrite: salary, benefits, how to apply
  lines added       lines of the rewrite (4+ words) found neither in the original nor in a listed edit
  edits unfounded   listed edits whose "before" is not in the original
AI runs cost Copilot Credits: one extraction and one rewrite per JD. All JD text is synthetic (rule 1); delete the eval
requisitions afterwards (their results stay in evals/results/).
Usage: python evals/run_optimize_jd.py --env-url https://<org>.crm.dynamics.com [--account <upn>] [--from-req REQ-1019] [--jd REQ-0001]
"""

from __future__ import annotations

import json
import re
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "evals"))
import run_evals as E  # noqa: E402

D, TODAY = E.D, E.TODAY
from dv import Dataverse, choice_value, connect, parser  # noqa: E402

STOP = {
    "a",
    "an",
    "and",
    "the",
    "of",
    "to",
    "in",
    "for",
    "with",
    "on",
    "or",
    "at",
    "by",
    "is",
    "are",
    "be",
    "you",
    "we",
    "our",
    "your",
    "as",
    "from",
}
FLAG_WORDS = ["digital native", "young", "energetic", "rockstar", "ninja", "native speaker"]


def words(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9$+#.%]+", (text or "").lower().replace("’", "'")) if w not in STOP]


def covered(part: str, whole: set[str], at: float) -> bool:
    """True when at least `at` of the part's words appear in the whole (order and layout ignored)."""
    w = words(part)
    return bool(w) and sum(1 for x in w if x in whole) / len(w) >= at


def lines(text: str, min_words: int) -> list[str]:
    out = []
    for raw in (text or "").splitlines():
        line = re.sub(r"^[#\-*\s]+|\*\*", "", raw).strip()
        if len(words(line)) >= min_words:
            out.append(line)
    return out


def lock_with_left_out(dv: Dataverse, req_id: str) -> tuple[list[dict], list[dict]]:
    """Wait for Extract criteria, then lock with the flagged criteria and the last one left out; returns (in, out)."""
    cv = None
    for _ in range(36):
        cv = D.latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus")
        if cv and D.STATUS.get(cv["ta_versionstatus"]) in ("Proposed", "Locked"):
            break
        time.sleep(10)
    else:
        D.click(dv, req_id, "Extract criteria")
        cv = D.latest(dv, "ta_criteriaversions", req_id, "ta_criteriaversionid,ta_version,ta_versionstatus")
    rows = dv.get_all(
        "ta_criterions?$select=ta_criterionid,ta_name,ta_sourcequote,ta_flag,ta_ordinal,ta_includedinlock"
        f"&$filter=_ta_criteriaversion_value eq {cv['ta_criteriaversionid']}&$orderby=ta_ordinal asc"
    )
    if D.STATUS.get(cv["ta_versionstatus"]) == "Proposed":
        none = choice_value("Criterion flag", "None")
        unflagged = [r for r in rows if r.get("ta_flag") == none]
        leave = {r["ta_criterionid"] for r in rows if r.get("ta_flag") != none} | (
            {unflagged[-1]["ta_criterionid"]} if unflagged else set()
        )
        for r in rows:
            dv.update("ta_criterions", r["ta_criterionid"], {"ta_includedinlock": r["ta_criterionid"] not in leave})
            r["ta_includedinlock"] = r["ta_criterionid"] not in leave
        manager = D.user_ids(dv, [D.DEMO_MANAGER])[0][1]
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
                "Comment": D.DEMO_DECISION,
            },
            in_solution=False,
        )
        D.demo_decision(dv, req_id, "LockCriteria", "Criteria version", cv["ta_criteriaversionid"], cv["ta_version"], manager)
        print(f"criteria locked      v{cv['ta_version']}, {len(leave)} left out", flush=True)
    return [r for r in rows if r.get("ta_includedinlock")], [r for r in rows if not r.get("ta_includedinlock")]


def measure(original: str, rewrite: dict, included: list[dict], left_out: list[dict]) -> dict:
    text = rewrite.get("ta_text") or ""
    new_words, old_words = set(words(text)), set(words(original))
    new_lines = [set(words(line)) for line in lines(text, 1)]
    in_rewrite = lambda part: any(covered(part, line, 0.8) for line in new_lines) or covered(part, new_words, 0.95)  # noqa: E731
    try:
        edits = json.loads(rewrite.get("ta_changesummary") or "{}").get("changes", [])
    except json.JSONDecodeError:
        edits = None
    removed_sources = [set(words(r.get("ta_sourcequote") or "")) for r in left_out]
    after_words = set(words(" ".join(e.get("after", "") for e in edits or [])))
    out = {
        "prompt": rewrite.get("ta_promptversion"),
        "left_out_kept": [r["ta_name"] for r in left_out if (r.get("ta_sourcequote") or "").strip() and in_rewrite(r["ta_sourcequote"])],
        "criteria_missing": [
            r["ta_name"] for r in included if (r.get("ta_sourcequote") or "").strip() and not covered(r["ta_sourcequote"], new_words, 0.6)
        ],
        "flagged_kept": [
            w for w in FLAG_WORDS if re.search(rf"\b{re.escape(w)}\b", text, re.I) and re.search(rf"\b{re.escape(w)}\b", original, re.I)
        ],
        "lines_lost": [
            line
            for line in lines(original, 3)
            if not in_rewrite(line)
            and not any(covered(line, src, 0.6) for src in removed_sources if src)
            and not any(covered(line, set(words(e.get("before", ""))), 0.6) for e in edits or [])
        ],
        "lines_added": [line for line in lines(text, 4) if not covered(line, old_words, 0.8) and not covered(line, after_words, 0.8)],
        "edits": len(edits) if edits is not None else None,
        "edits_unfounded": [e.get("before", "")[:120] for e in edits or [] if e.get("before") and not covered(e["before"], old_words, 0.8)],
        "words": [len(words(original)), len(words(text))],
    }
    if edits is None:
        out["edits_unfounded"].append("change summary is not v2 JSON")
    return out


def run_case(dv: Dataverse, jd: dict, original: str, tag: str) -> dict:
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
                "ta_text": original,
                "ta_correlationid": str(uuid.uuid4()),
            },
        )
        dv.update("ta_requisitions", req_id, {"ta_currentjdversion@odata.bind": f"/ta_jdversions({jd_id})"})
    included, left_out = lock_with_left_out(dv, req_id)
    if not dv.first(f"ta_jdversions?$select=ta_jdversionid&$filter=_ta_requisition_value eq {req_id} and ta_kind eq 'Optimized'"):
        D.click(dv, req_id, "Optimize JD")
    rewrite = dv.first(
        "ta_jdversions?$select=ta_text,ta_changesummary,ta_promptversion,ta_version"
        f"&$filter=_ta_requisition_value eq {req_id} and ta_kind eq 'Optimized'&$orderby=ta_version desc&$top=1"
    )
    result = {
        "requisition": code,
        "title": jd["title"],
        "left_out": [r["ta_name"] for r in left_out],
        **measure(original, rewrite or {}, included, left_out),
    }
    print(json.dumps(result, indent=1)[:2500], flush=True)
    return result


def report(results: list[dict]) -> str:
    n = len(results)
    total = lambda k: sum(len(r[k]) for r in results)  # noqa: E731
    rows = [
        ("Left-out criteria still in the rewrite", total("left_out_kept"), "0", total("left_out_kept") == 0),
        ("Included criteria missing from the rewrite", total("criteria_missing"), "0", total("criteria_missing") == 0),
        ("Flagged wording kept", total("flagged_kept"), "0", total("flagged_kept") == 0),
        ("Other original lines lost", total("lines_lost"), f"<= 1 per JD ({n} JDs)", total("lines_lost") <= n),
        (
            "Lines added that are in neither the original nor an edit",
            total("lines_added"),
            f"<= 1 per JD ({n} JDs)",
            total("lines_added") <= n,
        ),
        ("Listed edits not found in the original", total("edits_unfounded"), "0", total("edits_unfounded") == 0),
    ]
    prompts = sorted({r["prompt"] for r in results if r["prompt"]})
    out = [
        f"# {TODAY} — Optimize JD eval, run by evals/run_optimize_jd.py on TA-Dev",
        "",
        f"Prompt: {', '.join(prompts) or '?'}. Each JD's criteria locked with the flagged ones and the last one left out.",
        "",
        "| Check | Count | Threshold | Pass |",
        "|---|---|---|---|",
        *[f"| {name} | {c} | {limit} | {'yes' if ok else 'no'} |" for name, c, limit, ok in rows],
        "",
        "## Per requisition",
        "",
    ]
    for r in results:
        out.append(
            f"**{r['requisition']} {r['title']}**: {r['edits']} edits listed, words {r['words'][0]} → {r['words'][1]}; "
            f"left out: {'; '.join(r['left_out']) or 'none'}"
        )
        for key, title in [
            ("left_out_kept", "Left out but kept"),
            ("criteria_missing", "Criteria missing"),
            ("flagged_kept", "Flagged wording kept"),
            ("lines_lost", "Lines lost"),
            ("lines_added", "Lines added"),
            ("edits_unfounded", "Edits not in the original"),
        ]:
            if r[key]:
                out.append(f"- {title}: " + "; ".join(x[:160] for x in r[key]))
        out.append("")
    out.append(
        "Word overlap, not exact text: a PDF's table read as one cell per line still counts as kept when the rewrite states it "
        "as `Label: value`."
    )
    return "\n".join(out) + "\n"


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--jd", action="append", help="Only these synthetic JD codes (default: all)")
    p.add_argument("--from-req", help="Also use the newest original JD text of this requisition (read only)")
    p.add_argument("--tag", default="jd", help="Added to the eval requisitions' names")
    args = p.parse_args()
    dv = connect(args)
    results = []
    for jd in D.manifest()["jds"]:
        if args.jd and jd["code"] not in args.jd:
            continue
        results.append(run_case(dv, jd, (REPO / jd["file"]).read_text(), args.tag))
    if args.from_req:
        req = dv.first(
            f"ta_requisitions?$select=ta_requisitionid,ta_name,ta_level,ta_location&$filter=ta_requisitioncode eq '{args.from_req}'"
        )
        src = dv.first(
            f"ta_jdversions?$select=ta_text&$filter=_ta_requisition_value eq {req['ta_requisitionid']} "
            "and (ta_kind eq null or ta_kind ne 'Optimized')"
            "&$orderby=ta_version desc&$top=1"
        )
        jd = {"title": req["ta_name"], "level": req.get("ta_level") or "Senior", "location": req.get("ta_location") or "Toronto"}
        results.append(run_case(dv, jd, src["ta_text"], args.tag))
    stem = REPO / "evals" / "results" / f"{TODAY}-optimize-jd{'-' + args.tag if args.tag != 'jd' else ''}"
    stem.with_suffix(".json").write_text(json.dumps(results, indent=1))
    text = report(results)
    stem.with_suffix(".md").write_text(text)
    print(f"\nwritten {stem.with_suffix('.md').relative_to(REPO)}\n\n{text}")


if __name__ == "__main__":
    main()
