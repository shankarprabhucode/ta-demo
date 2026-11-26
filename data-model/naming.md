# Naming

## Publisher and solution

| Setting | Value |
|---|---|
| Publisher display name | TA OS |
| Publisher name | taos |
| Prefix | `ta` |
| Choice value prefix | 71000 |
| Solution | `TA OS` (one solution for everything) |

## Tables and columns

- Display names in sentence case, singular: `Criteria version`. Logical name is the prefix plus the name without spaces: `ta_criteriaversion`.
- Primary column is `Name` and holds a readable label such as `REQ-0042 criteria v2`.
- Lookups are named after the target table. Timestamps end in `at`. Actor columns end in `by` and point at User. Version numbers are Whole number named `Version`.
- **Candidate and Application** (ADR 0005): `ta_candidate` is the person, `ta_application` is one candidate on one requisition. Codes `C-0042` and `APP-0317`. Screens show the candidate code; within a requisition it is unique. Ids in card payloads, flow inputs and Custom API calls are application ids (`applicationId`).
- Every row written by a flow or the kernel has `Correlation id` (Text 64). Rows produced by a prompt also have `Prompt version` and `Model` (Text 64).

## Global choices

| Choice | Values |
|---|---|
| Requisition status | Draft, Criteria review, Criteria locked, Screening, Interviewing, Decision pending, Closed |
| Version status | Draft, Proposed, Locked, Published, Approved, Acknowledged, Superseded |
| Criterion type | Must have, Nice to have |
| Criterion flag | None, Vague, Untestable, Discriminatory, Inflated |
| Verdict | Met, Partly met, Unclear |
| Queue | Unscreened, Strong evidence, Mixed, Unclear, Needs review, Interview, Hold |
| Rating | 1 Below bar, 2 Partly meets, 3 Meets, 4 Exceeds |
| Confidence | High, Medium, Low |
| Finding category | Availability, Pay, Scarce skills |
| Market metric | Candidate pool, Median pay, Pay p25, Pay p75, Time to fill, Scarcity |
| Parse status | Pending, Parsed, Failed |
| Interview status | Scheduled, Feedback submitted, Cancelled |
| Log kind | Transition, Decision, Outcome, Reminder, Error, Access (who opened an original resume), Watchlist (a check found a hit, ADR 0012) |
| Action source | App, Card, Flow, Kernel |
| Question kind | Question, Probe, Screening (a recruiter screen question, ADR 0014) |
| Requested action | Extract criteria, Build market brief, Parse resume, Run matching, Build interview kit, Optimize JD, Fetch market data |
| Team role | Hiring manager, Recruiter, Coordinator |
| Inbox status | Received, Matched, Unmatched, No resume, Imported, Already applied, Dismissed, Failed |
| Video interview status | Invited, In progress, Submitted, Reviewed, Expired, Withdrawn |
| Watchlist status | Clear, Possible match, Match |
| Watchlist decision | Cleared, Confirmed |
| Watchlist | India employer, India university, USA company |
| Match status | Suggested, Added, Dismissed |
| Round type | Interview, Recruiter screen |
| Answer type | Text, Number, Yes or no, Date, Choice |
| Recommendation | Move ahead, Hold, Reject |

## Flows, prompts, cards, kernel

- Flows: `TA - <What it does>`, one per Requested action value, e.g. `TA - Extract criteria`.
- AI Builder prompts: `TA <Purpose> v<N>`, e.g. `TA Extract criteria v1`. Never edit a released prompt; create v2.
- Cards: `cards/<decision>.json`.
- Custom APIs: `ta_Redact`, `ta_Screen`, `ta_Transition`, `ta_VerifyMarket`, `ta_CheckWatchlist`, `ta_VerifyFit`.

## Demo users

Five users in the demo tenant, all system administrators on the environment. Their role is a label in the demo script, not a permission: a hiring manager, a recruiter, two panel members, a TA lead.
