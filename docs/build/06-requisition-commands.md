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
