"""Build dist/ta-os-deploy-kit.zip: everything a deploy needs on a laptop without the repo, git or make.

  python scripts/deploy_kit.py          (make deploy-kit)

The kit keeps the repo's paths, so scripts/deploy.py runs unchanged inside it:
  deploy.cmd / deploy.sh                one command: deploy.cmd <environment url> <your account> [check]
  README.txt                            the runbook (docs/build/10-deploy-on-a-laptop.md)
  dist/TAOS_managed.zip                 the release (make release first)
  scripts/deploy.py, provision/dv.py    the deploy and its Dataverse sign-in (Python standard library only; no pac)
  deploy/settings.template.json         connections and the app link, filled in by the deploy
  solutions/.../power.config.json       the code app's id in the release
  docs/build/09-*.md                    the deploy guide and the platform team's checklist
  docs/demo/                            the demo script and the synthetic demo pack (JDs and resumes)
"""

from __future__ import annotations

import sys
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
OUT = REPO / "dist" / "ta-os-deploy-kit.zip"
RELEASE = REPO / "dist" / "TAOS_managed.zip"

FILES = [
    "scripts/deploy.py",
    "provision/dv.py",
    "deploy/settings.template.json",
    "docs/build/09-deploy.md",
    "docs/build/09-environment-checklist.md",
    "docs/build/10-deploy-on-a-laptop.md",
    "docs/demo/script.md",
    "docs/demo/sample-data.md",
]
TREES = ["docs/demo/demo-pack"]

DEPLOY_CMD = r"""@echo off
rem TA OS deploy: deploy.cmd <environment url> <your account> [check] [sample]
setlocal
set PYTHONIOENCODING=utf-8
if "%~2"=="" (
  echo Usage: deploy.cmd https://yourorg.crm.dynamics.com you@company.com [check] [sample]
  echo   check   skip the import: turn the flows on and run the checks
  echo   sample  market briefs on sample data, where the assistant cannot search the web
  exit /b 1
)
set EXTRA=
if /i "%~3"=="check" set EXTRA=%EXTRA% --check-only
if /i "%~4"=="check" set EXTRA=%EXTRA% --check-only
if /i "%~3"=="sample" set EXTRA=%EXTRA% --market-data sample
if /i "%~4"=="sample" set EXTRA=%EXTRA% --market-data sample
python "%~dp0scripts\deploy.py" --env-url "%~1" --account "%~2" %EXTRA%
"""

DEPLOY_SH = """#!/bin/sh
# TA OS deploy: ./deploy.sh <environment url> <your account> [check] [sample]
[ -z "$2" ] && { echo "Usage: ./deploy.sh https://yourorg.crm.dynamics.com you@company.com [check] [sample]"; exit 1; }
EXTRA=""
for word in "$3" "$4"; do
  [ "$word" = "check" ] && EXTRA="$EXTRA --check-only"
  [ "$word" = "sample" ] && EXTRA="$EXTRA --market-data sample"
done
cd "$(dirname "$0")" && python3 scripts/deploy.py --env-url "$1" --account "$2" $EXTRA
"""


def main() -> None:
    if not RELEASE.exists():
        sys.exit(f"{RELEASE.relative_to(REPO)} missing: make release ENV_URL=<TA-Dev url> VERSION=1.0.N first")
    config = next((REPO / "solutions/ta_os/CanvasApps").glob("*_CodeAppPackages/.pa/power.config.json"))
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as kit:
        kit.write(RELEASE, "dist/TAOS_managed.zip")
        kit.write(config, str(config.relative_to(REPO)))
        for name in FILES:
            kit.write(REPO / name, name)
        for tree in TREES:
            for path in sorted((REPO / tree).rglob("*")):
                if path.is_file():
                    kit.write(path, str(path.relative_to(REPO)))
        kit.write(REPO / "docs/build/10-deploy-on-a-laptop.md", "README.txt")
        kit.writestr("deploy.cmd", DEPLOY_CMD.replace("\n", "\r\n"))
        info = zipfile.ZipInfo("deploy.sh")
        info.external_attr = 0o755 << 16
        kit.writestr(info, DEPLOY_SH)
    size = OUT.stat().st_size / 1_000_000
    print(f"written {OUT.relative_to(REPO)} ({size:.1f} MB): copy it to the laptop, unzip, read README.txt")


if __name__ == "__main__":
    main()
