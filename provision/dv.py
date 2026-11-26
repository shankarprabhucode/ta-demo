"""Shared Dataverse client, sign-in and naming for every provision step.

Nothing here is specific to one environment. Pass `--env-url https://<org>.crm.dynamics.com` to any step, or run
`build_env.py` which signs in once and runs every step in order.

Sign-in opens the browser (authorization code with PKCE, Azure CLI public client id); `--account` pre-fills the
account and refuses any other. The access and refresh tokens live only in this process (the refresh token also gets
tokens for the Power Platform admin APIs: environment details and connections). No secrets are stored.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import http.server
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from collections.abc import Callable
from pathlib import Path

PREFIX = "ta"
PUBLISHER = {"uniquename": "taos", "friendlyname": "TA OS", "customizationprefix": PREFIX, "customizationoptionvalueprefix": 71000}
SOLUTION = {"uniquename": "TAOS", "friendlyname": "TA OS", "version": "1.0.0.0"}
CHOICE_BASE = 710000000
CLIENT_ID = "04b07795-8ddb-461a-bbee-02f9e1bf7b46"  # Azure CLI public client, consented in every tenant
LANG = 1033
REPO = Path(__file__).resolve().parent.parent

# Global choices. Values are CHOICE_BASE + index, in this order; kernel/TA.Kernel.Plugins/Choices.cs depends on it.
CHOICES: dict[str, list[str]] = {
    "Requisition status": ["Draft", "Criteria review", "Criteria locked", "Screening", "Interviewing", "Decision pending", "Closed"],
    "Version status": ["Draft", "Proposed", "Locked", "Published", "Approved", "Acknowledged", "Superseded"],
    "Criterion type": ["Must have", "Nice to have"],
    "Criterion flag": ["None", "Vague", "Untestable", "Discriminatory", "Inflated"],
    "Verdict": ["Met", "Partly met", "Unclear"],
    "Queue": ["Unscreened", "Strong evidence", "Mixed", "Unclear", "Needs review", "Interview", "Hold"],
    "Rating": ["1 Below bar", "2 Partly meets", "3 Meets", "4 Exceeds"],
    "Confidence": ["High", "Medium", "Low"],
    "Finding category": ["Availability", "Pay", "Scarce skills"],
    # Order matches MarketVerifier.Metrics in the kernel; the last four are what web sources quote (ADR 0008).
    "Market metric": [
        "Candidate pool",
        "Median pay",
        "Pay p25",
        "Pay p75",
        "Time to fill",
        "Scarcity",
        "Average pay",
        "Pay range low",
        "Pay range high",
        "Open roles",
    ],
    "Parse status": ["Pending", "Parsed", "Failed"],
    "Log kind": ["Transition", "Decision", "Outcome", "Reminder", "Error", "Access", "Watchlist"],
    "Action source": ["App", "Card", "Flow", "Kernel"],
    "Question kind": ["Question", "Probe", "Screening"],
    # The conscious call to action: a person picks one of these on the row and saves; one flow per value.
    "Requested action": [
        "Extract criteria",
        "Build market brief",
        "Parse resume",
        "Run matching",
        "Build interview kit",
        "Optimize JD",
        "Fetch market data",  # ADR 0008: asks the TA OS assistant for web research through a Copilot Studio workflow
    ],
    # A hiring team member's role (ADR 0006): a label, not a permission.
    "Team role": ["Hiring manager", "Recruiter", "Coordinator"],
    # Inbox intake (ADR 0007): where each email a watched folder brought in stands.
    "Inbox status": ["Received", "Matched", "Unmatched", "No resume", "Imported", "Already applied", "Dismissed", "Failed"],
    # A one-way video interview's session (ADR 0003), never a verdict; only ta_Transition writes it. The order matches
    # Choices.VideoInterviewStatus in the kernel plugins.
    "Video interview status": ["Invited", "In progress", "Submitted", "Reviewed", "Expired", "Withdrawn"],
    # An assigned interview (ADR 0011): only ta_Transition writes it; the order matches Choices.InterviewStatus.
    "Interview status": ["Scheduled", "Feedback submitted", "Cancelled"],
    # A person's own task (ADR 0010).
    "Task priority": ["High", "Normal", "Low"],
    "Task status": ["Open", "Done"],
    # The watchlist check (ADR 0012); the order matches Watchlist.Statuses, Decisions and Lists in the kernel.
    "Watchlist status": ["Clear", "Possible match", "Match"],
    "Watchlist decision": ["Cleared", "Confirmed"],
    "Watchlist": ["India employer", "India university", "USA company"],
    # An open-requisition match (ADR 0013): what the recruiter did with the suggestion.
    "Match status": ["Suggested", "Added", "Dismissed"],
    # The recruiter screening form (ADR 0014); the order matches ScreeningForm.RoundTypes and AnswerTypeList.
    "Round type": ["Interview", "Recruiter screen"],
    "Answer type": ["Text", "Number", "Yes or no", "Date", "Choice"],
    # An interviewer's recommendation (ADR 0015); the order matches Transitions.Recommendations in the kernel.
    "Recommendation": ["Move ahead", "Hold", "Reject"],
}


def logical(display: str) -> str:
    return PREFIX + "_" + display.lower().replace(" ", "")


def entity_set(display: str) -> str:
    name = logical(display)
    return name + ("es" if name.endswith(("s", "ch", "sh", "x")) else "s")


def choice_value(choice: str, item: str) -> int:
    return CHOICE_BASE + CHOICES[choice].index(item)


def label(text: str) -> dict:
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.Label",
        "LocalizedLabels": [{"@odata.type": "Microsoft.Dynamics.CRM.LocalizedLabel", "Label": text, "LanguageCode": LANG}],
    }


def plural(display: str) -> str:
    return display + ("es" if display.endswith(("s", "ch", "sh", "x")) else "s")


class StepSkipped(Exception):
    """A step cannot run yet because something must be done by hand first. The message says what."""


# Power Platform admin APIs: host -> the resource its token is issued for.
ADMIN_RESOURCES = {
    "api.bap.microsoft.com": "https://service.powerapps.com/",
    "api.powerapps.com": "https://service.powerapps.com/",
    "api.flow.microsoft.com": "https://service.flow.microsoft.com/",
}


class Dataverse:
    def __init__(self, env_url: str, token: str, solution: str = SOLUTION["uniquename"], refresh_token: str | None = None):
        self.env_url = env_url.rstrip("/")
        self.base = self.env_url + "/api/data/v9.2/"
        self.token = token
        self.solution = solution
        self.refresh_token = refresh_token  # in memory only
        self._admin_tokens: dict[str, str] = {}
        self._environment: dict | None = None

    # ------------------------------------------------------------------------------------------------------------------
    # Power Platform admin APIs (need the browser sign-in; with --token they report "not available")

    def admin_get(self, url: str) -> dict | None:
        """GET on a Power Platform admin API (BAP, Power Apps, Flow); None when no refresh token or not found."""
        token = self._admin_token(urllib.parse.urlparse(url).hostname or "")
        if token is None:
            return None
        req = urllib.request.Request(url.replace(" ", "%20"), headers={"Authorization": "Bearer " + token, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                return json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise RuntimeError(f"GET {url.split('?')[0]} -> {e.code}: {e.read().decode(errors='replace')[:300]}") from None

    def admin_post(self, url: str, body: dict) -> None:
        """POST on a Power Platform admin API; raises when no refresh token or the call fails."""
        token = self._admin_token(urllib.parse.urlparse(url).hostname or "")
        if token is None:
            raise RuntimeError("the admin APIs need the browser sign-in")
        req = urllib.request.Request(
            url,
            data=json.dumps(body).encode(),
            headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=120):
                pass
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"POST {url.split('?')[0]} -> {e.code}: {e.read().decode(errors='replace')[:300]}") from None

    def _admin_token(self, host: str) -> str | None:
        resource = ADMIN_RESOURCES.get(host)
        if resource is None or self.refresh_token is None:
            return None
        if resource not in self._admin_tokens:
            got = refresh_access(self.refresh_token, resource + ".default offline_access")
            self.refresh_token = got.get("refresh_token", self.refresh_token)
            self._admin_tokens[resource] = got["access_token"]
        return self._admin_tokens[resource]

    def environment(self) -> dict | None:
        """This environment's admin record (id, type, group), found by its instance URL."""
        if self._environment is None:
            try:
                listing = self.admin_get(
                    "https://api.bap.microsoft.com/providers/Microsoft.BusinessAppPlatform/environments?api-version=2021-04-01"
                )
            except RuntimeError as exc:  # an admin API refusing must not stop a build
                print(f"NOTE    environment details not available: {str(exc)[:200]}")
                return None
            for env in (listing or {}).get("value", []):
                url = ((env.get("properties") or {}).get("linkedEnvironmentMetadata") or {}).get("instanceUrl", "")
                if url.rstrip("/").lower() == self.env_url.lower():
                    self._environment = env
                    break
        return self._environment

    def connections(self, api_name: str) -> list[dict]:
        """Connections of one connector in this environment (e.g. shared_teams), newest first."""
        env = self.environment()
        if env is None:
            return []
        try:
            listing = self.admin_get(
                f"https://api.powerapps.com/providers/Microsoft.PowerApps/apis/{api_name}/connections"
                f"?api-version=2016-11-01&$filter=environment eq '{env['name']}'"
            )
        except RuntimeError as exc:
            print(f"NOTE    connections of {api_name} not available: {str(exc)[:200]}")
            return []
        rows = (listing or {}).get("value", [])
        return sorted(rows, key=lambda c: (c.get("properties") or {}).get("createdTime", ""), reverse=True)

    def assign_connection(self, reference: str, api_name: str) -> str | None:
        """Give a connection reference a connection when it has none: the one Connected connection of that connector
        (or the newest, if several). Returns the connection id, or None when a person must create one first."""
        row = self.first(
            f"connectionreferences?$select=connectionreferenceid,connectionid&$filter=connectionreferencelogicalname eq '{reference}'"
        )
        if row is None:
            return None
        if row.get("connectionid"):
            return row["connectionid"]
        usable = [
            c
            for c in self.connections(api_name)
            if any(st.get("status") == "Connected" for st in (c.get("properties") or {}).get("statuses", []))
        ]
        if not usable:
            return None
        connection_id = usable[0]["name"]
        self.update("connectionreferences", row["connectionreferenceid"], {"connectionid": connection_id})
        print(f"connection ref  {reference}: assigned connection {connection_id} ({len(usable)} usable)")
        return connection_id

    def call(
        self,
        method: str,
        path: str,
        body: dict | None = None,
        in_solution: bool = True,
        headers: dict[str, str] | None = None,
        raw: bytes | None = None,
    ) -> tuple[int, dict | None]:
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        url = self.base + urllib.parse.quote(path, safe="/?=&$'(),:@")
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header("Authorization", "Bearer " + self.token)
        req.add_header("Accept", "application/json")
        req.add_header("OData-MaxVersion", "4.0")
        req.add_header("OData-Version", "4.0")
        if raw is not None:
            req.add_header("Content-Type", "application/octet-stream")
        elif body is not None:
            req.add_header("Content-Type", "application/json; charset=utf-8")
        if in_solution and method == "POST":
            req.add_header("MSCRM.SolutionUniqueName", self.solution)
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                content = resp.read()
                if content:
                    return resp.status, json.loads(content)
                entity_id = resp.headers.get("OData-EntityId", "")
                match = re.search(r"\(([0-9a-fA-F-]{36})\)", entity_id)
                return resp.status, ({"id": match.group(1)} if match else None)
        except urllib.error.HTTPError as e:
            content = e.read().decode(errors="replace")
            if e.code == 404:
                return 404, None
            try:
                message = json.loads(content)["error"]["message"]
            except Exception:  # noqa: BLE001
                message = content[:500]
            raise RuntimeError(f"{method} {path} -> {e.code}: {message}") from None

    def get(self, path: str) -> dict | None:
        status, res = self.call("GET", path, in_solution=False)
        return res if status == 200 else None

    def get_all(self, path: str) -> list[dict]:
        """GET with paging; returns every row of a collection."""
        rows: list[dict] = []
        status, res = self.call("GET", path, in_solution=False)
        while status == 200 and res:
            rows.extend(res.get("value", []))
            next_link = res.get("@odata.nextLink")
            if not next_link:
                break
            status, res = self.call("GET", next_link[len(self.base) :], in_solution=False)
        return rows

    def first(self, path: str) -> dict | None:
        res = self.get(path)
        return res["value"][0] if res and res.get("value") else None

    def exists(self, path: str) -> bool:
        try:
            status, _ = self.call("GET", path, in_solution=False)
        except RuntimeError as exc:
            if "-> 400" in str(exc) and "find" in str(exc).lower():
                return False  # metadata key lookups answer 400 "Could not find" on some versions
            raise
        return status == 200

    def create(self, entity_set_name: str, body: dict, in_solution: bool = False) -> str:
        _, res = self.call("POST", entity_set_name, body, in_solution=in_solution)
        if not res or "id" not in res:
            raise RuntimeError(f"POST {entity_set_name} returned no id")
        return res["id"]

    def update(self, entity_set_name: str, row_id: str, body: dict) -> None:
        self.call("PATCH", f"{entity_set_name}({row_id})", body, in_solution=False)

    def upload_file(self, entity_set_name: str, row_id: str, column: str, file_name: str, content: bytes) -> None:
        """Single-request upload into a file column (documented for files up to 128 MB)."""
        self.call(
            "PATCH",
            f"{entity_set_name}({row_id})/{column}",
            in_solution=False,
            headers={"x-ms-file-name": file_name},
            raw=content,
        )

    def publish_all(self) -> None:
        self.call("POST", "PublishAllXml", {}, in_solution=False)

    def whoami(self) -> str:
        try:
            _, who = self.call("GET", "WhoAmI", in_solution=False)
        except RuntimeError as exc:
            if "-> 401" in str(exc):
                raise SystemExit(
                    f"Signed in as {token_account(self.token)}, but {self.env_url} does not accept that account. "
                    "Run again and pick the account that is a user in this environment."
                ) from None
            raise
        return who["UserId"]


