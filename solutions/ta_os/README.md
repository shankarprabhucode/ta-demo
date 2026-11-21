# solutions/ta_os

Unpacked source of the `TA OS` solution (unique name `TAOS`), exported from TA-Dev with `make solution-pull
ENV_URL=https://<org>.crm.dynamics.com` (Power Platform CLI 2.16, which needs .NET 10 or later; `pac auth create` once).
Do not edit these files by hand: change the environment (or `provision/`), then pull again.

`make solution-check` packs this folder and runs the solution checker, failing on a Critical or High finding. The 35
Medium "possible trigger loop" warnings on the button flows are expected: each flow writes back to the row it fires on,
and its column filter and Requested action check stop the loop. CI packs the folder on every push and runs the checker
once the `PP_APP_ID`, `PP_CLIENT_SECRET` and `PP_TENANT_ID` repository secrets are set.

To ship it to another environment: `make release ENV_URL=<this environment> VERSION=1.0.N` (a managed zip in `dist/`),
then `make deploy ENV_URL=<target> ACCOUNT=<you>`; `docs/build/09-deploy.md`. Run `provision/13_solution.py` before a
release so the agent is in the solution and this environment's app link is not.
