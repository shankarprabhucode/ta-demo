"""Fail when the solution checker report has a Critical or High finding.

Usage: python scripts/checker_gate.py <directory with the checker's .sarif files>
Medium and Low are listed but pass: the button flows' "possible trigger loop" warnings are expected, since each flow
writes back to the row it fires on and its column filter and Requested action check stop the loop.
"""

from __future__ import annotations

import collections
import json
import sys
import zipfile
from pathlib import Path

BLOCKING = {"Critical", "High"}


def main() -> int:
    root = Path(sys.argv[1])
    for archive in root.glob("*.zip"):
        with zipfile.ZipFile(archive) as z:
            z.extractall(root)
    counts: collections.Counter[tuple[str, str]] = collections.Counter()
    for sarif in root.glob("*.sarif"):
        for run in json.loads(sarif.read_text())["runs"]:
            for result in run["results"]:
                counts[(result["properties"]["severity"], result["ruleId"])] += 1
    for (severity, rule), n in sorted(counts.items()):
        print(f"{severity:8} {n:3}  {rule}")
    blocking = sum(n for (severity, _), n in counts.items() if severity in BLOCKING)
    print(f"{blocking} critical or high finding(s)")
    return 1 if blocking else 0


if __name__ == "__main__":
    sys.exit(main())