# ----------------------------------------------------------------------------------------------------------------------
# Sign-in


def refresh_access(refresh_token: str, scope: str) -> dict:
    body = urllib.parse.urlencode(
        {"client_id": CLIENT_ID, "grant_type": "refresh_token", "refresh_token": refresh_token, "scope": scope}
    ).encode()
    try:
        with urllib.request.urlopen("https://login.microsoftonline.com/organizations/oauth2/v2.0/token", body) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Token refresh for {scope.split()[0]} failed: {e.read().decode(errors='replace')[:300]}") from None


def browser_login(env_url: str, account: str | None = None) -> tuple[str, str | None]:
    """Interactive browser sign-in (authorization code + PKCE on a localhost redirect), the same flow as `az login`.
    Returns the access and refresh tokens; `account` pre-fills the sign-in page and any other account is refused."""
    # With an account, sign in to its own tenant: a browser already signed in to another tenant cannot answer for it.
    tenant = account.split("@", 1)[1] if account and "@" in account else "organizations"
    authority = f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/"
    scope = env_url.rstrip("/") + "/.default openid offline_access"
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(48)).rstrip(b"=").decode()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    state = secrets.token_urlsafe(16)
    received: dict[str, str] = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self) -> None:  # noqa: N802
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            received.update({k: v[0] for k, v in query.items()})
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(b"<html><body style='font-family:sans-serif'><h2>Signed in. You can close this tab.</h2></body></html>")

        def log_message(self, *args: object) -> None:
            return

    server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
    redirect_uri = f"http://localhost:{server.server_port}/"
    params = {
        "client_id": CLIENT_ID,
        "response_type": "code",
        "redirect_uri": redirect_uri,
        "scope": scope,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "state": state,
        "prompt": "select_account",
    }
    if account:
        params["login_hint"] = account
    url = authority + "authorize?" + urllib.parse.urlencode(params)
    print()
    print("A browser tab is opening for sign-in. If it does not, open this URL:")
    print(url)
    print()
    webbrowser.open(url)
    while "code" not in received and "error" not in received:
        server.handle_request()
    server.server_close()
    if "error" in received:
        raise SystemExit(f"Sign-in failed: {received.get('error')}: {received.get('error_description', '')}")
    if received.get("state") != state:
        raise SystemExit("Sign-in failed: state mismatch")

    body = urllib.parse.urlencode(
        {
            "client_id": CLIENT_ID,
            "grant_type": "authorization_code",
            "code": received["code"],
            "redirect_uri": redirect_uri,
            "code_verifier": verifier,
            "scope": scope,
        }
    ).encode()
    try:
        with urllib.request.urlopen(authority + "token", body) as resp:
            got = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Token request failed: {e.read().decode(errors='replace')[:400]}") from None
    token = got["access_token"]
    who = token_account(token)
    print(f"signed in as {who}")
    if account and not who.lower().startswith(account.lower() + " "):
        raise SystemExit(f"Signed in as {who}, but --account is {account}. Run again and pick {account}.")
    return token, got.get("refresh_token")


