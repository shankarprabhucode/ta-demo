"""Step 2: tables, columns and relationships, then publish.

Source of truth: model.TABLES (data-model/tables.md). Run after 01_choices.py. Safe to rerun: existing tables and
columns are skipped, so adding a column to model.py and rerunning creates just that column.
Usage: python provision/02_tables.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

from dv import PREFIX, Dataverse, entity_set, label, logical, plural, run_step
from model import KEYS, RETIRED_KEYS, TABLES, Col, relationship_name


def required_level(col: Col) -> str:
    return "ApplicationRequired" if col.required else "None"


def column_metadata(col: Col) -> dict:
    name = logical(col.display)
    common = {"SchemaName": name, "DisplayName": label(col.display), "RequiredLevel": {"Value": required_level(col)}}
    if col.kind == "text":
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
            "MaxLength": col.arg,
            "FormatName": {"Value": "Text"},
            **common,
        }
    if col.kind == "autonumber":
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
            "MaxLength": 100,
            "FormatName": {"Value": "Text"},
            "AutoNumberFormat": col.arg,
            **common,
        }
    if col.kind == "memo":
        return {"@odata.type": "Microsoft.Dynamics.CRM.MemoAttributeMetadata", "MaxLength": col.arg, "Format": "Text", **common}
    if col.kind == "int":
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.IntegerAttributeMetadata",
            "Format": "None",
            "MinValue": 0,
            "MaxValue": 1000000,
            **common,
        }
    if col.kind == "decimal":
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.DecimalAttributeMetadata",
            "Precision": 2,
            "MinValue": -1e9,
            "MaxValue": 1e9,
            **common,
        }
    if col.kind in ("datetime", "date"):
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.DateTimeAttributeMetadata",
            "Format": "DateAndTime" if col.kind == "datetime" else "DateOnly",
            "DateTimeBehavior": {"Value": "UserLocal"},
            **common,
        }
    if col.kind == "bool":
        return {
            "@odata.type": "Microsoft.Dynamics.CRM.BooleanAttributeMetadata",
            "DefaultValue": False,
            "OptionSet": {
                "@odata.type": "Microsoft.Dynamics.CRM.BooleanOptionSetMetadata",
                "OptionSetType": "Boolean",
                "IsGlobal": False,
                "TrueOption": {"Value": 1, "Label": label("Yes")},
                "FalseOption": {"Value": 0, "Label": label("No")},
            },
            **common,
        }
    if col.kind == "file":
        return {"@odata.type": "Microsoft.Dynamics.CRM.FileAttributeMetadata", "MaxSizeInKB": col.arg, **common}
    raise ValueError(col.kind)


def picklist_metadata(col: Col, optionset_id: str) -> dict:
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.PicklistAttributeMetadata",
        "SchemaName": logical(col.display),
        "DisplayName": label(col.display),
        "RequiredLevel": {"Value": "None"},
        "GlobalOptionSet@odata.bind": f"/GlobalOptionSetDefinitions({optionset_id})",
    }


def relationship_metadata(table: str, col: Col) -> dict:
    referenced = "systemuser" if col.kind == "user" else logical(str(col.arg))
    if col.parental:
        cascade = {
            "Assign": "Cascade",
            "Delete": "Cascade",
            "Merge": "NoCascade",
            "Reparent": "Cascade",
            "Share": "Cascade",
            "Unshare": "Cascade",
        }
    else:
        # Referential: deleting the target clears the lookup, so a demo requisition always deletes cleanly. The one
        # restricted lookup is Application.Candidate: a candidate with applications cannot be deleted (ADR 0005).
        cascade = {
            "Assign": "NoCascade",
            "Delete": "Restrict" if col.restrict else "RemoveLink",
            "Merge": "NoCascade",
            "Reparent": "NoCascade",
            "Share": "NoCascade",
            "Unshare": "NoCascade",
        }
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.OneToManyRelationshipMetadata",
        "SchemaName": relationship_name(table, col),
        "ReferencedEntity": referenced,
        "ReferencingEntity": logical(table),
        "CascadeConfiguration": cascade,
        "Lookup": {
            "@odata.type": "Microsoft.Dynamics.CRM.LookupAttributeMetadata",
            "SchemaName": logical(col.display),
            "DisplayName": label(col.display),
            "RequiredLevel": {"Value": required_level(col)},
        },
    }


def entity_metadata(display: str, name_length: int) -> dict:
    return {
        "@odata.type": "Microsoft.Dynamics.CRM.EntityMetadata",
        "SchemaName": logical(display),
        "DisplayName": label(display),
        "DisplayCollectionName": label(plural(display)),
        # Set rather than left to Dataverse, so the flows and the code app agree on it (dv.entity_set).
        "EntitySetName": entity_set(display),
        "OwnershipType": "UserOwned",
        "HasActivities": False,
        "HasNotes": False,
        "IsActivity": False,
        "Attributes": [
            {
                "@odata.type": "Microsoft.Dynamics.CRM.StringAttributeMetadata",
                "SchemaName": f"{PREFIX}_name",
                "DisplayName": label("Name"),
                "IsPrimaryName": True,
                "MaxLength": name_length,
                "FormatName": {"Value": "Text"},
                "RequiredLevel": {"Value": "ApplicationRequired"},
            }
        ],
    }


def choice_ids(dv: Dataverse) -> dict[str, str]:
    needed = {str(c.arg) for _, cols in TABLES.values() for c in cols if c.kind == "choice"}
    ids = {}
    for display in needed:
        res = dv.get(f"GlobalOptionSetDefinitions(Name='{logical(display)}')?$select=MetadataId")
        if not res:
            raise RuntimeError(f"global choice {display!r} missing: run 01_choices.py first")
        ids[display] = res["MetadataId"]
    return ids


def ensure_tables(dv: Dataverse, ids: dict[str, str]) -> None:
    for display, (name_length, cols) in TABLES.items():
        table = logical(display)
        if dv.exists(f"EntityDefinitions(LogicalName='{table}')?$select=MetadataId"):
            print(f"table exists    {display}")
        else:
            dv.call("POST", "EntityDefinitions", entity_metadata(display, name_length))
            print(f"table created   {display}")
        for col in cols:
            if col.kind in ("lookup", "user"):
                continue  # relationships come after every table exists
            attr = logical(col.display)
            path = f"EntityDefinitions(LogicalName='{table}')/Attributes(LogicalName='{attr}')"
            existing = dv.get(path + "?$select=MetadataId,RequiredLevel")
            if existing:
                ensure_required(dv, display, col, path, existing)
                continue
            body = picklist_metadata(col, ids[str(col.arg)]) if col.kind == "choice" else column_metadata(col)
            dv.call("POST", f"EntityDefinitions(LogicalName='{table}')/Attributes", body)
            print(f"  column        {display}.{col.display}")


def ensure_required(dv: Dataverse, display: str, col: Col, path: str, existing: dict) -> None:
    """A column made required (or optional) after it was created: update its RequiredLevel in place."""
    want = required_level(col)
    if (existing.get("RequiredLevel") or {}).get("Value") == want:
        return
    cast = {"text": "StringAttributeMetadata", "memo": "MemoAttributeMetadata"}.get(col.kind)
    if cast is None:
        raise RuntimeError(f"{display}.{col.display}: changing RequiredLevel is only scripted for text columns")
    full = {k: v for k, v in dv.get(f"{path}/Microsoft.Dynamics.CRM.{cast}").items() if not k.startswith("@odata.")}
    full["@odata.type"] = f"Microsoft.Dynamics.CRM.{cast}"
    full["RequiredLevel"] = {**full["RequiredLevel"], "Value": want}
    dv.call("PUT", path, full, headers={"MSCRM.MergeLabels": "true"})
    print(f"  required      {display}.{col.display} -> {want}")


def ensure_relationships(dv: Dataverse) -> None:
    for display, (_, cols) in TABLES.items():
        table = logical(display)
        for col in cols:
            if col.kind not in ("lookup", "user"):
                continue
            attr = logical(col.display)
            path = f"EntityDefinitions(LogicalName='{table}')/Attributes(LogicalName='{attr}')"
            existing = dv.get(path + "?$select=MetadataId,RequiredLevel")
            if existing:
                if col.kind == "lookup":
                    ensure_lookup_required(dv, display, col, path, existing)
                continue
            dv.call("POST", "RelationshipDefinitions", relationship_metadata(display, col))
            kind = "parental" if col.parental else "referential, restrict delete" if col.restrict else "referential"
            print(f"  lookup        {display}.{col.display} -> {'User' if col.kind == 'user' else col.arg} ({kind})")


def ensure_lookup_required(dv: Dataverse, display: str, col: Col, path: str, existing: dict) -> None:
    """A lookup made optional (or required) after it was created, such as Screening answer's Interview (ADR 0016)."""
    want = required_level(col)
    if (existing.get("RequiredLevel") or {}).get("Value") == want:
        return
    cast = "Microsoft.Dynamics.CRM.LookupAttributeMetadata"
    full = {k: v for k, v in dv.get(f"{path}/{cast}").items() if not k.startswith("@odata.")}
    full["@odata.type"] = cast
    full["RequiredLevel"] = {**full["RequiredLevel"], "Value": want}
    dv.call("PUT", path, full, headers={"MSCRM.MergeLabels": "true"})
    print(f"  required      {display}.{col.display} -> {want}")


