# Build step 8: the solution checker in CI

CI packs `solutions/ta_os` on every push (job `solution` in `.github/workflows/check.yml`). The checker step runs once
three repository secrets exist: an Entra app registration (a service principal) that may call the solution checker.
A person with rights in the tenant does this once. Nothing here adds access control to the TA environment; the app user
below exists only so the checker can sign in.

Locally, `make solution-check` runs the same check with your own `pac auth` sign-in, no service principal needed.

## 1. App registration (Entra admin center)

1. **Entra ID > App registrations > New registration.** Name `TA OS solution checker`, single tenant, no redirect
   URI. Note the **Application (client) ID** and the **Directory (tenant) ID**.
2. **API permissions > Add a permission > APIs my organization uses**, search `PowerApps-Advisor` and add
   **Analysis.All**. Pick **Application permissions** if it is offered, since CI signs in as the app with no user; the
   GitHub tutorial shows the Delegated one, so if CI is refused, add that as well. Then **Grant admin consent**.
3. **Certificates & secrets > New client secret**, 6 months. Copy the secret **value** now; it is shown only once.
   Never paste it into the repo, a flow or a chat (rule 2).

## 2. Application user in TA-Dev (Power Platform admin center)

4. **Environments > TA-Dev > Settings > Users + permissions > Application users > New app user.** Pick the app,
   business unit as offered. Security roles: Microsoft's troubleshooting page names **Export Customizations (Solution
   Checker)** and **Service Writer** as the minimum; use those rather than System Administrator.

## 3. Repository secrets (GitHub)

5. **shankarprabhucode/ta-demo > Settings > Secrets and variables > Actions > New repository secret**, three times:
   `PP_APP_ID` (client ID), `PP_CLIENT_SECRET` (secret value), `PP_TENANT_ID` (tenant ID).
6. Push any commit. The `solution` job's "solution checker" step now runs and fails on a Critical or High finding
   (`scripts/checker_gate.py`). The 35 Medium "possible trigger loop" warnings are expected (see
   `solutions/ta_os/README.md`).

When the secret expires, create a new one (step 3) and update `PP_CLIENT_SECRET`.

## If it fails

- `AADSTS…` on `pac auth create`: the client ID, secret or tenant is wrong, or the secret expired.
- Unauthorized or forbidden from the checker: admin consent for PowerApps-Advisor is missing (step 2), or the app user
  lacks the two roles (step 4).

Sources, checked 2026-11-20 (they differ on Application vs Delegated for Analysis.All, hence step 2's note):
[GitHub Actions for Power Platform, get started](https://learn.microsoft.com/en-ca/power-platform/alm/tutorials/github-actions-start),
[Available GitHub actions](https://learn.microsoft.com/power-platform/alm/devops-github-available-actions),
[Power Apps checker PowerShell, permissions](https://learn.microsoft.com/da-dk/powershell/powerapps/get-started-powerapps-checker),
[Solution checker common issues](https://learn.microsoft.com/power-apps/maker/data-platform/common-issues-resolutions-solution-checker).
