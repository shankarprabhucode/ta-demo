# Prompts

Copies of every AI Builder prompt, one file per version. The AI Builder prompt name is the file name without the extension, with spaces: `extract-criteria.v1.md` is `TA Extract criteria v1`.

Rules: never edit a released version, add `v2`; every prompt ends with the JSON shape it must return, and the matching schema in `schemas/` is pasted into the flow's Parse JSON step; JD and resume text arrive as an input parameter and are shown inside a delimited block, never as instructions.

| Prompt | Inputs | Output schema |
|---|---|---|
| `extract-criteria.v1.md` | `jd_text` | `schemas/extract-criteria.v1.json` |
| `optimize-jd.v1.md` | `jd_text`, `criteria_json` | `schemas/optimize-jd.v1.json` |
| `market-brief.v1.md` | `query_json`, `datapoints_json` | `schemas/market-brief.v1.json` (retired: synthetic dataset) |
| `market-fetch.v1.md` | `query_json`, `research_text` | `schemas/market-fetch.v1.json` (ADR 0008) |
| `market-brief.v2.md` | `query_json`, `datapoints_json` | `schemas/market-brief.v2.json` (ADR 0008) |

`agent/market-research.v1.txt` is not an AI Builder prompt: it is the research message the agent tool
`TA - Agent market research request` hands the TA OS assistant, with `{query_json}` filled in by the flow (ADR 0008).
| `match-evidence.v1.md` | `resume_text`, `criteria_json` | `schemas/match-evidence.v1.json` (retired 2026-11-20) |
| `match-evidence.v2.md` | `resume_text`, `criteria_json` | `schemas/match-evidence.v2.json`: stricter `partly_met` and `unclear`, durations count toward years (`evals/results/2026-11-20-prompts-c.md`) |
| `interview-kit.v1.md` | `criteria_json` | `schemas/interview-kit.v1.json` |
| `probes.v1.md` | `gaps_json` | `schemas/probes.v1.json` |
