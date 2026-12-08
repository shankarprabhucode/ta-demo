"""Deploy the TA OS solution into another environment (docs/build/09-deploy.md). Python only: no Power Platform CLI.

  python scripts/deploy.py --env-url https://<org>.crm<n>.dynamics.com [--zip dist/TAOS_managed.zip] [--settings FILE]

Needs one browser sign-in, as a System Administrator of the target, who also owns the connections.
1. Signs in and reads the target's environment id (Dataverse RetrieveCurrentOrganization).
2. Fills the deployment settings: each connection reference gets the target's connection for its connector (the one
   connection of that kind, or the one named in --settings), and ta_CodeAppUrl gets the TA OS code app's link in the
   target. Stops, saying what to create, when a connection is missing or ambiguous.
3. Imports the solution (Dataverse ImportSolutionAsync, plug-ins and processes activated) with those settings, waits
   for it, and publishes.
4. Associates each TA flow with the TA OS code app, so the flows' owner needs Power Apps Premium only (in-context
   flows), not Power Automate Premium; then turns on the TA flows that are off.
5. Checks: every TA flow on, the code app present; then lists what is left by hand.
Safe to rerun: a newer or equal version is imported again over the same components.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import time
import uuid
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TEMPLATE = REPO / "deploy" / "settings.template.json"
CODE_APP_CONFIG = next((REPO / "solutions/ta_os/CanvasApps").glob("*_CodeAppPackages/.pa/power.config.json"), None)
NOT_EXPECTED_ON = {"TA - Notify scorecard assigned"}
# Connections a deploy can go without: only the named feature waits for them (its flows stay off).
OPTIONAL = {"ta_outlook": "email intake, the Inbox: its two flows stay off until an Office 365 Outlook connection exists"}
OPTIONAL_FLOWS = {"TA - Inbox intake", "TA - Inbox import"}
FLOW_STATE = {0: "Draft", 1: "Activated", 2: "Suspended"}


def environment_id(client) -> str:
    try:
        _, org = client.call(
            "GET", "RetrieveCurrentOrganization(AccessType=Microsoft.Dynamics.CRM.EndpointAccessType'Default')", in_solution=False
        )
        return org["Detail"]["EnvironmentId"]
    except (RuntimeError, KeyError, TypeError) as exc:
        sys.exit(f"could not read the environment id of {client.env_url}: {str(exc)[:300]}")


def connections(client, env_id: str, connector_id: str) -> list[tuple[str, str]]:
    """[(connection id, name)] for the signed-in account's Connected connections of one connector in the target."""
    api = connector_id.rsplit("/", 1)[-1]
    try:
        listing = client.admin_get(
            f"https://api.powerapps.com/providers/Microsoft.PowerApps/apis/{api}/connections"
            f"?api-version=2016-11-01&$filter=environment eq '{env_id}'"
        )
    except RuntimeError as exc:
        sys.exit(f"could not list the {api} connections: {str(exc)[:300]}")
    out = []
    for row in (listing or {}).get("value", []):
        props = row.get("properties") or {}
        if any(st.get("status") == "Connected" for st in props.get("statuses", [])):
            out.append((row["name"], props.get("displayName") or row["name"]))
    return out


def connection_in_use(client, logical_name: str) -> str | None:
    """The connection the target's connection reference already points to, if the solution is installed there."""
    try:
        row = client.first(f"connectionreferences?$select=connectionid&$filter=connectionreferencelogicalname eq '{logical_name}'")
    except RuntimeError:
        return None
    return (row or {}).get("connectionid") or None


def code_app_id() -> str | None:
    """The code app's id in the exported solution; an import keeps it, and check() confirms that in the target."""
    return json.loads(CODE_APP_CONFIG.read_text()).get("appId") if CODE_APP_CONFIG else None


def fill_settings(client, env_id: str, given: Path | None) -> tuple[dict, list[str]]:
    settings = json.loads((given or TEMPLATE).read_text())
    problems: list[str] = []
    for ref in settings["ConnectionReferences"]:
        if ref.get("ConnectionId"):
            continue
        found = connections(client, env_id, ref["ConnectorId"])
        connector = ref["ConnectorId"].rsplit("/", 1)[-1]
        if len(found) == 1:
            ref["ConnectionId"] = found[0][0]
            print(f"connection      {ref['LogicalName']} -> {found[0][1]} ({found[0][0]})")
        elif not found and ref["LogicalName"] in OPTIONAL:
            print(f"connection      {ref['LogicalName']}: none ({OPTIONAL[ref['LogicalName']]}); deploying without it")
        elif not found:
            problems.append(f"no {connector} connection: Power Automate > Connections > New connection, signed in as the flow account")
        elif (used := connection_in_use(client, ref["LogicalName"])) in [i for i, _ in found]:
            # An upgrade: the target already runs on one of them, so that one stays.
            ref["ConnectionId"] = used
            print(f"connection      {ref['LogicalName']} -> {dict(found)[used]} ({used}), already in use here")
        else:
            names = ", ".join(f"{n} ({i})" for i, n in found)
            problems.append(f"{len(found)} {connector} connections ({names}): put the one to use in a settings file and pass --settings")
    # An upgrade keeps the id the app already has in the target; a first import cannot know it until afterwards.
    app = deployed_code_app(client) or code_app_id()
    for var in settings["EnvironmentVariables"]:
        if var["SchemaName"] == "ta_CodeAppUrl" and not var.get("Value") and app:
            var["Value"] = f"https://apps.powerapps.com/play/e/{env_id}/app/{app}"
            print(f"app link        ta_CodeAppUrl -> {var['Value']}")
    return settings, problems


