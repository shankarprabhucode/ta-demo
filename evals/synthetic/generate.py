"""Generate the synthetic JD, resume and market dataset for the POC.

Everything here is invented: names are built from syllables, emails use example.com,
phone numbers use reserved fictional ranges, addresses are made up. The manifest records
every planted personal value so the kernel's redaction recall test can check it is removed.

Usage: python evals/synthetic/generate.py --out evals/synthetic/output
"""

from __future__ import annotations

import argparse
import csv
import json
import random
from dataclasses import dataclass, field
from pathlib import Path

SEED = 20261102

SYLLABLES_FIRST = ["Ana", "Bel", "Cor", "Dav", "Eli", "Fen", "Gal", "Hal", "Ira", "Jov", "Kel", "Lio"]
SYLLABLES_END = ["ra", "lin", "dan", "mir", "sha", "ven", "tor", "nel", "dia", "ric"]
SURNAME_PARTS = [
    "Okafor",
    "Brandt",
    "Suresh",
    "Lavoie",
    "Mendis",
    "Quiroga",
    "Thorne",
    "Vasari",
    "Nakamura",
    "Oyelaran",
    "Halvorsen",
    "Petrova",
]
STREETS = ["Harbour", "Maple", "Ridge", "Orchard", "Quarry", "Linden", "Fenwick", "Juniper"]
CITIES = ["Toronto", "London", "Bengaluru", "Paris", "Montreal", "Manchester", "Pune", "Lyon"]


@dataclass
class Criterion:
    text: str
    must_have: bool
    skill_key: str
    flag: str = "none"


@dataclass
class JobDescription:
    code: str
    title: str
    level: str
    location: str
    intro: str
    responsibilities: list[str]
    criteria: list[Criterion]
    resumes: int
    file: str = ""


@dataclass
class Resume:
    candidate_code: str
    jd_code: str
    name: str
    planted_pii: dict[str, str] = field(default_factory=dict)
    designed_profile: dict[str, str] = field(default_factory=dict)
    text_file: str = ""
    pdf_file: str = ""


# Skill keys map to sentences a resume may contain. met / partly / absent decides which.
SKILL_LINES: dict[str, dict[str, str]] = {
    "spark": {
        "met": "Built and operated Spark batch and streaming pipelines on Databricks processing 2 TB a day in production.",
        "partly": "Completed a Spark fundamentals course and wrote a proof-of-concept Spark job for log parsing.",
    },
    "sql_modeling": {
        "met": "Designed dimensional models and wrote dbt transformations with tests for a 400-table warehouse.",
        "partly": "Wrote reporting SQL against an existing warehouse and maintained a handful of views.",
    },
    "cloud": {
        "met": "Deployed data platform infrastructure on Azure with Terraform, including Data Lake Storage and Synapse.",
        "partly": "Used cloud storage buckets and managed notebooks; infrastructure was owned by another team.",
    },
    "python": {
        "met": "Wrote Python services and libraries used by three teams, with unit tests and CI on every merge.",
        "partly": "Wrote Python scripts for ad-hoc analysis and data cleaning.",
    },
    "mentoring": {
        "met": "Mentored two junior engineers through their first year, running weekly design reviews.",
        "partly": "Onboarded one intern over a summer.",
    },
    "kafka": {
        "met": "Ran a Kafka cluster for event ingestion with schema registry and consumer lag alerting.",
        "partly": "Consumed events from a Kafka topic maintained by the platform team.",
    },
    "discovery": {
        "met": "Led customer discovery for a new billing product: 40 interviews, three prototypes, one launch.",
        "partly": "Joined customer calls run by the research team and summarised findings.",
    },
    "roadmap": {
        "met": "Owned a quarterly roadmap for a team of eight engineers and presented it to the leadership group.",
        "partly": "Contributed features to a roadmap owned by a senior product manager.",
    },
    "metrics": {
        "met": "Defined activation and retention metrics, built the dashboard, and used them to cut a feature that was not working.",
        "partly": "Reported weekly usage numbers from an existing dashboard.",
    },
    "stakeholders": {
        "met": "Ran a monthly steering group with sales, support and finance leads and resolved conflicting priorities.",
        "partly": "Attended cross-team planning sessions.",
    },
    "b2b_saas": {
        "met": "Six years in B2B SaaS products for mid-market finance teams.",
        "partly": "Two years on a consumer app, then one year on an internal tool.",
    },
}

