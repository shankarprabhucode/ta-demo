"""Step 9: the kernel plugin and its six Custom APIs (ta_Redact, ta_Screen, ta_Transition, ta_VerifyMarket, ta_CheckWatchlist, ta_VerifyFit), over the Dataverse API.

Builds kernel/TA.Kernel.Plugins in Release, strong-named with TA.Kernel.Plugins.snk (made here on the first run if it is
missing; git-ignored, never commit it), uploads the DLL as a plugin assembly (sandbox, database), creates one plugin
type per Custom API, and creates each Custom API with its request parameters and response properties in the TA OS
solution. A Custom API runs its plugin type directly; no plugin step is registered. The Plugin Registration Tool is not
needed (it is Windows only).

Safe to rerun: the assembly is updated in place with the new build; existing plugin types and Custom APIs are kept
(their parameters cannot change after creation; delete the Custom API in the solution first to change one).
Run step 7 again afterwards so the flows call the kernel instead of the POC shortcuts.
Usage: python provision/09_kernel.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

import base64
import hashlib
import math
import os
import secrets
import shutil
import struct
import subprocess
from pathlib import Path

from dv import REPO, Dataverse, StepSkipped, run_step

PROJECT = REPO / "kernel/TA.Kernel.Plugins"
KEY_FILE = PROJECT / "TA.Kernel.Plugins.snk"
DLL = PROJECT / "bin/Release/net462/TA.Kernel.Plugins.dll"
ASSEMBLY = "TA.Kernel.Plugins"
ASSEMBLY_VERSION = "1.0.0.0"  # dotnet's default; Dataverse updates in place while major.minor stay the same
STRING, INTEGER = 10, 7  # customapirequestparameter / customapiresponseproperty type codes

# uniquename: (plugin class, description, [(request parameter, optional)], [(response property, type)])
CUSTOM_APIS: dict[str, tuple[str, str, list[tuple[str, bool]], list[tuple[str, int]]]] = {
    "ta_Redact": (
        "RedactPlugin",
        "Redacts a resume's parsed text into Redacted text and Redaction map.",
        [("ResumeId", False)],
        [("ParseStatus", STRING), ("PlaceholderCount", INTEGER)],
    ),
    "ta_Screen": (
        "ScreenPlugin",
        "Verifies every quote of an evidence version, sets final verdicts and triages the application.",
        [("EvidenceVersionId", False)],
        [("Queue", STRING), ("Reason", STRING)],
    ),
    "ta_VerifyMarket": (
        "VerifyMarketPlugin",
        "Keeps each web market figure whose quote, value and source link are in the agent's reply (ADR 0008).",
        [("MarketFetchId", False)],
        [("Kept", INTEGER), ("Dropped", INTEGER)],
    ),
    "ta_CheckWatchlist": (
        "WatchlistPlugin",
        "Checks applications' redacted resumes against the watchlists, or records a person's decision on a hit (ADR 0012).",
        [
            ("ApplicationId", True),
            ("Decision", True),
            ("Reason", True),
            ("ActorId", True),
            ("Source", True),
            ("CorrelationId", True),
            ("CandidateId", True),
        ],
        [("Status", STRING), ("Checked", INTEGER)],
    ),
    "ta_VerifyFit": (
        "FitPlugin",
        "Verifies an open-requisition match's quotes and sorts it with the screening rules; moves nothing (ADR 0013).",
        [("RequisitionMatchId", False)],
        [("Queue", STRING), ("Reason", STRING)],
    ),
    "ta_Transition": (
        "TransitionPlugin",
        "The only writer of Requisition status and Application queue; checks the allowed transitions and logs each one.",
        [
            ("Scope", False),
            ("TargetId", False),
            ("Action", False),
            ("To", True),
            ("ActorId", True),
            ("Source", True),
            ("Comment", True),
            ("CorrelationId", True),
        ],
        [("From", STRING), ("To", STRING), ("LogId", STRING)],
    ),
}


# ----------------------------------------------------------------------------------------------------------------------
# Strong-name key: an RSA key in the Windows PRIVATEKEYBLOB layout, which is all a .snk file is.


def _probable_prime(bits: int) -> int:
    while True:
        n = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if all(n % p for p in (3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)) and _miller_rabin(n):
            return n


def _miller_rabin(n: int, rounds: int = 40) -> bool:
    d, r = n - 1, 0
    while d % 2 == 0:
        d //= 2
        r += 1
    for _ in range(rounds):
        x = pow(secrets.randbelow(n - 3) + 2, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(r - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _le(value: int, size: int) -> bytes:
    return value.to_bytes(size, "little")


def make_snk(bits: int = 1024) -> bytes:
    e = 65537
    while True:
        p, q = _probable_prime(bits // 2), _probable_prime(bits // 2)
        phi = (p - 1) * (q - 1)
        if p != q and math.gcd(e, phi) == 1 and (p * q).bit_length() == bits:
            break
    n, d = p * q, pow(e, -1, phi)
    half, full = bits // 16, bits // 8
    header = struct.pack("<BBHI", 0x07, 0x02, 0, 0x2400) + b"RSA2" + struct.pack("<II", bits, e)
    body = _le(n, full) + _le(p, half) + _le(q, half) + _le(d % (p - 1), half) + _le(d % (q - 1), half)
    return header + body + _le(pow(q, -1, p), half) + _le(d, full)


def public_key_token(snk: bytes) -> str:
    """The assembly's public key token: last 8 bytes, reversed, of SHA-1 over the strong-name public key."""
    bits = struct.unpack("<I", snk[12:16])[0]
    pubkey_blob = struct.pack("<BBHI", 0x06, 0x02, 0, 0x2400) + b"RSA1" + snk[12:20] + snk[20 : 20 + bits // 8]
    strong_name_key = struct.pack("<III", 0x2400, 0x8004, len(pubkey_blob)) + pubkey_blob
    return hashlib.sha1(strong_name_key).digest()[-8:][::-1].hex()


# ----------------------------------------------------------------------------------------------------------------------
# Build


def dotnet() -> str:
    found = shutil.which("dotnet") or next(
        (p for p in ("/opt/homebrew/opt/dotnet@8/bin/dotnet", "/usr/local/share/dotnet/dotnet") if os.path.exists(p)), None
    )
    if not found:
        raise StepSkipped("the .NET SDK is not installed (macOS: brew install dotnet@8); it builds the plugin assembly")
    return found


def build() -> bytes:
    if not KEY_FILE.exists():
        KEY_FILE.write_bytes(make_snk())
        print(f"signing key created  {KEY_FILE.relative_to(REPO)} (git-ignored; keep it, later builds must use the same key)")
    env = dict(os.environ)
    env.setdefault("DOTNET_ROOT", str(Path(dotnet()).resolve().parent.parent / "libexec"))
    result = subprocess.run(
        [dotnet(), "build", str(PROJECT), "-c", "Release", "--nologo", "-v", "q"], capture_output=True, text=True, env=env, check=False
    )
    if result.returncode != 0:
        raise RuntimeError("kernel build failed:\n" + (result.stdout + result.stderr)[-3000:])
    print(f"built  {DLL.relative_to(REPO)} ({DLL.stat().st_size} bytes)")
    return DLL.read_bytes()


# ----------------------------------------------------------------------------------------------------------------------
# Register


def ensure_assembly(dv: Dataverse, content: bytes) -> str:
    token = public_key_token(KEY_FILE.read_bytes())
    row = dv.first(f"pluginassemblies?$select=pluginassemblyid,publickeytoken&$filter=name eq '{ASSEMBLY}'")
    encoded = base64.b64encode(content).decode()
    if row:
        dv.update("pluginassemblies", row["pluginassemblyid"], {"content": encoded})
        print(f"assembly updated  {ASSEMBLY} (public key token {row.get('publickeytoken') or token})")
        return row["pluginassemblyid"]
    assembly_id = dv.create(
        "pluginassemblies",
        {
            "name": ASSEMBLY,
            "content": encoded,
            "isolationmode": 2,  # sandbox
            "sourcetype": 0,  # database
            "culture": "neutral",
            "version": ASSEMBLY_VERSION,
            "publickeytoken": token,
        },
        in_solution=True,
    )
    print(f"assembly created  {ASSEMBLY} (public key token {token})")
    return assembly_id


def ensure_plugin_type(dv: Dataverse, assembly_id: str, cls: str) -> str:
    typename = f"{ASSEMBLY}.{cls}"
    row = dv.first(f"plugintypes?$select=plugintypeid&$filter=typename eq '{typename}'")
    if row:
        return row["plugintypeid"]
    type_id = dv.create(
        "plugintypes",
        {
            "typename": typename,
            "name": typename,
            "friendlyname": cls,
            "pluginassemblyid@odata.bind": f"/pluginassemblies({assembly_id})",
        },
    )
    print(f"plugin type created  {typename}")
    return type_id


def ensure_custom_api(dv: Dataverse, uniquename: str, type_id: str, description: str, params, props) -> None:
    row = dv.first(f"customapis?$select=customapiid,_plugintypeid_value&$filter=uniquename eq '{uniquename}'")
    if row:
        if row.get("_plugintypeid_value") != type_id:
            dv.update("customapis", row["customapiid"], {"PluginTypeId@odata.bind": f"/plugintypes({type_id})"})
            print(f"custom api exists   {uniquename} (plugin type set)")
        else:
            print(f"custom api exists   {uniquename}")
        # A parameter added later (optional only, so existing callers keep working) is created on the API.
        have = {
            p["uniquename"]
            for p in dv.get_all(f"customapirequestparameters?$select=uniquename&$filter=_customapiid_value eq {row['customapiid']}")
        }
        for name, optional in params:
            if name not in have:
                if not optional:
                    raise RuntimeError(f"{uniquename}: a required parameter {name} cannot be added to an existing API")
                dv.create(
                    "customapirequestparameters",
                    {
                        "uniquename": name,
                        "name": f"{uniquename}.{name}",
                        "displayname": name,
                        "description": name,
                        "type": STRING,
                        "isoptional": True,
                        "CustomAPIId@odata.bind": f"/customapis({row['customapiid']})",
                    },
                    in_solution=True,
                )
                print(f"  parameter added   {uniquename}.{name}")
        return
    dv.create(
        "customapis",
        {
            "uniquename": uniquename,
            "name": uniquename,
            "displayname": uniquename,
            "description": description,
            "bindingtype": 0,  # global (unbound)
            "isfunction": False,
            "isprivate": False,
            "allowedcustomprocessingsteptype": 0,  # none: only the kernel runs on these messages
            "PluginTypeId@odata.bind": f"/plugintypes({type_id})",
            "CustomAPIRequestParameters": [
                {
                    "uniquename": name,
                    "name": f"{uniquename}.{name}",
                    "displayname": name,
                    "description": name,
                    "type": STRING,
                    "isoptional": optional,
                }
                for name, optional in params
            ],
            "CustomAPIResponseProperties": [
                {"uniquename": name, "name": f"{uniquename}.{name}", "displayname": name, "description": name, "type": kind}
                for name, kind in props
            ],
        },
        in_solution=True,
    )
    print(f"custom api created  {uniquename} ({len(params)} parameters, {len(props)} outputs)")


def run(dv: Dataverse) -> None:
    content = build()
    assembly_id = ensure_assembly(dv, content)
    for uniquename, (cls, description, params, props) in CUSTOM_APIS.items():
        type_id = ensure_plugin_type(dv, assembly_id, cls)
        ensure_custom_api(dv, uniquename, type_id, description, params, props)
    print("kernel registered; run step 7 again so the flows call it")


def plan() -> None:
    for uniquename, (cls, _, params, props) in CUSTOM_APIS.items():
        print(f"  {uniquename} -> {ASSEMBLY}.{cls}: in {', '.join(p for p, _ in params)}; out {', '.join(p for p, _ in props)}")


if __name__ == "__main__":
    run_step(run, __doc__, plan)
