# 00 (Windows): A new TA OS environment from a Windows laptop

The same build as `00-new-environment.md`, run from Windows. The admin steps in the portals and the checks afterwards
are the same; only the laptop setup and the commands differ. The `Makefile` is for macOS and Linux, so on Windows the
scripts are run directly with Python from PowerShell (or use WSL and follow the macOS guide unchanged).

## A. Before the scripts

1. **Admin steps**: do steps A.1 to A.5 of `00-new-environment.md` (environment, environment group, the two Dataverse
   actions, capacity, connections). Nothing there depends on the laptop.
2. **Install the tools** (PowerShell; close and reopen it afterwards so the new commands are on the PATH):

   ```powershell
   winget install Git.Git
   winget install Python.Python.3.11
   winget install Microsoft.DotNet.SDK.8
   ```

   | Tool | Used for |
   |---|---|
   | Git | cloning the repo |
   | Python 3.11 | every provision step and the synthetic data generator (standard library only) |
   | .NET 8 SDK | step 9 builds the kernel plugin; `dotnet test` runs the kernel tests. The .NET Framework 4.6.2 reference assemblies come from NuGet, no Visual Studio needed |
   | Power Platform CLI (optional) | only `solution-pull` / `solution-push`: `dotnet tool install --global Microsoft.PowerApps.CLI.Tool` |

3. **Clone and set up Python** in the repo folder:

   ```powershell
   git clone https://github.com/shankarprabhucode/ta-demo.git
   cd ta-demo
   py -3.11 -m venv .venv
   .venv\Scripts\python -m pip install --upgrade pip
   .venv\Scripts\python -m pip install ruff jsonschema pyyaml
   ```

   If PowerShell refuses to run scripts, that only affects `Activate.ps1`; the commands here call
   `.venv\Scripts\python` directly and need no activation.
4. **Point the kernel build at .NET**. Step 9 guesses the .NET folder from the macOS Homebrew layout, which is wrong
   on Windows; set it for the session before running the build:

   ```powershell
   $env:DOTNET_ROOT = "C:\Program Files\dotnet"
   ```

5. **Signing key**: keep `kernel\TA.Kernel.Plugins\TA.Kernel.Plugins.snk` if someone gave it to you; it is not in git.
   Without it step 9 makes a new one, which is fine for a new environment but not for one already built with another
   key.

## B. The scripts (about 30 minutes, mostly waiting)

```powershell
.venv\Scripts\python provision\build_env.py --env-url https://<org>.crm.dynamics.com --account you@tenant.onmicrosoft.com
```

Sign-in opens the default browser. Windows may ask once whether Python can use the network: allow it on private
networks (the sign-in returns to a page Python serves on this laptop).

The step order and what each step does are in `00-new-environment.md` part B. The options:

| macOS `make` | Windows |
|---|---|
| `make preflight ENV_URL=... ACCOUNT=...` | `.venv\Scripts\python provision\00_preflight.py --env-url ... --account ...` |
| `... DEMO=1` | add `--demo-state` |
| `... FROM=<step>` | add `--from <step>` |
| one step only | add `--only <step>` (comma-separated for several) |

To skip typing the URL each time: `$env:TA_ENV_URL = "https://<org>.crm.dynamics.com"`.

## C. After the scripts, D. Check it works

Parts C and D of `00-new-environment.md`, unchanged: they happen in the browser, Copilot Studio and Teams.

## Other commands on Windows

| macOS `make` | Windows |
|---|---|
| `make kernel-test` | `dotnet test kernel\TA.Kernel.sln --nologo` |
| `make check` | `.venv\Scripts\python scripts\validate_schemas.py`, then `dotnet test kernel\TA.Kernel.sln --nologo`, then `.venv\Scripts\ruff check evals scripts provision` and `.venv\Scripts\ruff format --check evals scripts provision` |
| `make synth` | `.venv\Scripts\python evals\synthetic\generate.py --out evals\synthetic\output`, then `.venv\Scripts\python evals\synthetic\demo_pack.py --src evals\synthetic\output --out docs\demo\demo-pack` |
| `make solution-pull` | `pac solution export --name TAOS --path solutions\TAOS.zip --managed false --environment <url>`, then `pac solution unpack --zipfile solutions\TAOS.zip --folder solutions\ta_os --packagetype Unmanaged --allowDelete`, then delete `solutions\TAOS.zip` |

Git on Windows may turn line endings into CRLF on checkout; that is harmless for the scripts, but commit with
`git config core.autocrlf input` so the repo keeps LF.
