# 2026-11-25: intake screening on TA-Dev (ADR 0012, 0013)

Environment: TA-Dev (org9ee5b092). Kernel kernel-0.4.0. Synthetic candidates and resumes only; the watchlist is the
synthetic sample in `docs/demo/demo-pack/4 - Watchlists` (invented organisations).

## Watchlist on the candidate (ta_CheckWatchlist, no arguments)

5 candidates with a redacted resume checked against the India employer sample (3 entries):

| Candidate | Status | Hit |
|---|---|---|
| C-1013 | Match | Demo Finance Co, resume line "Demo Finance Co, 2022 to 2024" |
| C-1018 | Clear | |
| C-1021 | Match | Demo Finance Co |
| C-1022 | Match | Demo Finance Co |
| C-1023 | Match | Demo Finance Co |

Expected: every synthetic resume that lists the invented employer "Demo Finance Co" (evals/synthetic/generate.py) is a
Match with its line; C-1018's does not list it. No false positive from the other two entries.

## Open requisition fit (TA - Match open requisitions, TA Match evidence v2 unchanged, ta_VerifyFit)

C-1013 (applied to REQ-1005 and REQ-1033). 12 open requisitions with locked criteria; 9 not applied to were matched,
newest first, in one run (about 2 minutes).

| Requisition | Kernel queue | Note |
|---|---|---|
| REQ-1020 (Senior data engineer) | Mixed | Spark partly met, dimensional modelling and public cloud met, every quote verified |
| REQ-1019, REQ-1023 (cloud infrastructure) | Unclear | at least one must-have unclear |
| REQ-1001, REQ-1022 (AWS Connect) | Unclear | Connect and Lambda unclear, no quote; IaC partly met with a verified quote |
| REQ-1003, REQ-1004, REQ-1021 (product manager), REQ-1006 (HR) | Unclear | nothing verified, as expected for a data engineer |

The best fit for a data engineer's resume is the data engineering requisition; unrelated roles are Unclear. No score
or ranking is stored; the queue labels are the screening rules'.

Seen: on REQ-1019 and REQ-1023 the prompt marked "Proficiency in scripting with PowerShell" Met with a verified quote
about Python services. The quote is verbatim, so the kernel keeps it; the verdict is the prompt's judgement, as in Run
matching. Same prompt, same limitation; the recruiter reads the quote before adding the candidate. A stricter evidence
rule in the criteria, or a prompt v3, would address it (not changed here).
