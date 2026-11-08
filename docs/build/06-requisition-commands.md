# 06: Command bar buttons on the requisition

What it gives: four buttons on an open requisition (Extract criteria, Build market brief, Run matching, Build
interview kit) instead of picking a value in "Run an AI step". Each sets that field, saves, and says what happens next;
the flows behind them are unchanged. About 10 minutes, by hand: the command designer stores its Power Fx in a
component library that is not scripted here.

## Steps

1. make.powerapps.com, environment TA-Dev > **Apps** > **TA OS** > **...** > **Edit** (opens the app designer).
2. In **Navigation**, select **Requisitions** > **...** > **Edit command bar** > **Main form** > **Edit**.
   The first time, choose **JavaScript or Power Fx**: Power Fx (it creates a component library; accept).
3. **+ New** > **Command**, four times. For each, set **Label**, **Icon**, then **Action: Run formula** with the
   **OnSelect** formula, and **Visibility: Show on condition from formula** with the **Visible** formula below.
4. Drag the four commands to the left of the bar, in this order. **Save and publish**, then **Publish** the app.

| Label | Icon | OnSelect | Visible |
|---|---|---|---|
| Extract criteria | Lightbulb | see below, value `'Extract criteria'` | `IsBlank(Self.Selected.Item.'Requested action')` |
| Build market brief | Chart | value `'Build market brief'` | `IsBlank(Self.Selected.Item.'Requested action')` |
| Run matching | People | value `'Run matching'` | `IsBlank(Self.Selected.Item.'Requested action')` |
| Build interview kit | Clipboard | value `'Build interview kit'` | `IsBlank(Self.Selected.Item.'Requested action')` |

OnSelect (change the value for each button):

```
Patch(Requisitions, Self.Selected.Item, {'Requested action': 'Requested action'.'Extract criteria'});
Notify("Extract criteria started. Last run shows the result in about a minute; refresh to see it.", NotificationType.Information)
```

If the formula bar underlines `'Requested action'.'Extract criteria'`, type `'Requested action'.` and pick the value
from the list the editor offers: the choice is global, and the editor shows its exact name.

The buttons hide while a step is running (Run an AI step is filled until the flow clears it). Run matching and Build
interview kit still stop with a clear Last run message when the criteria are not locked; the kernel decides, not the
button.

## Hide "New" and "Add existing" where the AI writes the rows

Criteria versions, criteria, market briefs and findings, evidence, interview kits and kit questions, and the activity
log are written only by the flows and the kernel (CLAUDE.md: each artifact table is written by one agent's flows; a
locked version never changes). A row made by hand breaks the version history, so their subgrids should not offer
"New" or "Add existing". People do create requisitions, candidates, resumes, JD versions and scorecards, so those keep
"New"; none of them should offer "Add existing", because a row belongs to exactly one parent.

In the app designer (as above): **Navigation** > the table > **...** > **Edit command bar** > **Subgrid view** > **Edit**.
For each command below: select it, set **Visibility** to **Hide**, then **Save and publish**.

| Table | Hide on its subgrid |
|---|---|
| Criteria version, Criterion | New, Add existing |
| Market brief, Market finding | New, Add existing |
| Evidence version, Evidence item | New, Add existing |
| Interview kit, Kit question | New, Add existing |
| Activity log | New, Add existing |
| JD version, Application, Resume, Scorecard | Add existing (keep New) |

Then **Publish** the app. In the app, the Criteria, Market, Interviews and Activity tabs of a requisition show their
lists without the two buttons; the JD and Applications tabs keep "New".

(The command designer is the supported way to change these buttons. It stores them in the app's command component
library, which the provision scripts do not generate.)
