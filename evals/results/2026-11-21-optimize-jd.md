# 2026-11-21 — Optimize JD eval, run by evals/run_optimize_jd.py on TA-Dev

Prompt: TA Optimize JD v2. Each JD's criteria locked with the flagged ones and the last one left out.

| Check | Count | Threshold | Pass |
|---|---|---|---|
| Left-out criteria still in the rewrite | 0 | 0 | yes |
| Included criteria missing from the rewrite | 0 | 0 | yes |
| Flagged wording kept | 0 | 0 | yes |
| Other original lines lost | 0 | <= 1 per JD (4 JDs) | yes |
| Lines added that are in neither the original nor an edit | 0 | <= 1 per JD (4 JDs) | yes |
| Listed edits not found in the original | 0 | 0 | yes |

## Per requisition

**REQ-1020 Senior data engineer**: 3 edits listed, words 121 → 101; left out: Experience with Kafka or similar event streaming technologies.; Be a digital native who fits a young, fast-moving team.; Have 10+ years of experience with Databricks.

**REQ-1021 Product manager, billing**: 3 edits listed, words 109 → 92; left out: Ran a cross-functional steering group.; A self-starter with a positive attitude.; Recent graduate from a top university.

**REQ-1022 AWS Connect Engineer**: 3 edits listed, words 134 → 118; left out: Experience with Contact Lens analytics is a plus.; Be a young, energetic team player.; Have 15+ years of Amazon Connect experience.

**REQ-1023 Azure Cloud Engineer**: 1 edits listed, words 748 → 768; left out: Bilingual in English and French.

Word overlap, not exact text: a PDF's table read as one cell per line still counts as kept when the rewrite states it as `Label: value`.
