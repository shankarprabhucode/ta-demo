# Prompts

Copies of every AI Builder prompt, one file per version. The AI Builder prompt name is the file name without the extension, with spaces: `extract-criteria.v1.md` is `TA Extract criteria v1`.

Rules: never edit a released version, add `v2`; every prompt ends with the JSON shape it must return, and the matching schema in `schemas/` is pasted into the flow's Parse JSON step; JD and resume text arrive as an input parameter and are shown inside a delimited block, never as instructions.

| Prompt | Inputs | Output schema |
|---|---|---|
| `extract-criteria.v1.md` | `jd_text` | `schemas/extract-criteria.v1.json` (retired 2026-11-21: its 8 + 5 cap dropped discriminatory requirements unseen) |
| `extract-criteria.v2.md` | `jd_text` | `schemas/extract-criteria.v2.json` (retired 2026-11-21: quoting the discriminatory wording made the content filter block the whole answer) |
| `extract-criteria.v3.md` | `jd_text` | `schemas/extract-criteria.v3.json`: every protected-ground requirement extracted and flagged outside the 8 + 5 cap, described neutrally with only the first words quoted, so the content filter passes it; up to 30 criteria |
| `optimize-jd.v1.md` | `jd_text`, `criteria_json` | `schemas/optimize-jd.v1.json` (retired 2026-11-21: rewrote far more than the criteria needed) |
| `optimize-jd.v2.md` | `jd_text`, `criteria_json` (with each criterion's `source`) | `schemas/optimize-jd.v2.json`: fewest changes, everything else word for word, one structured entry per edit |
| `market-brief.v1.md` | `query_json`, `datapoints_json` | `schemas/market-brief.v1.json` (retired: synthetic dataset) |
| `market-fetch.v1.md` | `query_json`, `research_text` | `schemas/market-fetch.v1.json` (ADR 0008) |
| `market-brief.v2.md` | `query_json`, `datapoints_json` | `schemas/market-brief.v2.json` (ADR 0008) |

`agent/market-research.v1.txt` is not an AI Builder prompt: it is the research message the agent tool
`TA - Agent market research request` hands the TA OS assistant, with `{query_json}` filled in by the flow (ADR 0008).
| `match-evidence.v1.md` | `resume_text`, `criteria_json` | `schemas/match-evidence.v1.json` (retired 2026-11-20) |
| `match-evidence.v2.md` | `resume_text`, `criteria_json` | `schemas/match-evidence.v2.json`: stricter `partly_met` and `unclear`, durations count toward years (`evals/results/2026-11-20-prompts-c.md`) |
| `interview-kit.v1.md` | `criteria_json` | `schemas/interview-kit.v1.json` |
| `probes.v1.md` | `gaps_json` | `schemas/probes.v1.json` |
| `assistant-answer.v1.md` | `question`, `history_json`, `facts_json` (people as tokens, candidates as codes; no resume text) | `schemas/assistant-answer.v1.json` (retired 2026-11-28: answers only) |
| `assistant-answer.v2.md` | the same three | `schemas/assistant-answer.v2.json` (retired 2026-11-29, never released: the draft's `title` was mixed up with the reply's `title`, giving role titles like "Senior data engineer draft ready to check") |
| `assistant-answer.v3.md` | the same three | `schemas/assistant-answer.v3.json` (retired 2026-11-30: named the app TA OS) |
| `assistant-answer.v4.md` | the same three | `schemas/assistant-answer.v4.json`: v3 with the app named GTAOS, nothing else changed: the in-app assistant's answer, and the role, grade and location of a new requisition when one is asked for (ADR 0018, ADR 0019); called by `TA - App assistant answer` |