def deployed_code_app(client) -> str | None:
    """The TA OS code app's id in the target: a code app gets a new id when a solution brings it in."""
    row = client.first("canvasapps?$select=name,canvasappid&$filter=startswith(name,'ta_taos')")
    return row["canvasappid"] if row else None


def sign_in(env_url: str, account: str | None):
    """The provision/ scripts' browser sign-in; every step of the deploy runs as this account."""
    sys.path.insert(0, str(REPO / "provision"))
    import dv  # noqa: PLC0415

    try:
        token, refresh = dv.browser_login(env_url, account)
    except Exception as exc:  # noqa: BLE001 (say what blocked the sign-in, and the way without it)
        sys.exit(
            f"sign-in failed ({str(exc)[:300]}). If the tenant blocks this sign-in, import dist/TAOS_managed.zip by hand "
            "(make.powerapps.com > Solutions > Import solution) and follow part C of the guide."
        )
    client = dv.Dataverse(env_url, token, refresh_token=refresh)
    client.whoami()
    return client


def import_solution(client, zip_path: Path, settings: dict) -> None:
    """ImportSolutionAsync with the connections and the app link, then wait for the job and publish. Plug-ins and
    processes are activated (PublishWorkflows)."""
    parameters: list[dict] = [
        {
            "@odata.type": "Microsoft.Dynamics.CRM.connectionreference",
            "connectionreferencelogicalname": ref["LogicalName"],
            "connectionid": ref["ConnectionId"],
            "connectorid": ref["ConnectorId"],
        }
        for ref in settings["ConnectionReferences"]
        if ref.get("ConnectionId")
    ]
    parameters += [
        {"@odata.type": "Microsoft.Dynamics.CRM.environmentvariablevalue", "schemaname": var["SchemaName"], "value": var["Value"]}
        for var in settings["EnvironmentVariables"]
        if var.get("Value")
    ]
    _, started = client.call(
        "POST",
        "ImportSolutionAsync",
        {
            "OverwriteUnmanagedCustomizations": True,
            "PublishWorkflows": True,
            "CustomizationFile": base64.b64encode(zip_path.read_bytes()).decode(),
            "ImportJobId": str(uuid.uuid4()),
            "ComponentParameters": parameters,
        },
        in_solution=False,
    )
    operation = (started or {}).get("AsyncOperationId")
    if not operation:
        sys.exit(f"the import did not start: {started}")
    waited = 0
    while True:
        time.sleep(15)
        waited += 15
        row = client.get(f"asyncoperations({operation})?$select=statecode,statuscode,message,friendlymessage") or {}
        if row.get("statecode") == 3:
            break
        if waited % 60 == 0:
            print(f"importing       {waited // 60} min", flush=True)
        if waited > 60 * 60:
            sys.exit("the import is still running after an hour: watch it in make.powerapps.com > Solutions > History, then run check")
    if row.get("statuscode") != 30:
        sys.exit(f"the import failed:\n{(row.get('friendlymessage') or row.get('message') or str(row))[:3000]}")
    client.publish_all()


def set_variable(client, schema: str, value: str, label: str) -> None:
    """Write an environment variable's value in the target; the flows read it when they run."""
    definition = client.first(
        f"environmentvariabledefinitions?$select=environmentvariabledefinitionid&$filter=schemaname eq '{schema}'"
        "&$expand=environmentvariabledefinition_environmentvariablevalue($select=environmentvariablevalueid,value)"
    )
    if definition is None:
        print(f"{label:<15} {schema} is not in the target; set it by hand")
        return
    definition_id = definition["environmentvariabledefinitionid"]
    values = definition.get("environmentvariabledefinition_environmentvariablevalue") or []
    if values and values[0].get("value") == value:
        return
    if values:
        client.update("environmentvariablevalues", values[0]["environmentvariablevalueid"], {"value": value})
    else:
        client.create(
            "environmentvariablevalues",
            {
                "value": value,
                "EnvironmentVariableDefinitionId@odata.bind": f"/environmentvariabledefinitions({definition_id})",
            },
        )
    print(f"{label:<15} {schema} -> {value}")