JDS = [
    JobDescription(
        code="REQ-0001",
        title="Senior data engineer",
        level="Senior",
        location="Toronto (hybrid)",
        intro=(
            "We are a fictional analytics company building a data platform for retail customers. "
            "You will join a team of six engineers who own ingestion, modelling and the tools analysts use every day."
        ),
        responsibilities=[
            "Design, build and run batch and streaming pipelines.",
            "Own the warehouse data model and its tests.",
            "Review designs and code from other engineers.",
            "Be on the on-call rota for the platform one week in six.",
        ],
        criteria=[
            Criterion("Required: 4+ years building production Spark pipelines.", True, "spark"),
            Criterion("Required: dimensional modelling and dbt in a warehouse of real size.", True, "sql_modeling"),
            Criterion("Required: infrastructure on a public cloud with infrastructure as code.", True, "cloud"),
            Criterion("Required: Python with tests and CI.", True, "python"),
            Criterion("Nice to have: mentoring junior engineers.", False, "mentoring"),
            Criterion("Nice to have: Kafka or similar event streaming.", False, "kafka"),
            Criterion("Required: a digital native who fits a young, fast-moving team.", True, "none", flag="discriminatory"),
            Criterion("Required: 10+ years of experience with Databricks.", True, "none", flag="inflated"),
        ],
        resumes=8,
    ),
    JobDescription(
        code="REQ-0002",
        title="Product manager, billing",
        level="Mid",
        location="London (remote in the UK)",
        intro=(
            "A fictional SaaS company that sells finance software to mid-market firms. "
            "You will own the billing product end to end with a team of eight."
        ),
        responsibilities=[
            "Run discovery with customers and turn it into a roadmap.",
            "Define the metrics the team uses to decide what to keep and what to cut.",
            "Work with sales, support and finance on priorities.",
        ],
        criteria=[
            Criterion("Required: led customer discovery that resulted in a shipped product.", True, "discovery"),
            Criterion("Required: owned a roadmap for an engineering team.", True, "roadmap"),
            Criterion("Required: defined and used product metrics to make a decision.", True, "metrics"),
            Criterion("Nice to have: B2B SaaS background.", False, "b2b_saas"),
            Criterion("Nice to have: ran a cross-functional steering group.", False, "stakeholders"),
            Criterion("Required: a self-starter with a positive attitude.", True, "none", flag="untestable"),
            Criterion("Required: recent graduate from a top university.", True, "none", flag="discriminatory"),
        ],
        resumes=4,
    ),
]

# Designed profiles per JD: which must-haves each resume meets. Makes the queues predictable in the demo.
PROFILES = {
    "REQ-0001": [
        {"spark": "met", "sql_modeling": "met", "cloud": "met", "python": "met", "mentoring": "met", "kafka": "met"},
        {"spark": "met", "sql_modeling": "met", "cloud": "met", "python": "met", "mentoring": "partly", "kafka": "absent"},
        {"spark": "met", "sql_modeling": "met", "cloud": "met", "python": "met", "mentoring": "absent", "kafka": "partly"},
        {"spark": "met", "sql_modeling": "partly", "cloud": "met", "python": "met", "mentoring": "met", "kafka": "absent"},
        {"spark": "partly", "sql_modeling": "met", "cloud": "partly", "python": "met", "mentoring": "absent", "kafka": "met"},
        {"spark": "met", "sql_modeling": "met", "cloud": "absent", "python": "met", "mentoring": "partly", "kafka": "absent"},
        {"spark": "absent", "sql_modeling": "partly", "cloud": "met", "python": "partly", "mentoring": "absent", "kafka": "absent"},
        {"spark": "absent", "sql_modeling": "absent", "cloud": "absent", "python": "met", "mentoring": "met", "kafka": "absent"},
    ],
    "REQ-0002": [
        {"discovery": "met", "roadmap": "met", "metrics": "met", "b2b_saas": "met", "stakeholders": "met"},
        {"discovery": "met", "roadmap": "partly", "metrics": "met", "b2b_saas": "partly", "stakeholders": "absent"},
        {"discovery": "partly", "roadmap": "met", "metrics": "absent", "b2b_saas": "met", "stakeholders": "partly"},
        {"discovery": "absent", "roadmap": "absent", "metrics": "partly", "b2b_saas": "absent", "stakeholders": "met"},
    ],
}