def ensure_keys(dv: Dataverse) -> None:
    """Alternate keys. Dataverse builds the index in the background; a key shows Active once it is ready. A key an
    earlier version created and a later ADR replaced is removed first."""
    for display, names in RETIRED_KEYS.items():
        table = logical(display)
        for key_display in names:
            path = f"EntityDefinitions(LogicalName='{table}')/Keys(LogicalName='{logical(key_display)}')"
            if dv.exists(path + "?$select=MetadataId"):
                dv.call("DELETE", path)
                print(f"  key removed   {display}: {key_display}")
    for display, keys in KEYS.items():
        table = logical(display)
        for key_display, columns in keys:
            name = logical(key_display)
            if dv.exists(f"EntityDefinitions(LogicalName='{table}')/Keys(LogicalName='{name}')?$select=MetadataId"):
                continue
            body = {"SchemaName": name, "DisplayName": label(key_display), "KeyAttributes": [logical(c) for c in columns]}
            dv.call("POST", f"EntityDefinitions(LogicalName='{table}')/Keys", body)
            print(f"  key           {display}: {' + '.join(columns)}")


def ensure_auditing(dv: Dataverse) -> None:
    """Dataverse auditing on the environment and on every case-file table (CLAUDE.md, Telemetry). The Activity log is
    the demo's audit trail; auditing records who changed which column, including changes made outside the flows."""
    org = dv.first("organizations?$select=organizationid,isauditenabled")
    if org and not org.get("isauditenabled"):
        dv.update("organizations", org["organizationid"], {"isauditenabled": True})
        print("auditing        turned on for the environment")
    for display in TABLES:
        path = f"EntityDefinitions(LogicalName='{logical(display)}')"
        current = dv.get(path)
        if not current or (current.get("IsAuditEnabled") or {}).get("Value"):
            continue
        full = {k: v for k, v in current.items() if not k.startswith("@odata.")}
        full["@odata.type"] = "Microsoft.Dynamics.CRM.EntityMetadata"
        full["IsAuditEnabled"] = {**full["IsAuditEnabled"], "Value": True}
        dv.call("PUT", path, full, headers={"MSCRM.MergeLabels": "true"})
        print(f"  auditing      {display}")


def run(dv: Dataverse) -> None:
    ids = choice_ids(dv)
    ensure_tables(dv, ids)
    ensure_relationships(dv)
    ensure_keys(dv)
    ensure_auditing(dv)
    print("publishing...")
    dv.publish_all()


def plan() -> None:
    n_cols = sum(len(c) for _, c in TABLES.values())
    n_lookups = sum(1 for _, c in TABLES.values() for col in c if col.kind in ("lookup", "user"))
    print(f"{len(TABLES)} tables, {n_cols} columns of which {n_lookups} lookups")
    for display, (_, cols) in TABLES.items():
        print(f"  {display} ({logical(display)}): " + ", ".join(c.display for c in cols))


if __name__ == "__main__":
    run_step(run, __doc__, plan)
