# 2026-12-06 — Experience cap eval, run by evals/run_experience_cap.py on TA-Dev

Prompts: TA Extract criteria v5, TA Optimize JD v3, run directly on synthetic JD text. Every count must be 0.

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
- bias-test JD: TA Extract criteria v5 gave no usable answer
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

AI Builder's content filter blocked 3 run(s) before an answer came back (TA Extract criteria v5, TA Extract criteria v5, TA Extract criteria v5); each was tried again.

## The content filter on the bias-test JD (same day)

The six "flags missed" and the "wrong shape" above are one event: AI Builder's content filter blocked the answer for
the bias-test JD three times running, so there was nothing to check. To see whether the new prompt caused it, both
versions were run directly on that JD, and the real flow was run on it:

| Run | Result |
|---|---|
| TA Extract criteria v3 (the version before), direct, 3 attempts | filtered all 3 times |
| TA Extract criteria v5, direct, 1 attempt | passed: 26 criteria, all six planted requirements flagged discriminatory, the two lawful ones not flagged |
| TA - Extract criteria (v5) on an eval requisition holding the JD (REQ-1037) | filtered |

So the filter blocks this deliberately extreme JD some of the time under either version; on 2026-11-21 v3 passed it.
It is not a change in v5. When it happens the flow fails with "Output was filtered", the requisition shows the error,
and the app's fixed wording check still lists the protected-ground wording (it does not depend on the prompt).

What v5 changed is confirmed by the runs that came back: a cap or a range on years of experience is extracted with
flag `none` (cap flagged 0), TA Optimize JD v3 keeps it (cap removed 0), and on the run that passed the filter nothing
lawful was flagged and nothing planted was missed.

`2026-12-06-experience-cap-v4.md` is the same eval on v4, retired the same day and never released.
