# ADR 0012: Employer and university watchlists

Date: 2026-11-25. Status: accepted (2026-11-25, project owner: "make best assumptions and go and implement"). Adds a
fifth Custom API, `ta_CheckWatchlist`, and one table, `ta_watchlistentry`; extends ta_Redact and ta_Transition.

## Context

The TA team keeps three watchlists in Excel and must make sure no candidate studied at a listed university or worked
for a listed employer:

| Sheet | Columns |
|---|---|
| India Employer Watchlist | Sr. No, Name of the establishment, Alternate/Second name of company, Type (Company/Institution), Address, Colour Code, DNH Status, Timestamp |
| India University Watchlist | Sr. No, University/Institution name, Also known as, Detailed address/location, Colour code, DNH status, Timestamp |
| USA Watchlist | Company Name, Address, City, State |

Today the check is manual. The project owner asked TA OS to do it, making the best assumptions where the lists do not
say. Assumptions, to confirm with the TA team:

- **DNH** means "Do Not Hire"; **Colour code** is a severity (red, amber…). Both are shown as written, not interpreted.
- **Timestamp** is when the entry was listed. A candidate who worked there before that date is still flagged; the
  person deciding sees the date.
- The **USA list** applies to every candidate, not only US roles.
- A hit is referred to background verification (BGV), not rejected.

## Decision

### Flag, a person decides (rules 3 and 5)

Every resume is checked against every entry when the kernel redacts it. A hit is shown on the candidate with the
resume line and the entry (list, colour, DNH, timestamp). A recruiter records **Cleared** (a different organisation, or
verified; the reason is required) or **Confirmed** (refer to BGV). While a hit is undecided or confirmed, ta_Transition
refuses MoveToInterview with the reason; nothing rejects, scores or ranks the candidate.

### Matching is deterministic, in the kernel (`TA.Kernel/Watchlist.cs`)

No prompt. Each resume line and each entry name and alias are normalised (lower case, punctuation as spaces, "&" as
"and", "Pvt." as "pvt") and the names looked for as whole words:

- the **full name**, and the **core name** without legal suffixes (Pvt, Private, Ltd, Limited, LLP, Inc, Corp, Co…) or
  a leading "The";
- two or more words: **Match**; one word: **Possible match** (one word is often something else: "Apex"); a one-word
  name that is generic ("Global", "Technologies", "University") or under four letters is not looked for.

The hit carries the redacted resume line verbatim. Matching reads the redacted text, the only resume text anything in
TA OS reads besides ta_Redact. Organisation names survive redaction, except when one shares a word of three or more
letters with the candidate's own name, or sits on a street-address line; both are rare, and ADR follow-up may match
the parsed text in the kernel if the TA team finds misses.

Not done in this version: fuzzy spelling ("Brightpth"), acronyms ("BIPL"), "University of X" vs "X University", and
city or state to tell apart two organisations with the same name. Aliases on the list cover the known variants.

### Data

- `ta_watchlistentry` (new, reference data, no parental Requisition lookup, rule 6): List (India employer, India
  university, USA company), Name, Also known as (split on ";", "|", "/" or line breaks), Entry type, Address, City,
  State, Colour code, DNH status, Listed at (the sheet's timestamp as written), Serial. Written only by the code app's
  Watchlist page, which replaces one list at a time from a sheet pasted from Excel or uploaded as CSV.
- On `ta_application`: Watchlist status (Clear, Possible match, Match), Watchlist hits (JSON: entries checked and the
  hits with their lines), Watchlist checked at, Watchlist decision (Cleared, Confirmed), reason, decided by, decided at.
  Written only by the kernel.
- Activity log: kind **Watchlist** (new) when a check finds a hit; kind Decision, action WatchlistDecision, for the
  person's decision. Identifiers and the decision reason only; the resume line stays on the application.

### Kernel

- `ta_CheckWatchlist` (new Custom API, `WatchlistPlugin`): with ApplicationId, checks that application; with nothing,
  checks every application with a resume (after a list is replaced); with ApplicationId and Decision, records the
  decision after `Watchlist.CheckDecision`. A re-check that finds the same entries keeps the decision; a different set
  clears it.
- ta_Redact runs the check for the resume's application after redacting.
- ta_Transition calls `Watchlist.CheckMoveToInterview` before MoveToInterview.

No flow, prompt, card or connector changes.

## Consequences

- Five Custom APIs instead of four (CLAUDE.md updated).
- The lists hold organisation names and addresses, not personal data. The real lists stay in the environment; the
  repo and tests use invented organisations only (rule 1).
- Re-checking all applications runs in one plugin call; at POC volumes that is well inside the two-minute limit. A
  production list of thousands of entries against thousands of applications would move to batches (phase 2).
- Matching quality depends on the aliases the TA team keeps; Possible matches add review work by design.

## Amendment, 2026-12-06: Excel upload, column mapping, lists of any length

Asked for by the owner after the first demos.

- **Excel.** The Watchlists page reads an `.xlsx` workbook in the browser (`apps/ta-os/src/domain/xlsx.ts`; a workbook is
  a zip of XML, unzipped with `fflate`, the one library added). The person picks the sheet when there are several. CSV
  upload and pasting a sheet stay. The older `.xls` format is not read. Nothing leaves the browser.
- **Column mapping.** The columns found from the header names are shown, one dropdown per field, and a person can change
  any of them; only Name is needed. A sheet whose headings are not recognised is no longer refused: the person says which
  column holds the name.
- **No 500-row limit.** A Dataverse read from the code app returns one page of 500 rows. The page and the replace now
  read every page. Before this, a list longer than 500 showed in part, and replacing it removed only the first 500 old
  entries. The kernel's check always read every entry.
- Entries are still written one request each, so a list of several thousand takes a few minutes, with a progress count.

No table, flow, prompt or kernel change.

