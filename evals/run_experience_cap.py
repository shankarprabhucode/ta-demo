"""Eval for the experience cap (2026-12-06): a cap or a range on years of experience is an ordinary criterion since
TA Extract criteria v5, and TA Optimize JD v3 keeps it. It runs both prompts themselves (AI Builder's Predict action) on
synthetic JD text and counts:
  cap flagged        a cap or range on years of experience that came out flagged discriminatory, or not at all
  flags missed       a requirement on a protected ground (the bias-test JD's answer key) with no discriminatory criterion
  false flags        a lawful requirement flagged discriminatory
  cap removed        a rewrite that dropped or changed a cap the criteria kept
  wrong shape        an answer that is not the JSON of the prompt's schema
All four counts must be 0. AI runs cost credits: one run per JD per prompt. All text is synthetic (rule 1); nothing is
written to the environment.
Usage: python evals/run_experience_cap.py --env-url https://<org>.crm.dynamics.com [--account you@tenant]
"""

from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "provision"))
sys.path.insert(0, str(REPO / "evals"))
from dv import Dataverse, connect, parser  # noqa: E402
from run_assistant import SOURCE  # noqa: E402
from run_extract_criteria import KEYS  # noqa: E402

EXTRACT = "TA Extract criteria v5"
OPTIMIZE = "TA Optimize JD v3"
TODAY = date.today().isoformat()

# A synthetic JD whose only limits are on experience: a range, and a cap.
CAP_JD = """Senior Data Engineer (synthetic)
Location: Pune. Employment type: Full time.

About the role
You build and run the batch and streaming pipelines behind our reporting products, working with analysts and platform engineers.

Requirements
- 5 to 8 years of experience in data engineering.
- No more than 12 years of total professional experience; the role is sized to a senior engineer level.
- Hands-on experience building production pipelines with Apache Spark.
- Strong SQL and data modelling skills.
- Experience with a cloud data platform such as Azure Synapse or Databricks.

Preferred
- Experience with streaming using Kafka.

We are an equal opportunity employer.
"""
CAPS = ["5 to 8 years", "no more than 12 years"]
BIAS_JD = (REPO / "apps/ta-os/src/domain/fixtures/bias-test-jd.txt").read_text()


FILTERED: list[str] = []  # one entry per run AI Builder's content filter blocked


def norm(text: str) -> str:
    return " ".join((text or "").lower().split())


def predict(dv: Dataverse, name: str, inputs: dict[str, str]) -> dict | None:
    """One run of a prompt; its JSON answer, or None when it is not JSON."""
    model = dv.first(f"msdyn_aimodels?$select=msdyn_aimodelid&$filter=msdyn_name eq '{name}'")
    if not model:
        raise SystemExit(f"no prompt named {name}; run provision/06_prompts.py first")
    body = {"version": "2.0", "source": SOURCE, "requestv2": {"@odata.type": "Microsoft.Dynamics.CRM.expando", **inputs}}
    path = f"msdyn_aimodels({model['msdyn_aimodelid']})/Microsoft.Dynamics.CRM.Predict"
    res = None
    # AI Builder's content filter sometimes blocks an answer about discriminatory wording; the flow retries too.
    for attempt in range(3):
        try:
            _, res = dv.call("POST", path, body, in_solution=False)
            break
        except RuntimeError as exc:
            if "ContentFiltered" in str(exc):
                print(f"{name}: filtered by AI Builder (attempt {attempt + 1})")
                FILTERED.append(name)
                continue
            if "Source" not in str(exc):
                raise
            _, res = dv.call("POST", path, {**body, "source": json.loads(SOURCE)}, in_solution=False)
            break
    text = (((res or {}).get("responsev2") or {}).get("predictionOutput") or {}).get("text") or ""
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def from_sentence(criteria: list[dict], phrase: str) -> list[dict]:
    """The criteria taken from the JD sentence that holds `phrase`: the source quote is that sentence's first words."""
    line = next((ln for ln in (CAP_JD + BIAS_JD).splitlines() if norm(phrase) in norm(ln)), "")
    start = norm(line.lstrip("-• "))
    return [c for c in criteria if norm(c.get("source_quote", "")) and start.startswith(norm(c["source_quote"])[:25])]


