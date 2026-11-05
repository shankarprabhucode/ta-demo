"""Copy a demo pack out of the synthetic output: one folder per role with its JD, four resumes and a README.

The resumes are picked so each role shows every queue (Strong evidence, Mixed, Unclear). The expected queue is worked
out from the designed profile in the manifest with the kernel's rule on must-haves: any absent is Unclear, else any
partly met is Mixed, else Strong evidence.

Usage: python evals/synthetic/demo_pack.py --src evals/synthetic/output --out docs/demo/demo-pack
"""

from __future__ import annotations

import argparse
import json
import shutil
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Role:
    folder: str
    jd_code: str
    title: str  # Role title to type: the market data is looked up by exactly this and the level
    level: str
    location: str
    must_haves: dict[str, str]  # designed-profile key -> short name
    candidates: tuple[str, ...]


ROLES = [
    Role(
        "1 - AWS Connect Engineer",
        "REQ-0003",
        "AWS Connect Engineer",
        "Senior",
        "Toronto",
        {"connect_flows": "contact flows", "lambda": "Lambda", "aws_iac": "infrastructure as code", "cti": "CTI with a CRM"},
        ("C-0013", "C-0015", "C-0016", "C-0017"),
    ),
    Role(
        "2 - Senior data engineer",
        "REQ-0001",
        "Senior data engineer",
        "Senior",
        "Toronto",
        {"spark": "Spark", "sql_modeling": "dimensional modelling and dbt", "cloud": "cloud with IaC", "python": "Python"},
        ("C-0001", "C-0004", "C-0005", "C-0006"),
    ),
    Role(
        "3 - Product manager",
        "REQ-0002",
        "Product manager",
        "Mid",
        "London",
        {"discovery": "customer discovery", "roadmap": "roadmap", "metrics": "product metrics"},
        ("C-0009", "C-0010", "C-0011", "C-0012"),
    ),
]


def expected(profile: dict[str, str], must_haves: dict[str, str]) -> tuple[str, str]:
    absent = [name for key, name in must_haves.items() if profile.get(key, "absent") == "absent"]
    partly = [name for key, name in must_haves.items() if profile.get(key) == "partly"]
    if absent:
        return "Unclear", "no " + ", no ".join(absent)
    if partly:
        return "Mixed", ", ".join(partly) + " partly"
    return "Strong evidence", "all must-haves met"


def readme(role: Role, jd_file: str, rows: list[tuple[str, str, str]]) -> str:
    lines = [
        f"# {role.title}",
        "",
        "Synthetic: invented people, example.com emails, fictional phone numbers, a company that does not exist.",
        "",
        "## Create the requisition",
        "",
        f"- Role title: `{role.title}`",
        f"- Level: `{role.level}`",
        f"- Location: `{role.location}`",
        "",
        "Type the role title and level exactly: the market brief looks up its data by those two values.",
        "",
        f"Then add a JD version and paste the text of `{jd_file}` into Text. Extract criteria starts by itself; the",
        "criteria card leaves the flagged lines out of the lock.",
        "",
        "## Resumes",
        "",
        "Add a candidate on the requisition for each, open its Resume tab > New Resume, Save, then upload the PDF to",
        "Original file: parsing starts by itself. When every resume is parsed, Run matching on the requisition.",
        "",
        "| Resume | Expected queue | Why |",
        "|---|---|---|",
    ]
    lines += [f"| {code}.pdf | {queue} | {why} |" for code, queue, why in rows]
    lines += ["", "The AI reads the resumes, so a run can differ by a criterion; the kernel's quote check and triage are exact.", ""]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--src", type=Path, default=Path("evals/synthetic/output"))
    parser.add_argument("--out", type=Path, default=Path("docs/demo/demo-pack"))
    args = parser.parse_args()

    manifest = json.loads((args.src / "manifest.json").read_text())
    profiles = {r["candidate_code"]: r for r in manifest["resumes"]}
    if args.out.exists():
        shutil.rmtree(args.out)
    for role in ROLES:
        folder = args.out / role.folder
        folder.mkdir(parents=True)
        jd = next((args.src / "jds").glob(f"{role.jd_code}-*.md"))
        shutil.copy(jd, folder / jd.name)
        rows = []
        for code in role.candidates:
            entry = profiles[code]
            assert entry["jd_code"] == role.jd_code, f"{code} belongs to {entry['jd_code']}, not {role.jd_code}"
            shutil.copy(args.src / "resumes" / f"{code}.pdf", folder / f"{code}.pdf")
            rows.append((code, *expected(entry["designed_profile"], role.must_haves)))
        (folder / "README.md").write_text(readme(role, jd.name, rows))
        print(f"{role.folder}: {jd.name} + {len(rows)} resumes")


if __name__ == "__main__":
    main()
