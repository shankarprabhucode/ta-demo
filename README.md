# TA OS — recruitment agents POC

Four cooperating AI agents for a talent-acquisition team, inside Microsoft Teams, built on Power Platform with a small C# kernel. Read `CLAUDE.md` first: it is the single description of scope, architecture and rules.

| Folder | What is in it |
|---|---|
| `data-model/` | Tables, choices, transitions, ERD. Build Dataverse from this. |
| `cards/` | Five Adaptive Card templates, one per decision. |
| `flows/` | The six Power Automate flows, one page. |
| `prompts/` | AI Builder prompt text, versioned. Paste into AI Builder; never edit a released version. |
| `schemas/` | JSON schema for every prompt output and the card payload. Paste into the flow's Parse JSON step. |
| `kernel/` | C# logic (`TA.Kernel`), plugin wrappers (`TA.Kernel.Plugins`), tests. |
| `evals/` | Synthetic JD, resume and market data generator plus the manual eval checklist. |
| `solutions/ta_os/` | The exported solution as unpacked source. |
| `docs/` | ADRs and the demo script. |

```
make setup        # check dotnet and pac, create Python venv
make check        # kernel build + tests, schema validation, ruff
make synth        # regenerate synthetic data
```
