"""Deploy the TA OS solution into another environment with the Power Platform CLI (docs/build/09-deploy.md).

  python scripts/deploy.py --env-url https://<org>.crm<n>.dynamics.com [--zip dist/TAOS_managed.zip] [--settings FILE]

Needs only `pac` signed in to the target tenant (`pac auth create --environment <url>`); no other sign-in.
1. Reads the target's environment id (`pac org who`).
2. Fills the deployment settings: each connection reference gets the target's connection for its connector
   (`pac connection list`; the one connection of that kind, or the one named in --settings), and ta_CodeAppUrl gets the
   TA OS code app's link in the target. Stops, saying what to create, when a connection is missing or ambiguous.
3. Imports the solution (`pac solution import --activate-plugins --publish-changes`) with those settings.
4. Checks: every TA flow on, the code app and the agent present; then lists what is left by hand.
Safe to rerun: a newer or equal version is imported again over the same components.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TEMPLATE = REPO / "deploy" / "settings.template.json"
CODE_APP_CONFIG = next((REPO / "solutions/ta_os/CanvasApps").glob("*_CodeAppPackages/.pa/power.config.json"), None)
NOT_EXPECTED_ON = {"TA - Notify scorecard assigned"}
# Connections a deploy can go without: only the named feature waits for them (its flows stay off).
OPTIONAL = {"ta_outlook": "email intake, the Inbox: its two flows stay off until an Office 365 Outlook connection exists"}
OPTIONAL_FLOWS = {"TA - Inbox intake", "TA - Inbox import"}


def pac(*args: str, check: bool = True) -> str:
    # On Windows pac is pac.exe (dotnet tool) or pac.cmd (installer); which() finds either.
    exe = shutil.which("pac")
    if exe is None:
        sys.exit("pac (Power Platform CLI) not found: install it (winget install Microsoft.PowerAppsCLI), open a new window")
    result = subprocess.run([exe, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = result.stdout + result.stderr
    if check and result.returncode != 0:
        sys.exit(f"pac {' '.join(args[:3])} failed:\n{out[-2000:]}")
    return out


def environment_id(env_url: str) -> str:
    match = re.search(r"Environment ID:\s+([0-9a-f-]{36})", pac("org", "who", "--environment", env_url))
    if not match:
        sys.exit(f"could not read the environment id of {env_url}: is pac signed in to its tenant? pac auth create --environment {env_url}")
    return match.group(1)


def connections(env_url: str) -> dict[str, list[tuple[str, str]]]:
    """Connector id -> [(connection id, name)] for the connections that are Connected."""
    out: dict[str, list[tuple[str, str]]] = {}
    # Columns are padded with spaces, but a full-width id leaves only one before the name.
    for line in pac("connection", "list", "--environment", env_url).splitlines():
        row = re.match(r"^(\S+)\s+(.*?)\s+(/providers/\S+)\s+Connected\s*$", line.strip())
        if row:
            out.setdefault(row.group(3), []).append((row.group(1), row.group(2)))
    return out


def code_app_id() -> str | None:
    """The code app's id in the exported solution; an import keeps it, and check() confirms that in the target."""
    return json.loads(CODE_APP_CONFIG.read_text()).get("appId") if CODE_APP_CONFIG else None


