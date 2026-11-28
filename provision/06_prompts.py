"""Step 6: the AI Builder prompts, created over the Dataverse API from prompts/*.md and schemas/*.json.

An AI Builder prompt is an msdyn_aimodel row on the "GPT dynamic prompt" template, published with the AIModelPublish
action, whose CustomConfiguration JSON holds the prompt segments, the inputs and the JSON output schema. Microsoft
does not document that JSON; the shape used here is the one AI Builder itself writes (seen in exported solutions on
GitHub, e.g. pnp/powerplatform-samples) and in public deploy scripts.

Safe to rerun: an existing prompt (by name) is republished with the current text and schema.
Usage: python provision/06_prompts.py --env-url https://<org>.crm.dynamics.com [--dump NAME]
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

from dv import REPO, Dataverse, StepSkipped, connect, parser

PROMPTS_DIR = REPO / "prompts"
SCHEMAS_DIR = REPO / "schemas"
GPT_TEMPLATE_ID = "edfdb190-3791-45d8-9a6c-8f90a37c278a"  # "GPT dynamic prompt" AI Builder template, same id in every environment seen
MODEL_TYPES = ["gpt-41-mini", "gpt-4o-mini", "gpt-4.1-mini"]  # tried in order until the environment accepts one
QUICK_TEST = {
    "jd_text": "Required: 4+ years building production Spark pipelines. Required: Python with tests and CI.",
    "resume_text": "[NAME_1]\nBuilt Spark batch pipelines on Databricks processing 2 TB a day in production.",
    "criteria_json": '[{"criterion_id":"c1","text":"4+ years building production Spark pipelines","type":"must_have","definition":"","evidence_rule":"Spark pipelines in production"}]',
    "query_json": '{"role":"Senior data engineer","level":"Senior","location":"Toronto","must_have_criteria":["Spark"]}',
    "datapoints_json": '[{"id":"MDP-0001","role":"Senior data engineer","level":"Senior","location":"Toronto","metric":"Median pay","value":134000,"currency":"CAD","as_of":"2026-09-01"}]',
    "research_text": '- "The median salary for a senior data engineer in Toronto is $134,000 per year." | Source: Example Salary Guide | URL: https://salaries.example.com/de-toronto | Date: 2026-09',
    "question": "What is pending for me?",
    "history_json": "[]",
    "facts_json": '{"today":"2026-11-25","viewer":"[P1]","requisitions":[{"code":"REQ-1000","title":"Senior data engineer","status":"Screening","stage":"Screening","hiring_manager":"[P2]","recruiter":"[P1]","criteria":"v2 Locked","market_brief":"v1 Proposed","candidates":{"Unclear":["C-1002"]},"pending":[{"who":"[P1]","what":"Acknowledge market research v1","waits_on":"","days":5}],"last_run":""}]}',
    "gaps_json": '[{"criterion_id":"c1","evidence_item_id":"e1","criterion":"Spark pipelines","verdict":"Unclear","quote":"","rationale":"No mention of Spark"}]',
}


def prompt_files() -> list[tuple[str, Path, Path | None]]:
    """(AI Builder name, prompt file, schema file) for every prompts/<name>.v<N>.md."""
    out = []
    for path in sorted(PROMPTS_DIR.glob("*.v*.md")):
        name = path.read_text().splitlines()[0].lstrip("# ").strip()
        schema = SCHEMAS_DIR / (path.stem + ".json")
        out.append((name, path, schema if schema.exists() else None))
    return out


def segments(body: str) -> tuple[list[dict], list[str]]:
    """Split the prompt text on {input} placeholders into AI Builder literal / inputVariable segments."""
    parts = re.split(r"\{(\w+)\}", body)
    segs: list[dict] = []
    inputs: list[str] = []
    for i, part in enumerate(parts):
        if i % 2 == 0:
            if part:
                segs.append({"type": "literal", "text": part})
        else:
            segs.append({"type": "inputVariable", "id": part, "text": part})
            if part not in inputs:
                inputs.append(part)
    return segs, inputs


def simplify_schema(node):
    """Keep only the keywords AI Builder's JSON output understands."""
    if isinstance(node, dict):
        keep = {"type", "properties", "required", "items", "enum", "description"}
        return {k: simplify_schema(v) for k, v in node.items() if k in keep}
    if isinstance(node, list):
        return [simplify_schema(v) for v in node]
    return node


def example_json(body: str) -> dict | None:
    for line in reversed(body.splitlines()):
        if line.startswith("{"):
            try:
                return json.loads(line)
            except json.JSONDecodeError:
                return None
    return None


def custom_configuration(path: Path, schema_path: Path | None, model_type: str) -> tuple[dict, list[str]]:
    lines = path.read_text().splitlines()
    body = "\n".join(lines[1:]).strip() + "\n"
    segs, inputs = segments(body)
    output: dict = {"formats": ["text"]}
    if schema_path:
        output = {"formats": ["json"], "jsonSchema": simplify_schema(json.loads(schema_path.read_text()))}
        example = example_json(body)
        if example:
            output["jsonExamples"] = [example]
    config = {
        "version": "GptDynamicPrompt-2",
        "prompt": segs,
        "definitions": {
            "inputs": [{"id": i, "text": i, "type": "text", "quickTestValue": QUICK_TEST.get(i, "")} for i in inputs],
            "formulas": [],
            "data": [],
            "output": output,
        },
        "modelParameters": {"modelType": model_type, "gptParameters": {"temperature": 0}},
        "settings": {"recordRetrievalLimit": 30, "shouldPreserveRecordLinks": None, "runtime": None},
        "code": "",
        "signature": "",
    }
    return config, inputs


