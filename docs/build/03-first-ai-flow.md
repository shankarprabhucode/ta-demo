# Build step 3: the first AI flow (JD → criteria → card)

What it proves: a JD pasted into the app becomes a draft criteria list written by AI Builder, the hiring manager gets a card in Teams, and their decision is logged. About an hour.

## A. The prompt (15 minutes)

1. make.powerapps.com, left menu **AI hub** (or **AI models**), then **Prompts**, **Create a prompt** (choose "Start from blank" if asked).
2. Name: `TA Extract criteria v1`.
3. Paste the body of `prompts/extract-criteria.v1.md` into the prompt box, from "You help a recruiting team" to the JSON shape at the end, without the markdown heading.
4. Select the `{jd_text}` placeholder text in the box, delete it, and use **Add content**, **Text input**, name `jd_text`. The input chip must sit between the `<<<JD` and `JD>>>` markers.
5. Under **Output**, choose **JSON**. If it asks for a sample, paste the JSON shape line from the end of the prompt.
6. Model: leave the default, note which one it is (shown under Settings). That is the value of the `Model` column later.
7. **Test** with the text of `evals/synthetic/output/jds/REQ-0001-senior-data-engineer.md`. You should get about 8 criteria, with "digital native" flagged discriminatory and "10+ years of Databricks" flagged inflated.
8. **Save** (and "Use prompt" / publish if offered).

## B. Data to trigger it (5 minutes)

In the app: open a requisition, Case file tab, **JD versions**, **New**. Name `REQ-0001 JD v1 original`, Version `1`, Kind `Original`, Version status `Draft`, paste the JD text into **Text**. Save. Nothing happens yet; the flow comes next.

## C. The flow (40 minutes)

Solutions, TA OS, **New**, **Automation**, **Cloud flow**, **Automated**. Name `TA - JD uploaded - Extract criteria`. Trigger: Dataverse **When a row is added, modified or deleted**.

| Step | Action | Settings |
|---|---|---|
| 1 | Trigger | Change type **Added**, Table **JD versions**, Scope **Organization**, Filter rows `ta_kind eq 'Original'` |
| 2 | Dataverse **Get a row by ID** | Table Requisitions, Row ID = trigger `Requisition (Value)` |
| 3 | Dataverse **Get a row by ID** | Table Users, Row ID = step 2 `Hiring manager (Value)`. Gives the manager's email for the card |
| 4 | AI Builder **Create text with GPT using a prompt** | Prompt `TA Extract criteria v1`, jd_text = trigger `Text` |
| 5 | **Parse JSON** | Content = step 4 `Text`; Schema = paste `schemas/extract-criteria.v1.json` |
| 6 | Dataverse **Add a new row** | Table Criteria versions. Name `REQ code criteria v1`, Requisition = `/ta_requisitions(<trigger Requisition value>)`, JD version = `/ta_jdversions(<trigger JD version id>)`, Version `1`, Version status **Proposed**, Prompt version `TA Extract criteria v1`, Model = the model name from A6, Correlation id = step 2 Correlation id |
| 7 | **Apply to each** over step 5 `criteria` | Inside: Dataverse **Add a new row**, Table Criteria. Name = `text`, Requisition = same as step 6, Criteria version = `/ta_criteriaversions(<step 6 id>)`, Ordinal = `iterationIndexes('Apply_to_each')` + 1, Criterion type = expression `if(equals(items('Apply_to_each')?['type'],'must_have'),710000000,710000001)`, Definition, Evidence rule, Source quote, Flag reason mapped 1:1, Flag = expression below, Included in lock = Yes |
| 8 | Dataverse **Update a row** | Table Requisitions, Row ID = trigger Requisition value, Status **Criteria review**. Temporary: once the kernel is registered this becomes **Perform an unbound action** `ta_Transition` with Scope `Requisition`, Action `SubmitCriteria` |
| 9 | Dataverse **Add a new row** | Table Activity logs: Requisition, Kind **Transition**, Action `SubmitCriteria`, From `Draft`, To `Criteria review`, Source **Flow**, Occurred at `utcNow()`, Correlation id |
| 10 | Teams **Post adaptive card and wait for a response** | Post as **Flow bot**, Post in **Chat with Flow bot**, Recipient = step 3 `Primary Email`. Message = the card JSON (see D). |
| 11 | **Condition** | `body('Post_adaptive_card_and_wait_for_a_response')?['data']?['action']` equals `LockCriteria` |
| 11 yes | Dataverse **Update a row** Criteria versions: Version status **Locked**, Locked at `utcNow()`. **Update a row** Requisitions: Status **Criteria locked**, Current criteria version = step 6 id. **Add a new row** Activity logs: Kind **Decision**, Action `LockCriteria`, Artifact `Criteria version`, Artifact version 1, Comment = card `comment`, Source **Card**, Actor = user found by email (optional in POC) |
| 11 no | **Update a row** Requisitions: Status **Draft**. **Add a new row** Activity logs: Kind **Decision**, Action `RequestChanges`, Comment = card `comment`, Source **Card** |

Flag expression for step 7:

```
if(equals(items('Apply_to_each')?['flag'],'vague'),710000001,
 if(equals(items('Apply_to_each')?['flag'],'untestable'),710000002,
  if(equals(items('Apply_to_each')?['flag'],'discriminatory'),710000003,
   if(equals(items('Apply_to_each')?['flag'],'inflated'),710000004,710000000))))
```

## D. The card message

Paste `cards/criteria-review.json` into the Message box of step 10, then replace the placeholders with dynamic content:

| Placeholder | Dynamic content or expression |
|---|---|
| `${reqCode}` | step 2 Requisition code |
| `${roleTitle}` | step 2 Name |
| `${version}` | `1` |
| `${mustHaveCount}` | `length(filter...)` is not available; use a **Filter array** on step 5 criteria where `type` equals `must_have`, then `length(body('Filter_array'))` |
| `${niceToHaveCount}` | same with `nice_to_have` |
| `${flaggedCount}` | Filter array where `flag` is not `none` |
| `${mustHaveText}` | **Select** on the must-have array, Map to `- ` + text, then `join(body('Select'), '\n')` |
| `${niceToHaveText}` | same for nice-to-have |
| `${flaggedText}` | Select on the flagged array, Map `- ` + text + ` (` + flag + `: ` + flag_reason + `)`, join |
| `${validationMessage}` | empty string |
| `${editUrl}` | the app URL of the requisition record |
| `${reqId}` | trigger Requisition value |
| `${artifactId}` | step 6 id |
| `${correlationId}` | step 2 Correlation id |

Keep the `data` objects exactly as in the template; the flow reads `action` and `comment` from the response.

## E. Test

1. Save the flow. Create a JD version row as in B (or set Kind on the existing one again by creating a fresh row).
2. Flow run history should show every step green. The requisition status becomes Criteria review, the Criteria versions subgrid shows v1 with its criteria, and the hiring manager gets the card in Teams.
3. Click **Lock criteria** on the card. Status becomes Criteria locked, Activity log shows SubmitCriteria then LockCriteria.

## Known shortcuts in this first version

- Status is set directly by the flow until the kernel plugin is registered. Then steps 8 and 11 call `ta_Transition`.
- The actor on the Decision row is left empty unless you add a "List rows" on Users filtered by the responder's email.
- Request changes does not repost the card; the manager edits criteria in the app and you re-run by creating a new JD version. The repost flow comes with step 4.
