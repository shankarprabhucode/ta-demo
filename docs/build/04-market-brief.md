# Build step 4: market brief (criteria locked → brief → card)

What it proves: when criteria lock, the market agent builds a sourced, confidence-labelled brief from the synthetic dataset and the recruiter acknowledges it in Teams. Nothing about candidates is read. About 45 minutes.

## A. Load the dataset (5 minutes)

```
.venv/bin/python provision/05_market_data.py --env-url https://<org>.crm.dynamics.com
```

56 rows land in **Market data points**. Check one in the app: Role `Senior data engineer`, Level `Senior`, Location `Toronto`, Metric `Median pay`, Value, Currency `CAD`, Source name, As of.

## B. The prompt (10 minutes)

AI hub, Prompts, Create a prompt. Name `TA Market brief v1`. Paste the body of `prompts/market-brief.v1.md`. Two text inputs: `query_json` between the QUERY markers and `datapoints_json` between the DATA markers. Output JSON. Test with:

query_json
```
{"role":"Senior data engineer","level":"Senior","location":"Toronto","skills":["Spark","dbt","Terraform","Python"]}
```

datapoints_json (copy three or four rows from the app, using the row id as `id`)
```
[{"id":"<guid>","role":"Senior data engineer","level":"Senior","location":"Toronto","metric":"Median pay","value":118000,"currency":"CAD","source_name":"Synthetic survey A","as_of":"2026-04-01"}]
```

Expect 3 to 8 findings, each with a `datapoint_id` copied from the data, a category and a confidence.

## C. The flow (30 minutes)

Solutions, TA OS, New, Automation, Cloud flow, Automated. Name `TA - Criteria locked - Build market brief`.

| Step | Action | Settings |
|---|---|---|
| 1 | Dataverse **When a row is added, modified or deleted** | Change type **Modified**, Table **Requisitions**, Scope Organization, Select columns `ta_status`, Filter rows `ta_status eq 710000002` (Criteria locked) |
| 2 | Dataverse **Get a row by ID** | Users, Row ID = trigger `Recruiter (Value)` |
| 3 | Dataverse **List rows** | Criteria, Filter rows `_ta_criteriaversion_value eq <trigger Current criteria version value> and ta_criteriontype eq 710000000 and ta_includedinlock eq true` |
| 4 | **Select** | From step 3 value, Map: `Name` only (switch to text mode and enter `item()?['ta_name']`). This is the skills list |
| 5 | **Compose** `query` | `{"role": "<trigger Name>", "level": "<trigger Level>", "location": "<trigger Location>", "skills": <body('Select')>}` |
| 6 | Dataverse **List rows** | Market data points, Filter rows `ta_role eq '<trigger Name>'`. (Role names in the dataset equal the requisition names used in the demo: `Senior data engineer`, `Product manager`) |
| 7 | **Select** `datapoints` | From step 6 value. Map: `id` = `item()?['ta_marketdatapointid']`, `role`, `level`, `location`, `skill`, `metric` = `item()?['ta_metric@OData.Community.Display.V1.FormattedValue']`, `value`, `currency`, `source_name`, `as_of` |
| 8 | AI Builder **Create text with GPT using a prompt** | `TA Market brief v1`; query_json = `string(outputs('query'))`, datapoints_json = `string(body('datapoints'))` |
| 9 | **Parse JSON** | Content = step 8 Text; Schema = `schemas/market-brief.v1.json` |
| 10 | Dataverse **Add a new row** | Market briefs: Name `<Requisition code> market brief v1`, Requisition, Criteria version = trigger Current criteria version, Version 1, Version status **Draft**, Query summary = `string(outputs('query'))`, Prompt version `TA Market brief v1`, Model, Correlation id |
| 11 | **Apply to each** over step 9 `findings` | **Condition**: `contains(string(body('datapoints')), items('Apply_to_each')?['datapoint_id'])`. Yes: Dataverse **Add a new row** Market findings: Name = `text`, Requisition, Market brief = step 10 id, Category = expression A, Confidence = expression B, Source data point = `/ta_marketdatapoints(<datapoint_id>)`, Citation = `datapoint_id`. No: nothing (the finding is dropped) |
| 12 | Teams **Post adaptive card and wait for a response** | Flow bot, chat with the recruiter (step 2 Primary Email). Message = `cards/market-brief.json` with placeholders filled: reqCode, roleTitle, version 1, querySummary = `string(outputs('query'))`, guardResult `Passed` (the flow only read requisition fields and criterion names), findingsText = Select over findings mapping `- ` + text + ` [` + confidence + `, ` + category + `]`, joined with newlines; asOf = today; briefUrl = app URL; reqId, artifactId = step 10 id, correlationId |
| 13 | After the response | Dataverse **Update a row** Market briefs: Version status **Acknowledged**, Acknowledged at `utcNow()`. **Add a new row** Activity logs: Kind **Decision**, Action `Acknowledge`, Artifact `Market brief`, Artifact version 1, Source **Card** |

Expression A (category):
```
if(equals(items('Apply_to_each')?['category'],'availability'),710000000,
 if(equals(items('Apply_to_each')?['category'],'pay'),710000001,710000002))
```
Expression B (confidence):
```
if(equals(items('Apply_to_each')?['confidence'],'high'),710000000,
 if(equals(items('Apply_to_each')?['confidence'],'medium'),710000001,710000002))
```

## D. Test

1. On REQ-0001 set the status to Criteria locked (lock from the criteria card, or for a quick test edit the Status column in the app).
2. Run history green. Market briefs subgrid shows v1 with findings; each finding has a Source data point.
3. The recruiter's Flow bot chat shows the market-brief card. Acknowledge it; the brief turns Acknowledged and the Activity log has the decision.
4. Open a finding: its text should be supported by the data point it cites (open the lookup). A finding that invented a number is a prompt problem; note it in `evals/results/`.

## What the outbound guard is in the POC

The flow reads only Requisition (name, level, location) and Criterion names, and stores exactly what it sent in Query summary. It never lists Candidate or Resume rows. That is the whole guard until the kernel adds a checked one.
