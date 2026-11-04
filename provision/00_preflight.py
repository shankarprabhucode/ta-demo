"""Step 0: pre-flight. Reads the environment and the machine and says what is ready and what a person must do first.

Changes nothing. Every line is OK, NOTE or ACTION; an ACTION names the exact admin steps. Run it before a fresh build
(build_env.py runs it first) and again whenever a later step stops on something outside the scripts.

  - who is signed in, and the environment's type and group (a Microsoft-managed group carries a connector policy that
    blocks how flows call the kernel)
  - the Dataverse and Teams connections the flows need
  - AI Builder (the prompt template and the text recognition model)
  - the .NET SDK for the kernel build, and the kernel's signing key
  - Copilot Credits for the agent (no API reports them, so this is a reminder)

Usage: python provision/00_preflight.py --env-url https://<org>.crm.dynamics.com [--account you@tenant.onmicrosoft.com]
"""

from __future__ import annotations

import importlib.util
import os
import shutil
from pathlib import Path

from dv import REPO, Dataverse, run_step

GPT_TEMPLATE_ID = "edfdb190-3791-45d8-9a6c-8f90a37c278a"
DOTNET_PATHS = ("/opt/homebrew/opt/dotnet@8/bin/dotnet", "/usr/local/share/dotnet/dotnet")
KEY_FILE = REPO / "kernel/TA.Kernel.Plugins/TA.Kernel.Plugins.snk"

results: list[tuple[str, str]] = []


def report(level: str, text: str) -> None:
    results.append((level, text))
    print(f"{level:7} {text}")


def check_environment(dv: Dataverse) -> None:
    env = dv.environment()
    if env is None:
        report("NOTE", "environment details not available (signed in with --token, or the URL is not an environment you can see)")
        return
    props = env.get("properties") or {}
    sku = props.get("environmentSku", "?")
    report("OK", f"environment {props.get('displayName')} ({sku}), id {env['name']}")
    if sku == "Developer":
        report(
            "NOTE",
            "a Developer environment allows about 750 flow runs a month, is turned off after 30 idle days, and starts with no "
            "Copilot Credits; a Sandbox or Production environment suits a team demo better",
        )
    if props.get("parentEnvironmentGroup"):
        report(
            "ACTION",
            "the environment is in an environment group; the Microsoft-managed Default Environment Group carries a connector "
            "policy that blocks Dataverse 'Perform an unbound action' (how flows call the kernel). Power Platform admin center > "
            "Manage > Environment groups > the group > remove this environment (keep 'Remove ACP' ticked). Then Security > Data "
            "and privacy > Advanced connector policies > Environments > this environment > Manage connectors > Microsoft "
            "Dataverse > Edit actions > Perform an unbound action and Perform a bound action On > Save",
        )
    else:
        report(
            "OK",
            "not in an environment group (if a flow is still refused with ApiPolicyConnectorActionViolation, allow the two "
            "Dataverse actions in the environment's Advanced connector policy as above)",
        )


def check_connections(dv: Dataverse) -> None:
    if dv.environment() is None:
        return
    for api, label, needed_by in [
        ("shared_commondataserviceforapps", "Microsoft Dataverse", "every flow (steps 7, 10, 11)"),
        ("shared_teams", "Microsoft Teams", "the decision cards (step 11)"),
    ]:
        usable = [
            c for c in dv.connections(api) if any(st.get("status") == "Connected" for st in (c.get("properties") or {}).get("statuses", []))
        ]
        if usable:
            report("OK", f"{label} connection: {len(usable)} connected (the steps assign it themselves)")
        else:
            report(
                "ACTION",
                f"no {label} connection; needed by {needed_by}. Power Automate (this environment) > Connections > New connection > "
                f"{label} > Create, signed in as the account the flows should run as",
            )


def check_ai_builder(dv: Dataverse) -> None:
    if dv.exists(f"msdyn_aitemplates({GPT_TEMPLATE_ID})?$select=msdyn_aitemplateid"):
        report("OK", "AI Builder prompt template present")
    else:
        report(
            "ACTION", "AI Builder is not available in this environment (no prompt template); enable AI Builder or pick another environment"
        )
    flows = _load("flows07", "07_flows.py")
    if flows.ocr_model_id(dv):
        report("OK", "AI Builder text recognition model present (Parse resume)")
    else:
        report("NOTE", "no AI Builder text recognition model found; Parse resume is built with a placeholder until one exists")
    report(
        "NOTE",
        "AI Builder and Copilot Credits come from capacity allocated to the environment (admin center > Licensing). The first "
        "prompt run may ask to start an AI Builder trial. The agent needs Copilot Credits: Licensing > Copilot Studio > "
        "Environments > this environment > Manage Copilot Credits (start the Copilot Studio trial first if the tenant has none)",
    )


def check_machine() -> None:
    dotnet = shutil.which("dotnet") or next((p for p in DOTNET_PATHS if os.path.exists(p)), None)
    if dotnet:
        report("OK", f".NET SDK found ({dotnet}) for the kernel build (step 9)")
    else:
        report("ACTION", "no .NET SDK; step 9 builds the kernel with it. macOS: brew install dotnet@8")
    if KEY_FILE.exists():
        report("OK", "kernel signing key present (kept out of git; reuse it for every environment)")
    else:
        report("NOTE", "no kernel signing key yet; step 9 makes one. Keep it: an assembly can only be updated with the same key")


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(file))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def blocks_flows() -> bool:
    """True when the last run found what would leave flows switched off: the environment in an environment group."""
    return any(level == "ACTION" and "environment group" in text for level, text in results)


def run(dv: Dataverse) -> None:
    results.clear()
    check_environment(dv)
    check_connections(dv)
    check_ai_builder(dv)
    check_machine()
    actions = [text for level, text in results if level == "ACTION"]
    print(f"\npre-flight: {len(actions)} action(s) for a person" + ("" if actions else "; ready to build"))


if __name__ == "__main__":
    run_step(run, __doc__)