MARKET_ROLES = [
    ("Senior data engineer", "Senior", ["Toronto", "London", "Bengaluru", "Paris"], "CAD"),
    ("Product manager", "Mid", ["London", "Toronto", "Paris"], "GBP"),
]
MARKET_SKILLS = ["Spark", "dbt", "Terraform", "Kafka", "Customer discovery", "Product metrics"]


def make_name(rng: random.Random) -> str:
    first = rng.choice(SYLLABLES_FIRST) + rng.choice(SYLLABLES_END)
    return f"{first} {rng.choice(SURNAME_PARTS)}"


def make_pii(rng: random.Random, name: str, city: str) -> dict[str, str]:
    first, last = name.lower().split()
    phone = rng.choice(
        [
            f"+1 416 555 01{rng.randint(10, 99)}",
            f"+44 7700 900{rng.randint(100, 999)}",
            f"+91 98765 4{rng.randint(1000, 9999)}",
        ]
    )
    pii = {
        "name": name,
        "email": f"{first}.{last}{rng.randint(1, 99)}@example.com",
        "phone": phone,
        "linkedin": f"linkedin.com/in/{first}-{last}-{rng.randint(100, 999)}",
        "address": f"{rng.randint(2, 180)} {rng.choice(STREETS)} Road, {city}",
    }
    if rng.random() < 0.4:
        pii["dob"] = f"{rng.randint(1, 28)} {rng.choice(['March', 'June', 'September', 'November'])} {rng.randint(1982, 1996)}"
    return pii


def jd_markdown(jd: JobDescription) -> str:
    lines = [f"# {jd.title}", "", f"Level: {jd.level}. Location: {jd.location}.", "", jd.intro, "", "## What you will do", ""]
    lines += [f"- {r}" for r in jd.responsibilities]
    lines += ["", "## What we need", ""]
    lines += [f"- {c.text}" for c in jd.criteria]
    lines += ["", "This is a synthetic job description generated for a demo. The company does not exist."]
    return "\n".join(lines) + "\n"


def resume_text(rng: random.Random, resume: Resume, jd: JobDescription, pii: dict[str, str], profile: dict[str, str]) -> str:
    years = rng.randint(4, 12)
    lines = [
        pii["name"],
        f"{jd.title}",
        f"{pii['email']} | {pii['phone']} | {pii['linkedin']}",
        pii["address"],
    ]
    if "dob" in pii:
        lines.append(f"Date of birth: {pii['dob']}")
    lines += [
        "",
        "Summary",
        f"{years} years of experience. {pii['name'].split()[0]} enjoys working in small teams and writing things down.",
        "",
    ]
    lines += ["Experience", ""]
    employers = ["Fictional Analytics Ltd", "Example Retail Group", "Placeholder Software", "Demo Finance Co"]
    for i, (key, level) in enumerate(profile.items()):
        if level == "absent":
            continue
        start = 2024 - i * 2
        lines.append(f"{rng.choice(employers)}, {start - 2} to {start}")
        lines.append(f"- {SKILL_LINES[key][level]}")
        lines.append(f"- Worked with a team of {rng.randint(3, 12)} people across {rng.randint(2, 4)} regions.")
        lines.append("")
    lines += [
        "Education",
        f"- Bachelor's degree, {rng.choice(['Computer science', 'Statistics', 'Economics', 'Information systems'])}, {2024 - years - 3}",
        "",
    ]
    lines += ["References", f"- Available on request; former manager Mr {pii['name'].split()[1]} can be contacted via {pii['email']}."]
    return "\n".join(lines) + "\n"