def set_app_link(client, link: str) -> None:
    """Write ta_CodeAppUrl's value in the target: the cards and the agent read it when they run."""
    set_variable(client, "ta_CodeAppUrl", link, "app link")


def turn_on_flows(client) -> None:
    """Turn on every TA flow that is off. A re-import does not (it activates a flow only the first time), so this is a
    Dataverse update. A flow that cannot run (licence, capacity, a missing connection) stays
    off and says why."""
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


def associate_flows(client, env_id: str, app: str, last: bool = True) -> list[str]:
    """Associate every TA flow with the TA OS code app, so a flow owner with Power Apps Premium covers them as in-context
    flows (no Power Automate Premium). The Flow admin API call behind Add-AdminFlowPowerAppContext; the flow is named by
    its workflow resourceid, the app by its Power Apps id (the model-driven app is refused). Safe to repeat. Returns the
    flows it could not associate. A flow that has never been on has no resourceid yet: with last=False it is left for a
    second pass after the flows are turned on."""
    url = "https://api.flow.microsoft.com/providers/Microsoft.ProcessSimple/scopes/admin/environments/{}/flows/{}/associateBillingContext?api-version=2016-11-01"
    missed = []
    rows = client.get_all("workflows?$select=name,resourceid&$filter=category eq 5 and startswith(name,'TA - ')")
    for row in rows:
        if not row.get("resourceid"):
            if last:
                print(f"not associated  {row['name']}: it has never been turned on, so Power Automate does not know it yet")
            missed.append(row["name"])
            continue
        try:
            client.admin_post(url.format(env_id, row["resourceid"]), {"contextLinkType": "unifiedApp", "contextLinkId": app})
        except RuntimeError as exc:
            reason = re.search(r'"message":"([^"]+)', str(exc))
            print(f"not associated  {row['name']}: {(reason.group(1) if reason else str(exc))[:160]}")
            missed.append(row["name"])
    if last or not missed:
        print(f"associated      {len(rows) - len(missed)} of {len(rows)} TA flows with the TA OS app")
    return missed


def check(client) -> list[str]:
    rows = client.get_all("workflows?$select=name,statecode&$filter=category eq 5 and startswith(name,'TA - ')")
    states = [(row["name"], FLOW_STATE.get(row.get("statecode"), "Draft")) for row in rows]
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
            "the reasons are above (stays off). Usually the flows' owner has neither Power Apps Premium (with the flows "
            "associated to the app) nor Power Automate Premium, and the agent tools need Copilot Studio capacity. "
            "Once fixed: run the deploy again with check (make deploy ... CHECK=1)."
        )
    app = deployed_code_app(client)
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
    p.add_argument(
        "--market-data",
        choices=["web", "sample"],
        help="Set ta_MarketDataSource: 'sample' where the assistant cannot search the web (ADR 0023), 'web' to go back",
    )
    p.add_argument("--account", help="Account to sign in with (a browser opens once); System Administrator on the target")
    args = p.parse_args()
    scratch = REPO / "dist"
    scratch.mkdir(exist_ok=True)

    client = sign_in(args.env_url, args.account)
    env_id = environment_id(client)
    print(f"environment     {args.env_url} ({env_id})")
    if not args.check_only:
        if not args.zip.exists():
            sys.exit(f"{args.zip} not found: run `make release ENV_URL=<source environment>` first")
        settings, problems = fill_settings(client, env_id, args.settings)
        if problems:
            sys.exit("before the import:\n  - " + "\n  - ".join(problems))
        (scratch / f"settings.{env_id}.json").write_text(json.dumps(settings, indent=2))
        print(f"importing       {args.zip.name} (several minutes)", flush=True)
        import_solution(client, args.zip, settings)
        print("imported        published")
        # The code app arrives with a new id, so its link is known only now, unless the link was given.
        app = deployed_code_app(client)
        variable = next(v for v in settings["EnvironmentVariables"] if v["SchemaName"] == "ta_CodeAppUrl")
        if app and not (args.settings and variable["Value"]):
            set_app_link(client, f"https://apps.powerapps.com/play/e/{env_id}/app/{app}")
    if args.market_data:
        set_variable(client, "ta_MarketDataSource", "Sample data" if args.market_data == "sample" else "Web research", "market data")
    # Associated first: a flow whose owner has Power Apps Premium only can be turned on once it is in context.
    app = deployed_code_app(client)
    missed = associate_flows(client, env_id, app, last=False) if app else []
    turn_on_flows(client)
    if missed:
        # Flows that had never been on are known to Power Automate only now; one more try at turning on covers a flow
        # that needed the association for its licence.
        missed = associate_flows(client, env_id, app)
        turn_on_flows(client)
    notes = check(client)
    if missed:
        notes.append(
            "associate the TA flows with the TA OS app (Power Automate > the flow > Associated apps > Edit > TA OS), so the "
            "owner's Power Apps Premium licence covers them" + (f": {', '.join(missed[:4])}..." if missed else "")
        )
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
