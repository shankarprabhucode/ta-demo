"""The TA OS recruitment workflow as a two-page A4 PDF: a swimlane diagram, then what each step does.

Usage: python scripts/workflow_pdf.py docs/demo/ta-os-workflow.pdf
Writes the HTML next to the PDF's name and prints it with headless Chrome (Google Chrome must be installed).
"""

import subprocess
import sys
from pathlib import Path

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

LANES = ["AI AGENTS", "RECRUITER", "HIRING MANAGER", "INTERVIEWERS"]
CX = [113, 291, 469, 647]
BW, BH, STEP = 162, 62, 74  # box width and height, and the distance from one box's top to the next
BAND, GAP = 32, 14  # a stage band's height, and the space after it

EDGE, GRID, TINT = "#B9B9B2", "#E4E4E0", "#EFEFEC"
ACCENT, TEAMS, INK, QUIET = "#2B6CD0", "#D9581F", "#1A1A1A", "#5C5C5C"

# Per stage: (box, line, where, lane, a person acts, can be done in Teams)
STAGES = [
    (
        "1 · DEFINE THE ROLE",
        [
            ("Open requisition", "Attach the existing JD", "Teams form or TA OS", 1, True, True),
            ("Extract criteria", "From the JD, line by line", "Starts automatically", 0, False, False),
            ("Review and lock", "Edit or add criteria first", "Teams card or TA OS", 2, True, True),
            ("Optimize JD", "Only the edits the lock needs", "Started in TA OS", 0, False, False),
            ("Approve the JD", "Every edit listed", "In TA OS", 2, True, False),
            ("Research market", "Every figure checked", "Ask in Teams", 0, False, True),
            ("Acknowledge brief", "Advice only", "Teams card or TA OS", 1, True, True),
        ],
    ),
    (
        "2 · FIND CANDIDATES",
        [
            ("Collect resumes", "From Outlook folders", "Every few minutes", 0, False, False),
            ("Screen evidence", "Quotes per criterion", "Started in TA OS", 0, False, False),
            ("Own and move", "Recruiter, then Interview or Hold", "Teams card or TA OS", 1, True, True),
        ],
    ),
    (
        "3 · INTERVIEW AND DECIDE",
        [
            ("Build the kit", "Questions and probes", "Started in TA OS", 0, False, False),
            ("Publish the kit", "Edit, add or delete questions", "Teams card or TA OS", 2, True, True),
            ("Add interviewers", "Sends each one the kit", "In TA OS", 1, True, False),
            ("Rate on scorecard", "Before seeing others", "Teams card or TA OS", 3, True, True),
            ("Record outcome", "Proceed, Hold or Close", "Teams card or TA OS", 2, True, True),
        ],
    ),
]

TOP = 44  # room for the TA OS header


def t(x, y, s, size=13, weight=400, fill=INK, anchor="start"):
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}">{s}</text>'


def layout():
    """Each stage band's top, and each box (in order) with its top and lane."""
    y, bands, boxes = 112, [], []
    for name, items in STAGES:
        bands.append((y, name))
        y += BAND + GAP
        for item in items:
            boxes.append((y, item))
            y += STEP
        y += 2 * GAP
    return bands, boxes, y


