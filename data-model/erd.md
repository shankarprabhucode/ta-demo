# ERD

```mermaid
erDiagram
    Requisition ||--o{ ActivityLog : logs
    Requisition ||--o{ HiringTeamMember : "team (besides the primary people)"
    Requisition ||--o{ JDVersion : has
    Requisition ||--o{ CriteriaVersion : has
    CriteriaVersion ||--o{ Criterion : contains
    JDVersion ||--o{ CriteriaVersion : "extracted from"
    Requisition ||--o{ Application : has
    Candidate ||--o{ Application : "applies as"
    Application ||--o{ Resume : has
    Application ||--o{ EvidenceVersion : "judged in"
    CriteriaVersion ||--o{ EvidenceVersion : "judged against"
    EvidenceVersion ||--o{ EvidenceItem : contains
    Criterion ||--o{ EvidenceItem : "evidence for"
    Requisition ||--o{ InterviewKit : has
    CriteriaVersion ||--o{ InterviewKit : "built from"
    InterviewKit ||--o{ KitQuestion : contains
    Application ||--o{ KitQuestion : "probes for"
    Application ||--o{ Scorecard : "rated in"
    Application ||--o{ ActivityLog : "moves and outcome"
    Scorecard ||--o{ ScorecardItem : contains
    Requisition ||--o{ MarketBrief : has
    MarketBrief ||--o{ MarketFinding : contains
    MarketDataPoint ||--o{ MarketFinding : cites
```

## Version chain in the demo

1. JD v1 (original) → criteria v1 (Draft → Proposed) → hiring manager requests changes → edits → locks criteria v1.
2. Criteria v1 → JD v2 (optimized, Proposed → Approved); market brief v1 (Acknowledged).
3. Resumes → evidence v1 per application against criteria v1 → queues. A candidate added to a second requisition
   (Add existing candidate) gets a second application there, screened against that requisition's criteria only.
4. Hiring manager reopens criteria → criteria v2 locked → candidates retriaged → evidence v2; criteria v1, evidence v1, brief v1 become Superseded.
5. Kit v1 from criteria v2 → scorecards → outcomes.
