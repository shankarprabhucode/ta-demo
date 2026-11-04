"""Validate every JSON schema in schemas/ and every card template in cards/.

Run from the repo root: python scripts/validate_schemas.py
"""

import json
import re
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent
PAYLOAD_KEYS = {"cardId", "reqId", "artifact", "artifactId", "version", "action", "correlationId"}


def check_schemas() -> int:
    errors = 0
    for path in sorted((ROOT / "schemas").glob("*.json")):
        schema = json.loads(path.read_text())
        try:
            Draft202012Validator.check_schema(schema)
        except Exception as exc:  # noqa: BLE001
            print(f"schema invalid: {path.name}: {exc}")
            errors += 1
        if not re.search(r"\.v\d+\.json$", path.name) and path.name != "card-payload.json":
            print(f"schema name must carry a version: {path.name}")
            errors += 1
    return errors


def check_cards() -> int:
    errors = 0
    for path in sorted((ROOT / "cards").glob("*.json")):
        card = json.loads(path.read_text())
        if card.get("version") != "1.4":
            print(f"card must be schema 1.4: {path.name}")
            errors += 1
        for action in card.get("actions", []):
            if action["type"] == "Action.Submit" and "formId" in action.get("data", {}):
                # A form card (creates a record) rather than a decision card: its own versioned schema.
                if action["data"]["formId"] != path.stem:
                    print(f"{path.name}: formId must be {path.stem!r}")
                    errors += 1
                if not list((ROOT / "schemas").glob(f"{path.stem}.v*.json")):
                    print(f"{path.name}: form card needs schemas/{path.stem}.v<N>.json")
                    errors += 1
            elif action["type"] == "Action.Submit":
                data = action.get("data", {})
                missing = PAYLOAD_KEYS - set(data)
                if missing:
                    print(f"{path.name}: action {action['title']!r} missing {sorted(missing)}")
                    errors += 1
                if data.get("cardId") != path.stem:
                    print(f"{path.name}: cardId must be {path.stem!r}")
                    errors += 1
            elif action["type"] != "Action.OpenUrl":
                print(f"{path.name}: unsupported action {action['type']}")
                errors += 1
    return errors


if __name__ == "__main__":
    total = check_schemas() + check_cards()
    print("schemas and cards ok" if total == 0 else f"{total} problem(s)")
    sys.exit(1 if total else 0)
