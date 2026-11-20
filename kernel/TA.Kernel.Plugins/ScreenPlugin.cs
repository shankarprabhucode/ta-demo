using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_Screen. Input: EvidenceVersionId. Verifies every evidence item's quote against the application's
/// redacted resume (the newest one with redacted text, as matching reads it), writes final verdicts, triages against
/// the must-haves of the criteria version the evidence was built from, moves the application queue through the
/// transition rules and logs it. Outputs: Queue, Reason.
/// </summary>
public sealed class ScreenPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var versionId = Guid.Parse((string)context.InputParameters["EvidenceVersionId"]);
        var version = service.Retrieve(
            "ta_evidenceversion", versionId, new ColumnSet("ta_application", "ta_requisition", "ta_version", "ta_correlationid", "ta_criteriaversion"));
        var applicationRef = version.GetAttributeValue<EntityReference>("ta_application");
        var requisitionRef = version.GetAttributeValue<EntityReference>("ta_requisition");
        var correlationId = version.GetAttributeValue<string>("ta_correlationid");

        var resume = QueryResume(service, applicationRef.Id);
        var parseSucceeded = resume is not null
            && resume.GetAttributeValue<OptionSetValue>("ta_parsestatus") is { } ps
            && Choices.Label(Choices.ParseStatus, ps.Value) == "Parsed";
        var redactedText = resume?.GetAttributeValue<string>("ta_redactedtext") ?? string.Empty;

        var items = QueryItems(service, versionId);
        var inputs = items.Select(item =>
        {
            // Keyed by criterion, so the locked must-have list decides what counts; an item with no criterion never does.
            var criterion = item.GetAttributeValue<EntityReference>("ta_criterion");
            var modelVerdict = item.GetAttributeValue<OptionSetValue>("ta_modelverdict");
            var verdict = modelVerdict is null ? Verdict.Unclear : ParseVerdict(Choices.Label(Choices.Verdict, modelVerdict.Value));
            return new EvidenceInput(criterion?.Id.ToString() ?? "item:" + item.Id, false, verdict, item.GetAttributeValue<string>("ta_quote"));
        }).ToList();

        var criteriaVersion = version.GetAttributeValue<EntityReference>("ta_criteriaversion");
        var lockedMustHaves = criteriaVersion is null ? new List<string>() : QueryLockedMustHaves(service, criteriaVersion.Id);
        var result = Screen.Run(redactedText, parseSucceeded, inputs, lockedMustHaves);

        for (var i = 0; i < result.Items.Count; i++)
        {
            var update = new Entity("ta_evidenceitem", items[i].Id);
            update["ta_verdict"] = new OptionSetValue(Choices.Value(Choices.Verdict, VerdictLabel(result.Items[i].FinalVerdict)));
            update["ta_quoteverified"] = result.Items[i].QuoteVerified;
            service.Update(update);
        }

        var versionUpdate = new Entity("ta_evidenceversion", versionId);
        versionUpdate["ta_triagequeue"] = new OptionSetValue(Choices.Value(Choices.Queue, result.Queue));
        versionUpdate["ta_triagereason"] = result.Reason;
        versionUpdate["ta_verifierversion"] = KernelVersion.Value;
        service.Update(versionUpdate);

        // Two screenings of one application (a duplicate flow run) must take turns, or both read Unscreened and the second
        // triage is refused. Writing the row takes its lock for the rest of this transaction; the read after it is current.
        var before = service.Retrieve("ta_application", applicationRef.Id, new ColumnSet("ta_correlationid"));
        var lockRow = new Entity("ta_application", applicationRef.Id);
        lockRow["ta_correlationid"] = before.GetAttributeValue<string>("ta_correlationid");
        service.Update(lockRow);
        var application = service.Retrieve("ta_application", applicationRef.Id, new ColumnSet("ta_queue", "ta_currentevidenceversion"));
        var currentQueue = application.GetAttributeValue<OptionSetValue>("ta_queue") is { } q ? Choices.Label(Choices.Queue, q.Value) : string.Empty;

        // A retried or late run on older evidence leaves the newer current version and its queue alone.
        var current = application.GetAttributeValue<EntityReference>("ta_currentevidenceversion");
        var currentVersion = current is null || current.Id == versionId
            ? (int?)null
            : service.Retrieve("ta_evidenceversion", current.Id, new ColumnSet("ta_version")).GetAttributeValue<int>("ta_version");
        if (!Screen.MayBecomeCurrent(version.GetAttributeValue<int>("ta_version"), currentVersion))
        {
            context.OutputParameters["Queue"] = currentQueue;
            context.OutputParameters["Reason"] = $"{result.Reason}; not applied: evidence v{currentVersion} is newer and stays current";
            return;
        }

        var applicationUpdate = new Entity("ta_application", applicationRef.Id);
        applicationUpdate["ta_currentevidenceversion"] = new EntityReference("ta_evidenceversion", versionId);
        service.Update(applicationUpdate);

        var actions = Transitions.TriageActions(currentQueue);
        foreach (var action in actions)
        {
            var to = action == "Triage" ? result.Queue : null;
            TransitionPlugin.Apply(service, Scope.Application, applicationRef.Id, action, to, null, "Kernel", result.Reason, correlationId);
        }

        var queue = actions.Count == 0 ? currentQueue : result.Queue;
        var reason = actions.Count == 0 ? $"{result.Reason}; queue left at {currentQueue}, where a person put the candidate" : result.Reason;
        context.OutputParameters["Queue"] = queue;
        context.OutputParameters["Reason"] = reason;
    }

    /// <summary>The resume matching read: the application's newest one with redacted text.</summary>
    private static Entity? QueryResume(IOrganizationService service, Guid applicationId)
    {
        var query = new QueryExpression("ta_resume") { ColumnSet = new ColumnSet("ta_parsestatus", "ta_redactedtext"), TopCount = 1 };
        query.Criteria.AddCondition("ta_application", ConditionOperator.Equal, applicationId);
        query.Criteria.AddCondition("ta_redactedtext", ConditionOperator.NotNull);
        query.AddOrder("createdon", OrderType.Descending);
        return service.RetrieveMultiple(query).Entities.FirstOrDefault();
    }

    private static List<Entity> QueryItems(IOrganizationService service, Guid versionId)
    {
        var query = new QueryExpression("ta_evidenceitem") { ColumnSet = new ColumnSet("ta_modelverdict", "ta_quote", "ta_criterion") };
        query.Criteria.AddCondition("ta_evidenceversion", ConditionOperator.Equal, versionId);
        return service.RetrieveMultiple(query).Entities.ToList();
    }

    /// <summary>Must-have criteria of the criteria version that the hiring manager kept in the lock.</summary>
    private static List<string> QueryLockedMustHaves(IOrganizationService service, Guid criteriaVersionId)
    {
        var query = new QueryExpression("ta_criterion") { ColumnSet = new ColumnSet(false) };
        query.Criteria.AddCondition("ta_criteriaversion", ConditionOperator.Equal, criteriaVersionId);
        query.Criteria.AddCondition("ta_criteriontype", ConditionOperator.Equal, Choices.Value(Choices.CriterionType, "Must have"));
        query.Criteria.AddCondition("ta_includedinlock", ConditionOperator.Equal, true);
        return service.RetrieveMultiple(query).Entities.Select(e => e.Id.ToString()).ToList();
    }

    private static Verdict ParseVerdict(string label)
    {
        return label switch
        {
            "Met" => Verdict.Met,
            "Partly met" => Verdict.PartlyMet,
            _ => Verdict.Unclear,
        };
    }

    private static string VerdictLabel(Verdict verdict)
    {
        return verdict switch
        {
            Verdict.Met => "Met",
            Verdict.PartlyMet => "Partly met",
            _ => "Unclear",
        };
    }
}