def token_account(token: str) -> str:
    """The account and tenant a token was issued to, read from its payload (no verification; for messages only)."""
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError):
        return "an unknown account"
    return f"{claims.get('upn') or claims.get('preferred_username') or claims.get('unique_name') or '?'} (tenant {claims.get('tid', '?')})"


# ----------------------------------------------------------------------------------------------------------------------
# Step scaffolding


def parser(description: str) -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=description)
    p.add_argument("--env-url", default=os.environ.get("TA_ENV_URL"), help="https://<org>.crm.dynamics.com (or TA_ENV_URL)")
    p.add_argument("--token", default=os.environ.get("TA_TOKEN"), help="Access token (or TA_TOKEN); otherwise browser sign-in")
    p.add_argument(
        "--account", default=os.environ.get("TA_ACCOUNT"), help="Account to sign in with, e.g. you@tenant.onmicrosoft.com (or TA_ACCOUNT)"
    )
    p.add_argument("--dry-run", action="store_true", help="Print what the step would do, without signing in")
    return p


def connect(args: argparse.Namespace) -> Dataverse:
    if not args.env_url:
        raise SystemExit("--env-url is required (or set TA_ENV_URL)")
    token, refresh = (args.token, None) if args.token else browser_login(args.env_url, getattr(args, "account", None))
    dv = Dataverse(args.env_url, token, refresh_token=refresh)
    print(f"signed in to {dv.env_url}, user id {dv.whoami()}")
    return dv


def run_step(step: Callable[[Dataverse], None], description: str, plan: Callable[[], None] | None = None) -> None:
    """Standard `main()` for a step: parse args, print the plan, sign in, run, report."""
    args = parser(description).parse_args()
    if plan:
        plan()
    if args.dry_run:
        return
    try:
        step(connect(args))
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)
