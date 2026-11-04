# Build step 2: views, forms and the app

Views and main forms are set by `provision/03_views_forms.py` (run after `02_tables.py`). The app itself is created in the maker portal; creating it through the API fails with an undocumented error in this environment.

## Script

```
.venv/bin/python provision/03_views_forms.py --env-url https://<org>.crm.dynamics.com
```

It rewrites each table's default "Active" view with useful columns, adds every column to the main form, and adds a "Case file" tab with subgrids on Requisition, Criteria version, Candidate, Evidence version, Interview kit, Scorecard and Market brief. Safe to rerun.

## By hand

1. Solutions, TA OS, New, App, Model-driven app. Name `TA OS`. Create.
2. Add page, Dataverse table: Requisition, Candidate, Interview kit, Scorecard, Market brief, Activity log. Show in navigation. Add.
3. Rename the navigation group to `Work`. Save, Publish, Play.
4. Resume form: drag **Original file** on. JD version form: drag **Source file** on. Save and publish each. (File columns are not placed by the script.)
5. Create one requisition and open it: the Case file tab must show six subgrids.

## Pin in Teams

Apps, select TA OS, **Add to Teams**, then **Add to Teams** again in the panel. In Teams, right-click the app in the left rail and choose Pin.