def svg() -> str:
    bands, boxes, bottom = layout()
    height = bottom + TOP
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 {height}" width="760" height="{height}">',
        f'<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">'
        f'<path d="M0 0L10 5L0 10z" fill="{EDGE}"/></marker></defs>',
        t(24, 34, "TA OS", 26, 800),
        t(24 + 84, 34, "Recruitment workflow", 15, 400, QUIET),
        f'<line x1="24" y1="48" x2="736" y2="48" stroke="{INK}" stroke-width="1.5"/>',
        f'<g transform="translate(0 {TOP})">',
        t(24, 34, "The AI prepares each step; people make every decision", 15, 600),
        f'<rect x="24" y="48" width="14" height="14" rx="3" fill="{ACCENT}" fill-opacity="0.12" stroke="{ACCENT}" stroke-width="1.5"/>',
        t(46, 59, "A person decides or acts", 11.5, fill=QUIET),
        f'<rect x="210" y="48" width="14" height="14" rx="3" fill="none" stroke="{EDGE}" stroke-width="1.25"/>',
        t(232, 59, "An AI agent prepares the work", 11.5, fill=QUIET),
        t(420, 59, "Coloured line = can be done in Teams", 11.5, 600, TEAMS),
    ]
    for x in (202, 380, 558):
        out.append(f'<line x1="{x}" y1="80" x2="{x}" y2="{bottom - 2 * GAP}" stroke="{GRID}"/>')
    out.append(f'<line x1="24" y1="104" x2="736" y2="104" stroke="{EDGE}"/>')
    for x, name in zip(CX, LANES):
        out.append(t(x, 96, name, 11.5, 600, QUIET, "middle"))
    for y, name in bands:
        out.append(f'<rect x="24" y="{y}" width="712" height="{BAND}" rx="4" fill="{TINT}"/>')
        out.append(f'<rect x="24" y="{y}" width="4" height="{BAND}" fill="{INK}"/>')
        out.append(t(40, y + 21, name, 13, 700))
    band_tops = [y for y, _ in bands]
    # Arrows: straight down in one lane; otherwise down, across and down. One that crosses a stage band turns below it.
    for (y1, a), (y2, b) in zip(boxes, boxes[1:]):
        x1, x2 = CX[a[3]], CX[b[3]]
        start, end = y1 + BH, y2 - 2
        crossing = [top for top in band_tops if start < top < end]
        turn = crossing[0] + BAND + GAP / 2 if crossing else start + 6
        d = f"M{x1} {start}V{end}" if x1 == x2 else f"M{x1} {start}V{turn}H{x2}V{end}"
        out.append(f'<path d="{d}" fill="none" stroke="{EDGE}" stroke-width="1.25" marker-end="url(#a)"/>')
    for y, (name, line, where, lane, person, teams) in boxes:
        x = CX[lane]
        out.append(
            f'<rect x="{x - BW / 2}" y="{y}" width="{BW}" height="{BH}" rx="8" fill="{ACCENT if person else "white"}" '
            f'fill-opacity="{0.12 if person else 1}" stroke="{ACCENT if person else EDGE}" stroke-width="{1.5 if person else 1.25}"/>'
        )
        out.append(t(x, y + 20, name, 13, 600, anchor="middle"))
        out.append(t(x, y + 37, line, 11, fill=QUIET, anchor="middle"))
        out.append(t(x, y + 53, where, 11, 600 if teams else 400, TEAMS if teams else QUIET, "middle"))
    out.append("</g></svg>")
    return "\n".join(out)


# Page 2: each block in two or three lines, in the diagram's order. (stage, [(block, who and where, text)])
STEPS = [
    (
        "1 · DEFINE THE ROLE",
        [
            (
                "Open requisition",
                "Recruiter or hiring manager · Teams form or TA OS",
                "Create the requisition with its role title, level and location, and attach the existing job description, pasted "
                "or as a PDF, which TA OS keeps and shows as it came. It names one primary hiring manager and recruiter, who get "
                "its cards and reminders, plus an optional hiring team.",
            ),
            (
                "Extract criteria",
                "JD Optimization agent · starts automatically",
                "As soon as the JD is read, the AI pulls out must-have and nice-to-have criteria, each with a definition, an "
                "evidence rule and the JD sentence it came from, and flags vague, untestable or discriminatory ones.",
            ),
            (
                "Review and lock",
                "Hiring manager · Teams card or TA OS",
                "The hiring manager edits or adds criteria, switches off any that should not count (flagged ones start off), and "
                "locks them. Locked criteria are the yardstick for screening and interviews and are never edited; a change makes "
                "a new version.",
            ),
            (
                "Optimize JD",
                "JD Optimization agent · started in TA OS",
                "The AI rewrites the JD to match the lock with the fewest changes: it removes the sentence behind each criterion "
                "left out and rewrites flagged wording, and keeps everything else (details, salary, benefits, how to apply) word "
                "for word. Each edit is listed with the old wording, the new wording and why.",
            ),
            (
                "Approve the JD",
                "Hiring manager · TA OS",
                "The hiring manager reviews the listed edits and approves the new version, which becomes the posting text, or "
                "requests changes.",
            ),
            (
                "Research market",
                "Market Intelligence agent · ask the TA OS assistant in Teams",
                "The assistant searches the web for pay, talent availability and demand, using only role, level, location and "
                "criterion names. Every figure is checked against its source sentence and link; figures that fail are dropped, "
                "with the reason shown.",
            ),
            (
                "Acknowledge brief",
                "Recruiter · Teams card or TA OS",
                "The recruiter reads the market brief, findings with sources, dates and a confidence label, and acknowledges it. "
                "The brief is advice only and decides nothing about candidates.",
            ),
        ],
    ),
    (
        "2 · FIND CANDIDATES",
        [
            (
                "Collect resumes",
                "Intake · every few minutes from Outlook, or added in TA OS",
                "Recruiters choose folders in their own or a shared Outlook mailbox; TA OS reads new emails there and takes the "
                "resume. Each candidate gets a code (such as C-1018); emails it is unsure about wait in the TA OS Inbox, and on "
                "My day, for the recruiter.",
            ),
            (
                "Screen evidence",
                "Screening agent · Run matching in TA OS",
                "Personal details are removed from the resume first. For each locked must-have the AI answers Met, Partly met or "
                "Unclear with an exact resume quote, the quote is checked, and candidates are sorted into review groups. No "
                "scores, no rejections.",
            ),
            (
                "Own and move",
                "Recruiter · Teams card or TA OS",
                "Each candidate is given a recruiter from the hiring team, who moves them to Interview or Hold, always with a "
                "reason. The Candidates grid shows every candidate's next step; every move is recorded with who, when and why.",
            ),
        ],
    ),
    (
        "3 · INTERVIEW AND DECIDE",
        [
            (
                "Build the kit",
                "Interview Kit agent · started in TA OS",
                "The AI writes interview questions and a four-level rating guide for each criterion, and follow-up probes for each "
                "candidate's evidence gaps from screening.",
            ),
            (
                "Publish the kit",
                "Hiring manager · Teams card or TA OS",
                "The hiring manager edits, adds or deletes questions, then publishes the kit, so every interviewer works from the "
                "same questions and rating guide.",
            ),
            (
                "Add interviewers",
                "Recruiter · Candidates grid in TA OS",
                "For each candidate in Interview, the recruiter adds interviewers with a due date. That sends each of them the "
                "published kit on a Teams card and puts it on their My tasks and calendar.",
            ),
            (
                "Rate on scorecard",
                "Each interviewer · Teams card or TA OS",
                "Each interviewer rates every criterion on their own scorecard and notes the evidence they heard. Ratings are "
                "never totalled or ranked, and each interviewer submits before seeing anyone else's.",
            ),
            (
                "Record outcome",
                "Hiring manager · Teams card or TA OS",
                "With every scorecard in and shown side by side, the hiring manager records Proceed, Hold or Close, with a reason. "
                "Candidate names stay hidden behind codes until this outcome is recorded.",
            ),
        ],
    ),
]


