# kernel

Three projects, one solution.

| Project | Target | What |
|---|---|---|
| `TA.Kernel` | netstandard2.0 | Pure logic, no Dataverse reference: `Transitions`, `QuoteVerifier`, `Screen`, `Redactor` |
| `TA.Kernel.Plugins` | net462 | Thin `IPlugin` wrappers for the three Custom APIs; the kernel source is compiled in, so it is one DLL |
| `TA.Kernel.Tests` | net8.0 | xUnit tests, plus the redaction recall test over `evals/synthetic/output` |

```
dotnet test TA.Kernel.sln
```

## Custom APIs to create in the `TA OS` solution

All unbound, all with "Is function" = No. Each Custom API names its plugin type; no plugin step is registered.

| Custom API | Request parameters (all string) | Response properties |
|---|---|---|
| `ta_Transition` | Scope, TargetId, Action, To (optional), ActorId (optional), Source (optional), Comment (optional), CorrelationId (optional) | From, To, LogId |
| `ta_Redact` | ResumeId | ParseStatus, PlaceholderCount (integer) |
| `ta_Screen` | EvidenceVersionId | Queue, Reason |

`ta_Transition` also takes Action `Advance` with To = Criteria review, Criteria locked, Screening or Interviewing: it
walks a requisition forward through the allowed rules (`Transitions.AdvancePath`), logs each step, does nothing when the
requisition is already at or past the target (Criteria review from Criteria locked or Screening is ReopenCriteria),
refuses Decision pending and Closed, and refuses Criteria locked, Screening and Interviewing unless the latest criteria
version is Locked (the person who locked it is the actor of the LockCriteria step). Action `Open` gives a new
requisition its first status, Draft.

`ta_Screen` triages against the locked must-haves of the evidence's criteria version (Included in lock = Yes); one with
no evidence item counts as not assessed (Unclear). It verifies quotes against the candidate's newest resume with
redacted text, the one matching read. `ta_Redact` keeps experience lines: addresses need a capitalised street name,
phone numbers stay on one line and exclude years, versions and grouped large numbers (`RedactorPrecisionTests`).

Flows call them with the Dataverse action **Perform an unbound action**. Custom pages call `ta_Transition` with `Environment.ta_Transition({...})`.

## Choice values

`Plugins/Choices.cs` assumes the global choices were created with the values in the order listed in `data-model/naming.md`, starting at 710000000. Check the first value of each choice after creating it; adjust the file if the environment numbered them differently.

## Registering

`provision/09_kernel.py` does it over the Dataverse API (the Plugin Registration Tool is Windows only):

1. Install the .NET 8 SDK (`brew install dotnet@8` on macOS).
2. `python provision/09_kernel.py --env-url https://<org>.crm.dynamics.com`. It builds `TA.Kernel.Plugins` in Release,
   signed with `TA.Kernel.Plugins.snk` (made on the first run, git-ignored; keep it), uploads the DLL as a sandboxed
   plugin assembly, and creates the plugin types and Custom APIs in the `TA OS` solution. Rerun after a kernel change:
   the assembly is updated in place.
3. Rerun step 7 so the flows call the kernel.

The plugin targets .NET Framework 4.6.2 with no extra assemblies: no value tuples (`System.ValueTuple` is not part of
4.6.2) and no package other than the Dataverse SDK, which the server provides.