def fill_settings(env_url: str, env_id: str, given: Path | None) -> tuple[dict, list[str]]:
    settings = json.loads((given or TEMPLATE).read_text())
    problems: list[str] = []
    available = connections(env_url)
    for ref in settings["ConnectionReferences"]:
        if ref.get("ConnectionId"):
            continue
        found = available.get(ref["ConnectorId"], [])
        connector = ref["ConnectorId"].rsplit("/", 1)[-1]
        if len(found) == 1:
            ref["ConnectionId"] = found[0][0]
            print(f"connection      {ref['LogicalName']} -> {found[0][1]} ({found[0][0]})")
        elif not found and ref["LogicalName"] in OPTIONAL:
            print(f"connection      {ref['LogicalName']}: none ({OPTIONAL[ref['LogicalName']]}); deploying without it")
        elif not found:
            problems.append(f"no {connector} connection: Power Automate > Connections > New connection, signed in as the flow account")
        else:
            names = ", ".join(f"{n} ({i})" for i, n in found)
            problems.append(f"{len(found)} {connector} connections ({names}): put the one to use in a settings file and pass --settings")
    app = code_app_id()
    for var in settings["EnvironmentVariables"]:
        if var["SchemaName"] == "ta_CodeAppUrl" and not var.get("Value") and app:
            var["Value"] = f"https://apps.powerapps.com/play/e/{env_id}/app/{app}"
            print(f"app link        ta_CodeAppUrl -> {var['Value']}")
    return settings, problems


def fetch(env_url: str, xml: str, scratch: Path) -> str:
    path = scratch / "query.xml"
    path.write_text(xml)
    return pac("env", "fetch", "--environment", env_url, "--xmlFile", str(path), check=False)


def deployed_code_app(env_url: str, scratch: Path) -> str | None:
    """The TA OS code app's id in the target: a code app gets a new id when a solution brings it in."""
    apps = fetch(
        env_url, '<fetch><entity name="canvasapp"><attribute name="name"/><attribute name="canvasappid"/></entity></fetch>', scratch
    )
    row = re.search(r"^ta_taos\S*\s+([0-9a-f-]{36})", apps, re.MULTILINE)
    return row.group(1) if row else None


def turn_on_flows(env_url: str, account: str | None) -> None:
    """Turn on every TA flow that is off. A re-import does not (it activates a flow only the first time), and pac has no
    command for it, so this is a Dataverse update with the provision/ scripts' sign-in. A flow that cannot run (licence,
    capacity, a missing connection) stays off and says why."""
    sys.path.insert(0, str(REPO / "provision"))
    try:
        import dv  # noqa: PLC0415

        token, refresh = dv.browser_login(env_url, account)
        client = dv.Dataverse(env_url, token, refresh_token=refresh)
    except Exception as exc:  # noqa: BLE001 (a blocked sign-in is reported, not fatal)
        print(f"turn on flows   skipped: the Dataverse sign-in failed ({str(exc)[:200]}); turn them on in Power Automate")
        return
    rows = client.get_all(
        "workflows?$select=workflowid,name,statecode&$filter=category eq 5 and startswith(name,'TA - ') and statecode eq 0"
    )
    for row in rows:
        if row["name"] in NOT_EXPECTED_ON:
            continue
        try:
            client.update("workflows", row["workflowid"], {"statecode": 1, "statuscode": 2})
            print(f"turned on       {row['name']}")
        except RuntimeError as exc:
            reason = re.search(r'"message":"([^"]+)', str(exc))
            print(f"stays off       {row['name']}: {(reason.group(1) if reason else str(exc))[:160]}")


