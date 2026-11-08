# Build step 1: solution, choices and tables

Where: https://make.powerapps.com, environment **TA-Dev** (top right). Time: about 2 hours for twelve tables.

Column definitions are in `data-model/tables.md`; this page is only the clicks. Create things in the order given, because lookups need their target table to exist.

## 1a. Publisher and solution (5 minutes)

1. Left menu **Solutions** → **New solution**.
2. Display name `TA OS`, Name `TAOS`.
3. Publisher → **New publisher**: Display name `TA OS`, Name `taos`, Prefix `ta`, Choice value prefix `71000` → **Save**.
4. Pick the new publisher → **Create**. Open the solution. Everything below is created from inside it with **New**.

## 1b. Global choices (20 minutes)

In the solution: **New → More → Choice**. Display name as in the table, then add the items in this exact order with **New choice**. Leave the values as the portal assigns them. **Save**.

| Choice | Items, in order |
|---|---|
| Requisition status | Draft, Criteria review, Criteria locked, Screening, Interviewing, Decision pending, Closed |
| Version status | Draft, Proposed, Locked, Published, Approved, Acknowledged, Superseded |
| Criterion type | Must have, Nice to have |
| Criterion flag | None, Vague, Untestable, Discriminatory, Inflated |
| Verdict | Met, Partly met, Unclear |
| Queue | Unscreened, Strong evidence, Mixed, Unclear, Needs review, Interview, Hold |
| Rating | 1 Below bar, 2 Partly meets, 3 Meets, 4 Exceeds |
| Parse status | Pending, Parsed, Failed |
| Log kind | Transition, Decision, Outcome, Reminder, Error |
| Action source | App, Card, Flow, Kernel |
| Question kind | Question, Probe |

After saving the first one, open it and note the value of the first item. It should be `710000000`. If not, tell the developer; the kernel's `Choices.cs` must match.

Confidence, Finding category and Market metric are created later with the market tables.

## 1c. Tables (the rest)

For every table: **New → Table → Set advanced properties** (not "Create new tables" with Copilot).

- Display name as given, singular. The portal fills the plural; leave it.
- Primary column: display name `Name`.
- Leave ownership as **User or team**. Open **Advanced options** and tick **Audit changes to its data** (optional, useful for the demo).
- **Save**. Then open the table → **Columns** → **New column** for each column.

Column data types in the portal:

| In `tables.md` | Pick in the portal |
|---|---|
| Text N | Text → Plain text, maximum character count N |
| Multiline text N | Text → Plain text, then under Advanced options set Format to **Text area**, maximum N (1,048,576 is the maximum) |
| Choice: X | Choice → Choice, then **Sync with global choice** → select X |
| Lookup T | Lookup → Lookup, Related table T |
| Lookup User | Lookup → Lookup, Related table **User** |
| Whole number | Number → Whole number |
| Decimal | Number → Decimal |
| Date and time | Date and time → Date and time |
| Date only | Date and time → Date only |
| Yes/No | Choice → Yes/No |
| File 32 MB | File → File, maximum 32,768 KB |
| Autonumber `REQ-{SEQNUM:4}` | Autonumber → Autonumber type **Custom**, format `REQ-{SEQNUM:4}` |

The **Requisition** lookup on every child table must be made parental: open the child table → **Relationships** → open the many-to-one relationship to Requisition → **Advanced options** → Type of behavior **Parental** → **Save**. Each table can have only one parental relationship, which is why Requisition is the one.

### Create in this order

1. **Requisition** (no lookups to our tables yet; add `Current criteria version` and `Current JD version` after step 4).
2. **Activity log** (Requisition lookup → parental; Application lookup is added after step 6).
3. **JD version** (Requisition parental; `Based on JD version` is a lookup to itself; `Criteria version` lookup added after step 4).
4. **Criteria version** (Requisition parental; JD version lookup). Now go back and add `Current criteria version`, `Current JD version` to Requisition and `Criteria version` to JD version.
5. **Criterion** (Requisition parental; Criteria version lookup).
6. **Candidate**, the person (no Requisition lookup: it holds no requisition data, ADR 0005; Candidate code
   autonumber `C-{SEQNUM:4}`, External ref), then **Application**, one candidate on one requisition (Requisition
   parental; Candidate lookup, required, behaviour **Referential, Restrict Delete**; Application code autonumber
   `APP-{SEQNUM:4}`; Queue; `Current evidence version` and `Current resume` added after steps 7 and 8; alternate key
   Requisition + Candidate). Add the `Application` lookup to Activity log now.
7. **Resume** (Requisition parental; Application lookup; Original file as File).
8. **Evidence version** (Requisition parental; Application; Criteria version). Add `Current evidence version` to Application.
9. **Evidence item** (Requisition parental; Evidence version; Criterion).
10. **Interview kit** (Requisition parental; Criteria version).
11. **Kit question** (Requisition parental; Interview kit; Criterion; Application; Evidence item).
12. **Scorecard** (Requisition parental; Application; Interview kit; Interviewer → User).
13. **Scorecard item** (Requisition parental; Scorecard; Criterion).

Market data point, Market brief and Market finding come later, with the market flow.

### Check when done

- Solution shows 13 tables and 11 choices, all with the `ta_` prefix.
- Each child table's Relationships tab shows exactly one Parental relationship, to Requisition.
- Create one Requisition row by hand, then delete it: no error means the parental cascade is right.
- **Publish all customizations** (top of the solution).

Next: `02-app.md`, the model-driven app and custom pages.
