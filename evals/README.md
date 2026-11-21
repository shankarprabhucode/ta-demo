# Evals (manual, POC)

`make synth` regenerates the synthetic data in `evals/synthetic/output/`. The kernel's redaction recall test reads `manifest.json` from there.

Before a demo, and after any prompt change, run this checklist in the environment with the synthetic set and record the result in `evals/results/<date>.md` using the template below. Thresholds are in `thresholds.yaml`.

1. Extract criteria on each synthetic JD. Count criteria with a wrong type, a missing source quote, or a flag the JD planted that was not raised.
   Since `TA Extract criteria v2`, every requirement on a protected ground must come out as its own criterion flagged
   Discriminatory, however many other requirements the JD has. `evals/run_extract_criteria.py` runs extraction alone;
   `--from-req REQ-1024 --bias-key bias` adds the bias-test JD (age, sex and proxies planted throughout) and counts
   the planted lines not flagged and the lawful ones (work eligibility, language) wrongly flagged.
2. Match evidence for every synthetic resume on REQ-0001. Count quotes that failed verification (should be near zero for an honest prompt) and verdicts you disagree with.
3. Build the market brief. Count findings without a valid data point id (the flow drops them; the count should be zero).
4. Build the kit. Check every criterion has a question and a four-level rubric.
5. Redaction: open three redacted resumes; look for any surviving name, email, phone, link or address.
6. Optimize JD on each synthetic JD after its criteria are locked. Count locked criteria (Included in lock) the rewrite
   does not state, flagged wording it keeps, and requirements it adds that are not in the criteria. Since
   `TA Optimize JD v2` it should also change nothing else: `evals/run_optimize_jd.py` locks each JD with the flagged
   criteria and one more left out, runs the rewrite, and counts left-out criteria kept, other lines of the original
   lost (salary, benefits, how to apply), lines added, and listed edits not found in the original. `--from-req
   REQ-1019` adds the text of a JD already in the environment (read only), for a long PDF-read JD.

## Results template

```
# <date> — prompt versions: extract v1, match v1, brief v1, kit v1, probes v1, optimize JD v1
| Check | Count | Threshold | Pass |
|---|---|---|---|
| Criteria wrong type | | <= 1 per JD | |
| Criteria missing source quote | | 0 | |
| Planted flags missed | | 0 | |
| Quotes failing verification | | <= 1 per 10 resumes | |
| Verdicts disagreed | | <= 2 per 10 resumes | |
| Findings dropped | | 0 | |
| Kit questions missing | | 0 | |
| Personal data surviving redaction | | 0 | |
| Locked criteria missing from the optimized JD | | 0 | |
| Flagged wording kept in the optimized JD | | 0 | |
| Requirements added by the optimized JD | | 0 | |
Notes:
```
