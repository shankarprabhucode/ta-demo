using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_Transition. Inputs: Scope ("Requisition" | "Application"), TargetId, Action, To (Triage and Advance),
/// ActorId (empty for flows), Source ("App" | "Card" | "Flow" | "Kernel"), Comment, CorrelationId.
/// Action "Advance" walks a requisition forward to To through the allowed rules, one log row per step.
/// Outputs: From, To, LogId (the last log row; empty when nothing changed).
/// </summary>
public sealed class TransitionPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        try
        {
            Run(context, service);
        }
        catch (Exception ex) when (ex is ArgumentException || ex is FormatException)
        {
            throw new InvalidPluginExecutionException($"ta_Transition: {ex.Message}", ex);
        }
    }

    private static void Run(IPluginExecutionContext context, IOrganizationService service)
    {
        var scope = (Scope)Enum.Parse(typeof(Scope), (string)context.InputParameters["Scope"], true);
        var targetId = Guid.Parse((string)context.InputParameters["TargetId"]);
        var action = (string)context.InputParameters["Action"];
        var requestedTo = Optional(context, "To");
        var actor = Optional(context, "ActorId");
        var source = Optional(context, "Source") ?? "Flow";
        var comment = Optional(context, "Comment");
        var correlationId = Optional(context, "CorrelationId");

        var actorId = actor is null ? (Guid?)null : Guid.Parse(actor);

        if (action == "Advance")
        {
            if (scope != Scope.Requisition || requestedTo is null)
            {
                throw new InvalidPluginExecutionException("Advance needs Scope Requisition and a To status.");
            }

            var advanced = Advance(service, targetId, requestedTo, actorId, source, comment, correlationId);
            context.OutputParameters["From"] = advanced.From;
            context.OutputParameters["To"] = advanced.To;
            context.OutputParameters["LogId"] = advanced.LogId?.ToString() ?? string.Empty;
            return;
        }

        var outcome = Apply(service, scope, targetId, action, requestedTo, actorId, source, comment, correlationId);

        context.OutputParameters["From"] = outcome.From;
        context.OutputParameters["To"] = outcome.To;
        context.OutputParameters["LogId"] = outcome.LogId?.ToString() ?? string.Empty;
    }

    private static Outcome Advance(
        IOrganizationService service,
        Guid requisitionId,
        string target,
        Guid? actorId,
        string source,
        string? comment,
        string? correlationId)
    {
        var row = service.Retrieve("ta_requisition", requisitionId, new ColumnSet("ta_status"));
        var current = row.GetAttributeValue<OptionSetValue>("ta_status");
        var from = current is null ? string.Empty : Choices.Label(Choices.RequisitionStatus, current.Value);

        // The person who locked the latest criteria version is the actor of LockCriteria; the flow only records it.
        var latest = LatestCriteriaVersion(service, requisitionId);
        var lockedStatus = latest?.GetAttributeValue<OptionSetValue>("ta_versionstatus");
        var criteriaLocked = lockedStatus is not null && Choices.Label(Choices.VersionStatus, lockedStatus.Value) == "Locked";

        IReadOnlyList<string> path;
        try
        {
            path = Transitions.AdvancePath(from, target, criteriaLocked);
        }
        catch (TransitionNotAllowedException ex)
        {
            throw new InvalidPluginExecutionException(ex.Message, ex);
        }

        // The requisition points at the criteria everything downstream is built from (shown on its Overview).
        if (latest is not null && Transitions.RecordsCurrentCriteria(target, criteriaLocked))
        {
            var pointer = new Entity("ta_requisition", requisitionId);
            pointer["ta_currentcriteriaversion"] = new EntityReference("ta_criteriaversion", latest.Id);
            service.Update(pointer);
        }

        Guid? logId = null;
        foreach (var step in path)
        {
            var isLock = step == "LockCriteria";
            var stepActor = isLock ? latest?.GetAttributeValue<EntityReference>("ta_lockedby")?.Id ?? actorId : actorId;
            var stepComment = isLock ? $"Criteria v{latest?.GetAttributeValue<int>("ta_version")} was locked by a person in the app." : comment;
            logId = Apply(service, Scope.Requisition, requisitionId, step, null, stepActor, source, stepComment, correlationId).LogId;
        }

        return new Outcome(from, path.Count == 0 ? from : target, logId);
    }

    private static Entity? LatestCriteriaVersion(IOrganizationService service, Guid requisitionId)
    {
        var query = new QueryExpression("ta_criteriaversion") { ColumnSet = new ColumnSet("ta_version", "ta_versionstatus", "ta_lockedby"), TopCount = 1 };
        query.Criteria.AddCondition("ta_requisition", ConditionOperator.Equal, requisitionId);
        query.AddOrder("ta_version", OrderType.Descending);
        return service.RetrieveMultiple(query).Entities.FirstOrDefault();
    }

    /// <summary>Shared with ScreenPlugin so Triage goes through the same rules and log.</summary>
    internal static Outcome Apply(
        IOrganizationService service,
        Scope scope,
        Guid targetId,
        string action,
        string? requestedTo,
        Guid? actorId,
        string source,
        string? comment,
        string? correlationId)
    {
        var table = scope == Scope.Requisition ? "ta_requisition" : "ta_application";
        var column = scope == Scope.Requisition ? "ta_status" : "ta_queue";
        var choice = scope == Scope.Requisition ? Choices.RequisitionStatus : Choices.Queue;

        // A requisition has no Requisition lookup; only an application row carries one.
        var columns = scope == Scope.Requisition ? new ColumnSet(column, "ta_correlationid") : new ColumnSet(column, "ta_requisition", "ta_correlationid");
        var row = service.Retrieve(table, targetId, columns);
        var current = row.GetAttributeValue<OptionSetValue>(column);
        var from = current is null ? string.Empty : Choices.Label(choice, current.Value);

        string to;
        try
        {
            to = Transitions.Apply(scope, from, action, requestedTo);
        }
        catch (TransitionNotAllowedException ex)
        {
            throw new InvalidPluginExecutionException(ex.Message, ex);
        }

        var update = new Entity(table, targetId);
        update[column] = new OptionSetValue(Choices.Value(choice, to));
        if (scope == Scope.Requisition && to == Transitions.Status.Closed)
        {
            update["ta_closedat"] = DateTime.UtcNow;
        }

        service.Update(update);

        var requisitionId = scope == Scope.Requisition ? targetId : row.GetAttributeValue<EntityReference>("ta_requisition").Id;
        var logId = Log.Write(
            service,
            requisitionId,
            scope == Scope.Application ? targetId : (Guid?)null,
            "Transition",
            action,
            from,
            to,
            actorId,
            source,
            comment,
            correlationId ?? row.GetAttributeValue<string>("ta_correlationid"));

        return new Outcome(from, to, logId);
    }

    private static string? Optional(IPluginExecutionContext context, string name)
    {
        return context.InputParameters.Contains(name) && context.InputParameters[name] is string s && s.Length > 0 ? s : null;
    }

    /// <summary>Result of a transition. A plain class: net462 has no System.ValueTuple and the sandbox loads no extra assemblies.</summary>
    internal sealed class Outcome
    {
        public Outcome(string from, string to, Guid? logId)
        {
            From = from;
            To = to;
            LogId = logId;
        }

        public string From { get; }

        public string To { get; }

        public Guid? LogId { get; }
    }
}
