"""Step 13: make the TA OS solution carry everything another environment needs, and nothing of this one.

The earlier steps create components inside the solution as they go. This step settles what they cannot:

  adds     the TA OS assistant (Copilot Studio agent, built by hand in docs/build/05) with its topics and tools, so
           an import brings the agent too
  removes  the current value of ta_CodeAppUrl from the solution (the value stays in this environment): it is this
           environment's app link, and `make deploy` sets the target's own
  removes  retired flows from the solution (they stay here, turned off), and the unused ta_copilotstudio connection
           reference, which no flow uses

Run it before `make release`. Safe to rerun: adding a component that is in the solution, or removing one that is not,
changes nothing.
Usage: python provision/13_solution.py --env-url https://<org>.crm.dynamics.com
"""

from __future__ import annotations

from dv import SOLUTION, Dataverse, run_step

AGENT = "TA OS assistant"
COMPONENT_BOT = 10231
COMPONENT_FLOW = 29
COMPONENT_VARIABLE_VALUE = 381
CODE_APP_VARIABLE = "ta_CodeAppUrl"
RETIRED_FLOWS = ["TA - Notify scorecard assigned"]
UNUSED_REFERENCES = ["ta_copilotstudio"]


def solution_id(dv: Dataverse) -> str:
    return dv.first(f"solutions?$select=solutionid&$filter=uniquename eq '{SOLUTION['uniquename']}'")["solutionid"]


def component_row(dv: Dataverse, sol: str, object_id: str) -> str | None:
    row = dv.first(f"solutioncomponents?$select=solutioncomponentid&$filter=_solutionid_value eq {sol} and objectid eq {object_id}")
    return row["solutioncomponentid"] if row else None


def remove(dv: Dataverse, sol: str, entity: str, object_id: str, component_type: int, what: str) -> None:
    if component_row(dv, sol, object_id) is None:
        return
    dv.call(
        "POST",
        "RemoveSolutionComponent",
        {
            # A solutioncomponent reference whose id is the component's own id (that is what the action reads).
            "SolutionComponent": {"@odata.type": "Microsoft.Dynamics.CRM.solutioncomponent", "solutioncomponentid": object_id},
            "ComponentType": component_type,
            "SolutionUniqueName": SOLUTION["uniquename"],
        },
        in_solution=False,
    )
    print(f"removed from solution  {what}")


def run(dv: Dataverse) -> None:
    sol = solution_id(dv)

    bot = dv.first(f"bots?$select=botid,schemaname&$filter=name eq '{AGENT}'")
    if bot is None:
        print(f"agent                  {AGENT!r} not found: build it (docs/build/05-teams-agent-cards.md), then rerun this step")
    else:
        # AddRequiredComponents brings the agent's topics, tools and settings (its bot components) with it.
        dv.call(
            "POST",
            "AddSolutionComponent",
            {
                "ComponentId": bot["botid"],
                "ComponentType": COMPONENT_BOT,
                "SolutionUniqueName": SOLUTION["uniquename"],
                "AddRequiredComponents": True,
            },
            in_solution=False,
        )
        print(f"in solution            agent {AGENT} ({bot['schemaname']}) and its components")

    definition = dv.first(
        f"environmentvariabledefinitions?$select=environmentvariabledefinitionid&$filter=schemaname eq '{CODE_APP_VARIABLE}'"
    )
    if definition:
        value = dv.first(
            "environmentvariablevalues?$select=environmentvariablevalueid"
            f"&$filter=_environmentvariabledefinitionid_value eq {definition['environmentvariabledefinitionid']}"
        )
        if value:
            remove(
                dv,
                sol,
                "environmentvariablevalue",
                value["environmentvariablevalueid"],
                COMPONENT_VARIABLE_VALUE,
                f"{CODE_APP_VARIABLE} value (kept here)",
            )

    for name in RETIRED_FLOWS:
        flow = dv.first(f"workflows?$select=workflowid&$filter=name eq '{name}' and category eq 5")
        if flow:
            remove(dv, sol, "workflow", flow["workflowid"], COMPONENT_FLOW, f"{name} (retired, kept here and off)")

    for logical in UNUSED_REFERENCES:
        ref = dv.first(f"connectionreferences?$select=connectionreferenceid&$filter=connectionreferencelogicalname eq '{logical}'")
        if ref:
            dv.call("DELETE", f"connectionreferences({ref['connectionreferenceid']})", in_solution=False)
            print(f"deleted                connection reference {logical} (no flow uses it)")

    print("solution ready         export it with `make release`")


if __name__ == "__main__":
    run_step(run, __doc__)