def template_id(dv: Dataverse) -> str:
    if dv.exists(f"msdyn_aitemplates({GPT_TEMPLATE_ID})?$select=msdyn_aitemplateid"):
        return GPT_TEMPLATE_ID
    rows = dv.get_all("msdyn_aitemplates?$select=msdyn_aitemplateid,msdyn_uniquename")
    for row in rows:
        blob = (row.get("msdyn_uniquename") or "").lower()
        if "dynamicprompt" in blob.replace(" ", "") or "custom prompt" in blob:
            return row["msdyn_aitemplateid"]
    names = ", ".join(r.get("msdyn_uniquename") or "?" for r in rows)
    raise StepSkipped(f"the AI Builder prompt template was not found; is AI Builder enabled in this environment? Templates: {names}")


def publish(dv: Dataverse, tpl: str, model_id: str, name: str, path: Path, schema_path: Path | None) -> tuple[str, list[str]]:
    last = ""
    for model_type in MODEL_TYPES:
        config, inputs = custom_configuration(path, schema_path, model_type)
        text = json.dumps(config)
        try:
            dv.call(
                "POST",
                "AIModelPublish",
                {
                    "TemplateId": tpl,
                    "ModelId": model_id,
                    "RunConfigurationId": model_id,
                    "ModelName": name,
                    "CustomConfiguration": text,
                    "RunConfiguration": text,
                },
                in_solution=False,
            )
            return model_type, inputs
        except RuntimeError as exc:
            last = str(exc)
            if "model" not in last.lower():
                raise
    raise RuntimeError(f"AIModelPublish refused every model type ({', '.join(MODEL_TYPES)}): {last[:300]}")


def run(dv: Dataverse, only: str | None = None) -> None:
    tpl = template_id(dv)
    existing = {
        m["msdyn_name"]: m
        for m in dv.get_all(
            "msdyn_aimodels?$select=msdyn_name,msdyn_aimodelid,statecode,_msdyn_activerunconfigurationid_value&$filter=startswith(msdyn_name,'TA ')"
        )
    }
    for name, path, schema_path in prompt_files():
        if only and name != only:
            continue
        model = existing.get(name)
        if model and model["statecode"] == 1 and model.get("_msdyn_activerunconfigurationid_value"):
            # A published prompt cannot be patched (AI Builder answers "Unexpected parameter msdyn_customconfiguration");
            # republishing with the same ids replaces its configuration. If that is refused too, the existing prompt stays.
            try:
                model_type, inputs = publish(dv, tpl, model["msdyn_aimodelid"], name, path, schema_path)
                print(f"prompt updated  {name} ({model_type}; inputs {', '.join(inputs)})")
            except RuntimeError as exc:
                print(f"prompt exists   {name} (left as is; republish refused: {str(exc)[:160]})")
            continue
        if model:
            model_id = model["msdyn_aimodelid"]
            print(f"prompt draft    {name}: publishing")
        else:
            model_id = dv.create(
                "msdyn_aimodels",
                {
                    "msdyn_name": name,
                    "msdyn_TemplateId@odata.bind": f"/msdyn_aitemplates({tpl})",
                    "msdyn_sharewithorganizationoncreate": False,
                },
                in_solution=True,
            )
            time.sleep(2)
        model_type, inputs = publish(dv, tpl, model_id, name, path, schema_path)
        time.sleep(3)
        state = dv.get(f"msdyn_aimodels({model_id})?$select=statecode,_msdyn_activerunconfigurationid_value")
        status = "active" if state and state["statecode"] == 1 else f"state {state and state['statecode']}"
        print(f"prompt created  {name} ({model_type}; inputs {', '.join(inputs)}; {status})")


def plan() -> None:
    for name, path, schema_path in prompt_files():
        _, inputs = custom_configuration(path, schema_path, MODEL_TYPES[0])
        print(f"  {name}: inputs {', '.join(inputs)}; output {'JSON ' + schema_path.name if schema_path else 'text'}")


def main() -> None:
    p = parser(__doc__)
    p.add_argument("--dump", metavar="NAME", help="Print the raw rows of one prompt and exit")
    p.add_argument("--only", metavar="NAME", help="Create or republish only this prompt, e.g. 'TA Assistant answer v1'")
    args = p.parse_args()
    print(f"{len(prompt_files())} prompts in prompts/")
    plan()
    if args.dry_run:
        return
    try:
        dv = connect(args)
        if args.dump:
            model = dv.first(f"msdyn_aimodels?$filter=msdyn_name eq '{args.dump}'")
            if not model:
                raise RuntimeError(f"no prompt named {args.dump!r}")
            configs = dv.get_all(f"msdyn_aiconfigurations?$filter=_msdyn_aimodelid_value eq {model['msdyn_aimodelid']}")
            print(json.dumps({"model": model, "configurations": configs}, indent=2))
            return
        run(dv, args.only)
        print("done")
    except StepSkipped as exc:
        print(f"\nSKIPPED: {exc}")
        sys.exit(2)
    except RuntimeError as exc:
        print(f"\nFAILED: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