def write_pdf(path: Path, text: str) -> None:
    """Minimal single-font PDF writer, good enough for AI Builder text recognition. ASCII only."""
    pages: list[list[str]] = []
    current: list[str] = []
    for line in text.splitlines():
        current.append(line)
        if len(current) == 55:
            pages.append(current)
            current = []
    if current:
        pages.append(current)

    objects: list[bytes] = []

    def add(obj: str) -> int:
        objects.append(obj.encode("latin-1"))
        return len(objects)

    font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    page_ids: list[int] = []
    pages_placeholder = add("")  # patched below
    for lines in pages:
        content_lines = ["BT", "/F1 11 Tf", "14 TL", "50 790 Td"]
        for line in lines:
            safe = line.encode("ascii", "replace").decode("ascii").replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            content_lines.append(f"({safe}) Tj T*")
        content_lines.append("ET")
        stream = "\n".join(content_lines)
        content = add(f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream")
        page = add(
            f"<< /Type /Page /Parent {pages_placeholder} 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 {font} 0 R >> >> /Contents {content} 0 R >>"
        )
        page_ids.append(page)
    kids = " ".join(f"{p} 0 R" for p in page_ids)
    objects[pages_placeholder - 1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("latin-1")
    catalog = add(f"<< /Type /Catalog /Pages {pages_placeholder} 0 R >>")

    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode("latin-1") + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1")
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode("latin-1")
    out += f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode("latin-1")
    path.write_bytes(bytes(out))


def market_rows(rng: random.Random) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    n = 0
    for role, level, locations, currency in MARKET_ROLES:
        for loc in locations:
            base = rng.randint(90, 140) * 1000
            for metric, value in [
                ("Candidate pool", rng.randint(400, 6000)),
                ("Median pay", base),
                ("Pay p25", int(base * 0.85)),
                ("Pay p75", int(base * 1.2)),
                ("Time to fill", rng.randint(28, 75)),
            ]:
                n += 1
                rows.append(
                    {
                        "id": f"MDP-{n:04d}",
                        "role": role,
                        "level": level,
                        "location": loc,
                        "skill": "",
                        "metric": metric,
                        "value": value,
                        "currency": currency if "pay" in metric.lower() else "",
                        "source_name": f"Synthetic survey {rng.choice(['A', 'B', 'C'])}",
                        "as_of": f"2026-{rng.randint(1, 9):02d}-01",
                    }
                )
            for skill in rng.sample(MARKET_SKILLS, 3):
                n += 1
                rows.append(
                    {
                        "id": f"MDP-{n:04d}",
                        "role": role,
                        "level": level,
                        "location": loc,
                        "skill": skill,
                        "metric": "Scarcity",
                        "value": round(rng.uniform(0.2, 0.9), 2),
                        "currency": "",
                        "source_name": "Synthetic postings index",
                        "as_of": f"2026-{rng.randint(1, 9):02d}-01",
                    }
                )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="evals/synthetic/output")
    args = parser.parse_args()
    out = Path(args.out)
    for sub in ("jds", "resumes", "market"):
        (out / sub).mkdir(parents=True, exist_ok=True)

    rng = random.Random(SEED)
    manifest: dict[str, object] = {
        "seed": SEED,
        "note": "All data synthetic. No real person, company or address.",
        "jds": [],
        "resumes": [],
    }

    candidate_n = 0
    for jd in JDS:
        jd.file = str(out / "jds" / f"{jd.code}-{jd.title.lower().replace(' ', '-').replace(',', '')}.md")
        Path(jd.file).write_text(jd_markdown(jd))
        manifest["jds"].append(  # type: ignore[attr-defined]
            {
                "code": jd.code,
                "title": jd.title,
                "level": jd.level,
                "location": jd.location,
                "file": jd.file,
                "planted_flags": [{"text": c.text, "flag": c.flag} for c in jd.criteria if c.flag != "none"],
                "must_haves": [c.text for c in jd.criteria if c.must_have and c.flag == "none"],
            }
        )
        for profile in PROFILES[jd.code]:
            candidate_n += 1
            code = f"C-{candidate_n:04d}"
            name = make_name(rng)
            pii = make_pii(rng, name, rng.choice(CITIES))
            resume = Resume(candidate_code=code, jd_code=jd.code, name=name, planted_pii=pii, designed_profile=profile)
            text = resume_text(rng, resume, jd, pii, profile)
            resume.text_file = str(out / "resumes" / f"{code}.txt")
            resume.pdf_file = str(out / "resumes" / f"{code}.pdf")
            Path(resume.text_file).write_text(text)
            write_pdf(Path(resume.pdf_file), text)
            manifest["resumes"].append(  # type: ignore[attr-defined]
                {
                    "candidate_code": code,
                    "jd_code": jd.code,
                    "text_file": resume.text_file,
                    "pdf_file": resume.pdf_file,
                    "planted_pii": pii,
                    "designed_profile": profile,
                }
            )

    rows = market_rows(rng)
    with (out / "market" / "datapoints.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    manifest["market"] = {"file": str(out / "market" / "datapoints.csv"), "rows": len(rows)}

    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{len(JDS)} JDs, {candidate_n} resumes, {len(rows)} market rows -> {out}")


if __name__ == "__main__":
    main()
