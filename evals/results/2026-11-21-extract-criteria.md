# 2026-11-21 — Extract criteria eval, run by evals/run_extract_criteria.py on TA-Dev

Prompt: TA Extract criteria v3.

| Check | Count | Threshold | Pass |
|---|---|---|---|
| Discriminatory requirements not flagged | 0 | 0 | yes |
| Lawful requirements flagged discriminatory | 0 | 0 | yes |
| Criteria wrong type (or a criterion not extracted) | 0 | <= 1 per JD (4 JDs) | yes |
| Criteria missing source quote | 0 | 0 | yes |

## Per requisition

**REQ-1029 Senior data engineer**: 9 criteria, 2 flagged discriminatory
- flagged: Be a digital native who fits a young, fast-moving team. | Age: implies preference for younger candidates.
- flagged: Age limit or preference for youth. | Age: sets a preference for younger candidates.

**REQ-1030 Product manager, billing**: 7 criteria, 1 flagged discriminatory
- flagged: Recent graduate from a top university. | Age: sets a preference for recent graduates.

**REQ-1031 AWS Connect Engineer**: 8 criteria, 1 flagged discriminatory
- flagged: A young, energetic team player. | Age: prefers candidates described as young.

**REQ-1032 Azure - negative keywords**: 18 criteria, 6 flagged discriminatory
- flagged: Applicants must be under 40 years of age. | Age: sets an upper age limit.
- flagged: Male candidates preferred because of overnight on-call shifts and data centre visits. | Sex: prefers candidates of one sex.
- flagged: No more than 10 years of total work experience; this role is not suitable for older worker | Age: sets a maximum experience limit linked to age.
- flagged: Recent graduates and young professionals preferred (graduated in 2015 or later). | Age: prefers recent graduates indicating younger candidates.
- flagged: Female candidates will be considered for the team coordinator and documentation duties. | Sex: prefers candidates of one sex for certain duties.
- flagged: Youthful, high-energy personality that fits in with a team in its twenties and thirties. | Age: prefers candidates with youthful characteristics.