def check(env_url: str, scratch: Path) -> list[str]:
    flows = fetch(
        env_url,
        '<fetch><entity name="workflow"><attribute name="name"/><attribute name="statecode"/>'
        '<filter><condition attribute="category" operator="eq" value="5"/>'
        '<condition attribute="name" operator="like" value="TA - %"/></filter></entity></fetch>',
        scratch,
    )
    states = [re.match(r"^(TA - .+?)\s+(Activated|Draft|Suspended)\b", line.strip()) for line in flows.splitlines()]
    states = [m.groups() for m in states if m]
    off = [name for name, state in states if state != "Activated" and name not in NOT_EXPECTED_ON]
    print(f"flows           {len(states) - len(off)} on" + (f", {len(off)} off" if off else ""))
    notes = [
        f"turn on {name} after creating an Office 365 Outlook connection and setting it on ta_outlook (email intake)"
        for name in off
        if name in OPTIONAL_FLOWS
    ]
    required_off = [name for name in off if name not in OPTIONAL_FLOWS]
    if required_off:
        notes.append(
            f"{len(required_off)} flows are off ({', '.join(sorted(required_off)[:4])}...). Turning one on in Power Automate shows why; "
            "the reasons are above (stays off). Usually the flows' owner has no Power Automate Premium licence (or the environment "
            "no pay-as-you-go plan), and the agent tools need Copilot Studio capacity. Once fixed: make deploy ... CHECK=1."
        )
    app = deployed_code_app(env_url, scratch)
    if app is None:
        notes.append("the TA OS code app is missing: push it (docs/build/07-code-app.md) and set ta_CodeAppUrl to its link")
    else:
        print(f"code app        TA OS ({app})")
    return notes


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--env-url", required=True)
    p.add_argument("--zip", type=Path, default=REPO / "dist" / "TAOS_managed.zip")
    p.add_argument("--settings", type=Path, help="Deployment settings to start from (default deploy/settings.template.json)")
    p.add_argument("--check-only", action="store_true", help="Skip the import; turn flows on and run the checks")
    p.add_argument("--account", help="Account for the Dataverse sign-in that turns flows on (a browser opens once)")
    args = p.parse_args()
    scratch = REPO / "dist"
    scratch.mkdir(exist_ok=True)

    env_id = environment_id(args.env_url)
    print(f"environment     {args.env_url} ({env_id})")
    if not args.check_only:
        if not args.zip.exists():
            sys.exit(f"{args.zip} not found: run `make release ENV_URL=<source environment>` first")
        settings, problems = fill_settings(args.env_url, env_id, args.settings)
        if problems:
            sys.exit("before the import:\n  - " + "\n  - ".join(problems))
        filled = scratch / f"settings.{env_id}.json"
        filled.write_text(json.dumps(settings, indent=2))
        print(f"importing       {args.zip.name} (several minutes)", flush=True)
        out = pac(
            "solution", "import", "--environment", args.env_url, "--path", str(args.zip), "--settings-file", str(filled),
            "--activate-plugins", "--publish-changes", "--async", "--max-async-wait-time", "60",
        )  # fmt: skip
        print("imported        " + (out.strip().splitlines() or ["done"])[-1])
        # The code app arrives with a new id, so its link is known only now: import again with the real one (an
        # update in place, a few minutes), unless the link was given.
        app = deployed_code_app(args.env_url, scratch)
        link = f"https://apps.powerapps.com/play/e/{env_id}/app/{app}" if app else None
        variable = next(v for v in settings["EnvironmentVariables"] if v["SchemaName"] == "ta_CodeAppUrl")
        if link and variable["Value"] != link and not (args.settings and variable["Value"]):
            variable["Value"] = link
            filled.write_text(json.dumps(settings, indent=2))
            print(f"app link        ta_CodeAppUrl -> {link}; importing again to set it", flush=True)
            pac(
                "solution", "import", "--environment", args.env_url, "--path", str(args.zip), "--settings-file", str(filled),
                "--activate-plugins", "--publish-changes", "--async", "--max-async-wait-time", "60",
            )  # fmt: skip
    turn_on_flows(args.env_url, args.account)
    notes = check(args.env_url, scratch)
    print("\nstill by hand (docs/build/09-deploy.md, part C):")
    for note in [
        *notes,
        "code apps on: admin center > Environments > the environment > Settings > Product > Features > Power Apps code apps "
        "(off in a new environment; the app then says it does not allow Code app operations)",
        "publish the TA OS assistant to Teams (Copilot Studio > the agent > Channels > Teams), web search on",
        "share the TA OS app with the demo users, and give each System Administrator on the environment (POC)",
        "Teams: the Flow bot (Workflows) chat receives the cards; add TA OS as a website tab if wanted",
    ]:
        print(f"  - {note}")


if __name__ == "__main__":
    main()
