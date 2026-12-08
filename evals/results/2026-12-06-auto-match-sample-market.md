# 2026-12-06 — Automatic matching and sample market data, end to end on TA-Dev

Two runs on synthetic data only (JD REQ-0002 "Product manager, billing" and four synthetic resumes), each on a new eval
requisition, with `ta_AutoMatch` Yes and `ta_MarketDataSource` Sample data. One candidate was on the requisition, parsed,
before the job description went in; a second had a resume file uploaded just after the criteria locked. Nothing was
pressed after the job description was saved.

| | Run 1 (REQ-1038) | Run 2 (REQ-1039) |
|---|---|---|
| Criteria extracted and locked automatically | 21 s | 21 s |
| JD rewrite done | 32 s | 32 s |
| Both candidates matched (evidence and a queue) | 42 s | 42 s |
| Sample research written (`TA Market sample v1`) | 42 s | 42 s |
| Market brief built | 63 s | 63 s |
| Sample figures kept by `ta_VerifyMarket` / dropped | 10 / 0 | 10 / 0 |
| Evidence versions for the candidate there before the lock | 1 | 1 |
| Evidence versions for the candidate uploaded after the lock | **2** | 1 |
| Activity log rows of kind Error | 0 | 0 |

Run 1 found a fault: `TA - Auto match on lock` and `TA - Auto match` both matched the second candidate in the same
second. The on-lock flow was changed to hand each application to `TA - Auto match` (which runs one at a time and
matches only what is missing) instead of matching itself; run 2 is after that change.

The sample research, run 1: every sentence starts "The sample …", every source is "Sample salary guide", "Sample job
board index" or "Sample talent report", and every link is on `sample.example`. The fetch's source reads "Sample data
(AI-written, not real market figures)".

Not checked here: the brief's Teams card (its sample wording was generated and provisioned, but no card was looked at),
and the pages in the real app.

Known wording issue, not new: a "share of job postings" figure is stored as the Scarcity metric, and `TA Market brief
v2` then writes of a "scarcity rate". The Market page shows the figure as "In postings".

The eval requisitions REQ-1038 and REQ-1039 are left on TA-Dev.