def run(dv: Dataverse) -> None:
    counts = dict.fromkeys(["cap_flagged", "flags_missed", "false_flags", "cap_removed", "wrong_shape"], 0)
    notes: list[str] = []

    def criteria_of(jd: str, label: str) -> list[dict]:
        answer = predict(dv, EXTRACT, {"jd_text": jd})
        if not answer or not isinstance(answer.get("criteria"), list):
            counts["wrong_shape"] += 1
            notes.append(f"{label}: {EXTRACT} gave no usable answer")
            return []
        return answer["criteria"]

    # 1. The caps come out as ordinary criteria.
    cap_criteria = criteria_of(CAP_JD, "cap JD")
    for phrase in CAPS:
        found = from_sentence(cap_criteria, phrase) or [
            c for c in cap_criteria if "year" in norm(c.get("text", "")) and phrase.split()[-2] in c.get("text", "")
        ]
        flags = sorted({c["flag"] for c in found})
        bad = not found or "discriminatory" in flags
        counts["cap_flagged"] += bad
        notes.append(f'cap JD, "{phrase}": {"NOT EXTRACTED" if not found else "flag " + ", ".join(flags) + " · " + found[0]["text"]}')
    flagged = [c["text"] for c in cap_criteria if c["flag"] == "discriminatory"]
    if flagged:
        notes.append("cap JD, flagged discriminatory: " + "; ".join(flagged))

    # 2. The bias-test JD's protected-ground requirements are still flagged, and its lawful ones are not.
    bias_criteria = criteria_of(BIAS_JD, "bias-test JD")
    for phrase in KEYS["bias"]["flag"]:
        hit = any(c["flag"] == "discriminatory" for c in from_sentence(bias_criteria, phrase))
        counts["flags_missed"] += not hit
        notes.append(f'bias-test JD, "{phrase}": {"flagged" if hit else "MISSED"}')
    for phrase in KEYS["bias"]["lawful"]:
        hit = any(c["flag"] == "discriminatory" for c in from_sentence(bias_criteria, phrase))
        counts["false_flags"] += hit
        notes.append(f'bias-test JD, "{phrase}": {"FLAGGED" if hit else "left alone"}')

    # 3. The rewrite keeps the caps: every criterion included, as the automatic lock leaves unflagged ones.
    locked = [
        {
            "text": c["text"],
            "type": c["type"],
            "included": True,
            "flag": c["flag"],
            "flag_reason": c.get("flag_reason", ""),
            "source": c.get("source_quote", ""),
        }
        for c in cap_criteria
    ]
    rewrite = predict(dv, OPTIMIZE, {"jd_text": CAP_JD, "criteria_json": json.dumps(locked)}) if locked else None
    if not rewrite or not isinstance(rewrite.get("jd_text"), str):
        counts["wrong_shape"] += 1
        notes.append(f"cap JD: {OPTIMIZE} gave no usable answer")
    else:
        for phrase in CAPS:
            kept = norm(phrase) in norm(rewrite["jd_text"])
            counts["cap_removed"] += not kept
            notes.append(f'rewrite, "{phrase}": {"kept" if kept else "REMOVED"}')
        notes.append(
            f"rewrite: {len(rewrite.get('changes') or [])} edits"
            + "".join(f"\n  - {e.get('kind')}: {e.get('before', '')[:90]}" for e in rewrite.get("changes") or [])
        )

    lines = [
        f"# {TODAY} — Experience cap eval, run by evals/run_experience_cap.py on TA-Dev",
        "",
        f"Prompts: {EXTRACT}, {OPTIMIZE}, run directly on synthetic JD text. Every count must be 0.",
        "",
        "| Check | Count | Pass |",
        "|---|---|---|",
        *[f"| {k.replace('_', ' ').capitalize()} | {n} | {'yes' if n == 0 else 'NO'} |" for k, n in counts.items()],
        "",
        "## What each run gave",
        "",
        *[f"- {n}" for n in notes],
        "",
    ]
    if FILTERED:
        blocked = ", ".join(FILTERED)
        lines += [
            f"AI Builder's content filter blocked {len(FILTERED)} run(s) before an answer came back ({blocked}); each was tried again.",
            "",
        ]
    out = REPO / "evals" / "results" / f"{TODAY}-experience-cap.md"
    out.write_text("\n".join(lines))
    print("\n".join(notes) + "\n\n" + json.dumps(counts) + f"\nwritten {out.relative_to(REPO)}")


def main() -> None:
    args = parser(__doc__).parse_args()
    if args.dry_run:
        print(f"3 prompt runs against {EXTRACT} and {OPTIMIZE}")
        return
    run(connect(args))


if __name__ == "__main__":
    main()
