"""Step 1: publisher, solution and the global choices.

Source of truth: dv.CHOICES (data-model/naming.md). Safe to rerun: existing items are skipped.
Usage: python provision/01_choices.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

from dv import CHOICE_BASE, CHOICES, PUBLISHER, SOLUTION, Dataverse, label, logical, run_step


def ensure_publisher_and_solution(dv: Dataverse) -> None:
    row = dv.first(f"publishers?$select=publisherid&$filter=uniquename eq '{PUBLISHER['uniquename']}'")
    if row:
        publisher_id = row["publisherid"]
        print("publisher exists")
    else:
        publisher_id = dv.create("publishers", PUBLISHER)
        print("publisher created")
    if dv.first(f"solutions?$select=solutionid&$filter=uniquename eq '{SOLUTION['uniquename']}'"):
        print("solution exists")
    else:
        dv.create("solutions", {**SOLUTION, "publisherid@odata.bind": f"/publishers({publisher_id})"})
        print("solution created")


def ensure_choices(dv: Dataverse) -> dict[str, str]:
    """Create missing global choices; add missing values to existing ones. Returns display name -> MetadataId."""
    ids: dict[str, str] = {}
    for display, items in CHOICES.items():
        name = logical(display)
        existing = dv.get(f"GlobalOptionSetDefinitions(Name='{name}')")
        if existing:
            ids[display] = existing["MetadataId"]
            present = {o["Value"] for o in existing.get("Options", [])}
            for i, item in enumerate(items):
                if CHOICE_BASE + i not in present:
                    dv.call("POST", "InsertOptionValue", {"OptionSetName": name, "Value": CHOICE_BASE + i, "Label": label(item)})
                    print(f"  value added   {display}: {item}")
            print(f"choice exists   {display}")
            continue
        body = {
            "@odata.type": "Microsoft.Dynamics.CRM.OptionSetMetadata",
            "Name": name,
            "DisplayName": label(display),
            "IsGlobal": True,
            "OptionSetType": "Picklist",
            "Options": [{"Value": CHOICE_BASE + i, "Label": label(item)} for i, item in enumerate(items)],
        }
        dv.call("POST", "GlobalOptionSetDefinitions", body)
        ids[display] = dv.get(f"GlobalOptionSetDefinitions(Name='{name}')?$select=MetadataId")["MetadataId"]
        print(f"choice created  {display} ({len(items)} values from {CHOICE_BASE})")
    return ids


def run(dv: Dataverse) -> None:
    ensure_publisher_and_solution(dv)
    ensure_choices(dv)


def plan() -> None:
    print(f"publisher {PUBLISHER['uniquename']}, solution {SOLUTION['uniquename']}, {len(CHOICES)} global choices:")
    for display, items in CHOICES.items():
        print(f"  {display}: {', '.join(items)}")


if __name__ == "__main__":
    run_step(run, __doc__, plan)
