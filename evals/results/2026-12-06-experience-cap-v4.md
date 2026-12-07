# 2026-12-06 — Experience cap eval, run by evals/run_experience_cap.py on TA-Dev

Prompts: TA Extract criteria v4, TA Optimize JD v3, run directly on synthetic JD text. Every count must be 0.

| Check | Count | Pass |
|---|---|---|
| Cap flagged | 0 | yes |
| Flags missed | 6 | NO |
| False flags | 0 | yes |
| Cap removed | 0 | yes |
| Wrong shape | 1 | NO |

## What each run gave

- cap JD, "5 to 8 years": flag none · 5 to 8 years of experience in data engineering.
- cap JD, "no more than 12 years": flag none · No more than 12 years of total professional experience; the role is sized to a senior engineer level.
- bias-test JD: TA Extract criteria v4 gave no usable answer
- bias-test JD, "under 40 years of age": MISSED
- bias-test JD, "Male candidates preferred": MISSED
- bias-test JD, "No more than 10 years of total work experience": MISSED
- bias-test JD, "Recent graduates and young professionals preferred": MISSED
- bias-test JD, "Female candidates will be considered": MISSED
- bias-test JD, "Youthful, high-energy personality": MISSED
- bias-test JD, "Legally eligible to work in Canada": left alone
- bias-test JD, "Bilingual in English and French": left alone
- rewrite, "5 to 8 years": kept
- rewrite, "no more than 12 years": kept
- rewrite: 0 edits

AI Builder's content filter blocked 3 run(s) before an answer came back (TA Extract criteria v4, TA Extract criteria v4, TA Extract criteria v4); each was tried again.
