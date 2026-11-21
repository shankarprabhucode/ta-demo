"""Build the whole TA OS environment: sign in once, run every step in order, report what is left to do by hand.

Usage:
    python provision/build_env.py --env-url https://<org>.crm.dynamics.com
    python provision/build_env.py --env-url ... --account you@tenant.onmicrosoft.com
    python provision/build_env.py --env-url ... --from 4        # start at step 4 (order: 0-6, 9, 7, 10, 11, 12, 8)
    python provision/build_env.py --env-url ... --only 5,8      # just these steps

A step that needs something made by hand first (the app, the first prompt, the template flow) is skipped with the
instructions printed; the run continues with the later steps that do not depend on it, and the summary at the end
lists what to do before rerunning. Every step is safe to rerun.
"""

from __future__ import annotations

import importlib.util
import os
import sys
from pathlib import Path

from dv import Dataverse, StepSkipped, connect, parser

HERE = Path(__file__).resolve().parent

STEPS = [
    (0, "00_preflight.py", "pre-flight checks (changes nothing)"),
    (1, "01_choices.py", "publisher, solution, global choices"),
    (2, "02_tables.py", "tables, columns, relationships"),
    (3, "03_views_forms.py", "views and forms"),
    (4, "04_app.py", "model-driven app navigation"),
    (6, "06_prompts.py", "AI Builder prompts"),
    # The kernel runs before every flow: Power Automate refuses to save a flow that calls a Custom API that is missing.
    (9, "09_kernel.py", "kernel plugin and Custom APIs (needs the .NET SDK)"),
    (7, "07_flows.py", "button flows and the Dataverse connection reference"),
    (10, "10_agent.py", "agent tools (Copilot Studio flows)"),
    (11, "11_cards.py", "decision card flows and the Teams connection reference"),
    (12, "12_inbox.py", "Inbox intake flows and the Outlook connection reference"),
    (8, "08_demo_data.py", "demo requisition, JD v1, candidates, resumes"),
    (13, "13_solution.py", "solution contents for export: the agent in, this environment's values out"),
]


FLOW_STEPS = {7, 10, 11, 12}  # steps that update flows, which turns them off and on again


def load(file: str):
    spec = importlib.util.spec_from_file_location(file[:-3], HERE / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--from", dest="start", type=int, default=0, help="First step to run (default 0, the pre-flight)")
    p.add_argument("--only", help="Comma-separated step numbers to run")
    p.add_argument("--demo-state", action="store_true", help="Step 8 also brings the demo requisition to 'ready to present'")
    args = p.parse_args()
    if args.demo_state:
        os.environ["TA_DEMO_STATE"] = "1"
    only = {int(x) for x in args.only.split(",")} if args.only else None
    order = [n for n, _, _ in STEPS]
    first = order.index(args.start) if args.start in order else 0
    selected = [s for s in STEPS[first:] if only is None or s[0] in only]
    print("steps: " + ", ".join(f"{n} {what}" for n, _, what in selected))
    if args.dry_run:
        return

    dv: Dataverse = connect(args)
    results: list[tuple[int, str, str]] = []
    flows_blocked = ""
    for number, file, what in selected:
        print(f"\n=== step {number}: {what} ({file})")
        if number == 8 and flows_blocked and os.environ.get("TA_DEMO_STATE") == "1":
            # --demo-state clicks the AI buttons, whose flows the policy keeps off: seed the data only.
            os.environ["TA_DEMO_STATE"] = "0"
            print("NOTE: --demo-state skipped (flows are off under the connector policy); seeding the demo data only")
        if number in FLOW_STEPS and flows_blocked:
            # Updating a flow turns it off first; under the connector policy it could not be turned on again.
            print(f"SKIPPED: {flows_blocked}")
            results.append((number, what, f"skipped: {flows_blocked}"))
            continue
        try:
            module = load(file)
            module.run(dv)
            results.append((number, what, "done"))
            if number == 0 and module.blocks_flows():
                flows_blocked = (
                    "the pre-flight found the environment in an environment group (connector policy); fix that ACTION, then rerun --from 9"
                )
        except StepSkipped as exc:
            print(f"SKIPPED: {exc}")
            results.append((number, what, f"skipped: {exc}"))
        except RuntimeError as exc:
            print(f"FAILED: {exc}")
            results.append((number, what, f"failed: {exc}"))
            break

    print("\n=== summary")
    for number, what, status in results:
        print(f"  {number} {what}: {status}")
    todo = [r for r in results if not r[2].startswith("done")]
    print("\nstill by hand: " + ("nothing" if not todo else "see the skipped steps above, then rerun with --from <step>"))
    print("always by hand, once per environment: see docs/build/00-new-environment.md (connections, connector policy, credits, the agent).")
    sys.exit(1 if any(r[2].startswith("failed") for r in results) else 0)


if __name__ == "__main__":
    main()