def describe() -> str:
    parts = ['<section class="p2"><div class="head"><b>TA OS</b> <span>Recruitment workflow · what each step does</span></div>']
    for stage, items in STEPS:
        parts.append(f"<h2>{stage}</h2>")
        for name, who, text in items:
            parts.append(f'<div class="step"><div class="name">{name} <span class="who">{who}</span></div><p>{text}</p></div>')
    parts.append(
        '<p class="foot">People make every decision; the AI prepares the work. Every decision is logged with who made it, and '
        "every artifact (JD, criteria, brief, kit) is a numbered version. Each person's day starts on <b>My day</b>: today's "
        "interviews from Outlook, the applications to review, and <b>My tasks</b>, the decisions, scorecards and personal tasks "
        "waiting on them, with what is pending with the rest of the hiring team. Each morning a Teams reminder goes to whoever "
        "a decision is waiting on.</p></section>"
    )
    return "".join(parts)


def page() -> str:
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
@page {{ size: 210mm 297mm; margin: 12mm; }}
body {{ margin: 0; font-family: -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; color: {INK}; }}
svg {{ width: 100%; height: auto; max-height: 271mm; display: block; margin: 0 auto; }}
.p2 {{ break-before: page; padding: 0 6mm; }}
.head {{ font-size: 26px; border-bottom: 1.5px solid {INK}; padding-bottom: 8px; margin-bottom: 6px; }}
.head b {{ font-weight: 800; }} .head span {{ font-size: 15px; color: {QUIET}; margin-left: 6px; }}
h2 {{ font-size: 12px; font-weight: 700; background: {TINT}; border-left: 4px solid {INK}; padding: 5px 10px; margin: 11px 0 5px; }}
.step {{ margin: 0 0 5px; padding-left: 14px; }}
.name {{ font-size: 12px; font-weight: 700; }}
.who {{ font-weight: 400; color: {TEAMS}; font-size: 10.5px; margin-left: 6px; }}
.step p {{ margin: 1px 0 0; font-size: 10.5px; line-height: 1.4; color: #333; }}
.foot {{ margin-top: 10px; font-size: 10.5px; line-height: 1.4; color: {QUIET}; border-top: 1px solid {GRID}; padding-top: 7px; }}
</style></head><body>{svg()}{describe()}</body></html>"""


def main() -> None:
    pdf = Path(sys.argv[1]).resolve()
    html = pdf.with_suffix(".html")
    html.write_text(page())
    subprocess.run(
        [CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={pdf}", html.as_uri()],
        check=True,
        capture_output=True,
    )
    html.unlink()
    print(f"written {pdf}")


if __name__ == "__main__":
    main()
