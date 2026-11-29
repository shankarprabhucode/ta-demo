using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_Transition. Inputs: Scope ("Requisition" | "Application" | "VideoInterview" | "Interview"), TargetId, Action, To (Triage and Advance),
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

        try
        {
            Transitions.CheckActor(action, actorId.HasValue);
            if (scope == Scope.Requisition && action == "LockCriteria")
            {
                Transitions.CheckLock(IsLocked(LatestCriteriaVersion(service, targetId)));
            }

            if (scope == Scope.Application && action == "MoveToInterview")
            {
                var watchlist = WatchlistCheck.ReadForApplication(service, targetId);
                Watchlist.CheckMoveToInterview(watchlist.Status, watchlist.Decision);
            }

            if (scope == Scope.Requisition && action == "AllFeedbackIn" && !Transitions.AllFeedbackIn(InterviewStatuses(service, targetId)))
            {
                throw new TransitionNotAllowedException("Some interviews are still waiting for feedback: submit or cancel each one first.");
            }
        }
        catch (TransitionNotAllowedException ex)
        {
            throw new InvalidPluginExecutionException(ex.Message, ex);
        }

        var outcome = Apply(service, scope, targetId, action, requestedTo, actorId, source, comment, correlationId);

        if (scope == Scope.Application && outcome.RequisitionId is Guid requisitionId)
        {
            var status = service.Retrieve("ta_requisition", requisitionId, new ColumnSet("ta_status")).GetAttributeValue<OptionSetValue>("ta_status");
            if (status is not null && Transitions.StartsInterviews(action, Choices.Label(Choices.RequisitionStatus, status.Value)))
            {
                Apply(service, Scope.Requisition, requisitionId, "StartInterviews", null, actorId, source, "The first candidate was moved to Interview.", correlationId);
            }
        }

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
        var criteriaLocked = IsLocked(latest);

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
            var lockedBy = latest?.GetAttributeValue<EntityReference>("ta_lockedby")?.Id;
            var stepActor = isLock ? lockedBy ?? actorId : actorId;

            // A lock nobody made (ADR 0020): the flow that extracted the criteria locked them and names no person.
            var automatic = Transitions.IsAutomaticLock(step, lockedBy.HasValue, stepActor.HasValue, source);
            try
            {
                Transitions.CheckActor(step, stepActor.HasValue, automatic);
            }
            catch (TransitionNotAllowedException ex)
            {
                throw new InvalidPluginExecutionException(ex.Message, ex);
            }

            var stepComment = isLock ? Transitions.LockComment(latest?.GetAttributeValue<int>("ta_version") ?? 0, automatic) : comment;
            logId = Apply(service, Scope.Requisition, requisitionId, step, null, stepActor, source, stepComment, correlationId).LogId;
        }

        return new Outcome(from, path.Count == 0 ? from : target, logId);
    }

    private static bool IsLocked(Entity? version)
    {
        var status = version?.GetAttributeValue<OptionSetValue>("ta_versionstatus");
        return status is not null && Choices.Label(Choices.VersionStatus, status.Value) == "Locked";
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
        string table;
        string column;
        IReadOnlyList<string> choice;
        ColumnSet columns;
        switch (scope)
        {
            case Scope.Requisition:
                // A requisition has no Requisition lookup; the other rows carry one.
                table = "ta_requisition";
                column = "ta_status";
                choice = Choices.RequisitionStatus;
                columns = new ColumnSet(column, "ta_correlationid");
                break;
            case Scope.Application:
                table = "ta_application";
                column = "ta_queue";
                choice = Choices.Queue;
                columns = new ColumnSet(column, "ta_requisition", "ta_correlationid");
                break;
            case Scope.Interview:
                table = "ta_interview";
                column = "ta_interviewstatus";
                choice = Choices.InterviewStatus;
                columns = new ColumnSet(column, "ta_requisition", "ta_application", "ta_interviewlevel", "ta_recommendation", "ta_feedback", "ta_correlationid");
                break;
            default:
                table = "ta_videointerview";
                column = "ta_videointerviewstatus";
                choice = Choices.VideoInterviewStatus;
                columns = new ColumnSet(column, "ta_requisition", "ta_application", "ta_correlationid");
                break;
        }

        var row = service.Retrieve(table, targetId, columns);
        var current = row.GetAttributeValue<OptionSetValue>(column);
        var from = current is null ? string.Empty : Choices.Label(choice, current.Value);
        var requisitionId = scope == Scope.Requisition ? targetId : row.GetAttributeValue<EntityReference>("ta_requisition").Id;
        var applicationId = scope switch
        {
            Scope.Application => targetId,
            Scope.VideoInterview or Scope.Interview => row.GetAttributeValue<EntityReference>("ta_application")?.Id,
            _ => (Guid?)null,
        };

        string to;
        try
        {
            to = Transitions.Apply(scope, from, action, requestedTo);
            if (scope == Scope.VideoInterview && action == "Invite")
            {
                CheckInvite(service, requisitionId, applicationId);
            }

            if (scope == Scope.Interview && action == "Schedule")
            {
                CheckSchedule(service, requisitionId, applicationId);
            }

            if (scope == Scope.Interview && action == "SubmitFeedback")
            {
                Transitions.CheckFeedback(row.GetAttributeValue<OptionSetValue>("ta_recommendation") is not null, row.GetAttributeValue<string>("ta_feedback"));
                CheckScreeningForm(service, targetId, row.GetAttributeValue<EntityReference>("ta_interviewlevel")?.Id);
            }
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

        if (scope == Scope.VideoInterview && to == Transitions.VideoStatus.Submitted)
        {
            update["ta_submittedat"] = DateTime.UtcNow;
        }

        if (scope == Scope.VideoInterview && to == Transitions.VideoStatus.Reviewed)
        {
            update["ta_reviewedat"] = DateTime.UtcNow;
            if (actorId.HasValue)
            {
                update["ta_reviewedby"] = new EntityReference("systemuser", actorId.Value);
            }
        }

        if (scope == Scope.Interview && to == Transitions.InterviewStatus.FeedbackSubmitted)
        {
            update["ta_submittedat"] = DateTime.UtcNow;
        }

        service.Update(update);

        var logId = Log.Write(
            service,
            requisitionId,
            applicationId,
            "Transition",
            action,
            from,
            to,
            actorId,
            source,
            comment,
            correlationId ?? row.GetAttributeValue<string>("ta_correlationid"),
            scope == Scope.VideoInterview ? "Video interview" : scope == Scope.Interview ? "Interview" : null,
            scope == Scope.VideoInterview || scope == Scope.Interview ? targetId : (Guid?)null);

        return new Outcome(from, to, logId, requisitionId);
    }

    /// <summary>Invite needs the application shortlisted (Interview queue) on an interviewing requisition.</summary>
    private static void CheckInvite(IOrganizationService service, Guid requisitionId, Guid? applicationId)
    {
        if (applicationId is null)
        {
            throw new TransitionNotAllowedException("A video interview needs its application before it can be invited.");
        }

        var queue = service.Retrieve("ta_application", applicationId.Value, new ColumnSet("ta_queue")).GetAttributeValue<OptionSetValue>("ta_queue");
        var status = service.Retrieve("ta_requisition", requisitionId, new ColumnSet("ta_status")).GetAttributeValue<OptionSetValue>("ta_status");
        Transitions.CheckInvite(
            queue is null ? string.Empty : Choices.Label(Choices.Queue, queue.Value),
            status is null ? string.Empty : Choices.Label(Choices.RequisitionStatus, status.Value));
    }

    /// <summary>Schedule needs the application shortlisted (Interview queue) on an interviewing requisition.</summary>
    private static void CheckSchedule(IOrganizationService service, Guid requisitionId, Guid? applicationId)
    {
        if (applicationId is null)
        {
            throw new TransitionNotAllowedException("An interview needs its application before it can be scheduled.");
        }

        var queue = service.Retrieve("ta_application", applicationId.Value, new ColumnSet("ta_queue")).GetAttributeValue<OptionSetValue>("ta_queue");
        var status = service.Retrieve("ta_requisition", requisitionId, new ColumnSet("ta_status")).GetAttributeValue<OptionSetValue>("ta_status");
        Transitions.CheckSchedule(
            queue is null ? string.Empty : Choices.Label(Choices.Queue, queue.Value),
            status is null ? string.Empty : Choices.Label(Choices.RequisitionStatus, status.Value));
    }

    /// <summary>
    /// A recruiter screen (ADR 0014) is submitted only with its form complete: every required screening question of the
    /// round answered, each answer of its question's kind. Other rounds have no form.
    /// </summary>
    private static void CheckScreeningForm(IOrganizationService service, Guid interviewId, Guid? levelId)
    {
        if (levelId is null)
        {
            return;
        }

        var roundType = service.Retrieve("ta_interviewlevel", levelId.Value, new ColumnSet("ta_roundtype")).GetAttributeValue<OptionSetValue>("ta_roundtype");
        if (!ScreeningForm.NeedsForm(roundType is null ? null : Choices.Label(Choices.RoundType, roundType.Value)))
        {
            return;
        }

        var questionQuery = new QueryExpression("ta_kitquestion") { ColumnSet = new ColumnSet("ta_name", "ta_answertype", "ta_answerchoices", "ta_required") };
        questionQuery.Criteria.AddCondition("ta_interviewlevel", ConditionOperator.Equal, levelId.Value);
        questionQuery.Criteria.AddCondition("ta_kind", ConditionOperator.Equal, Choices.Value(Choices.QuestionKind, "Screening"));
        questionQuery.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
        questionQuery.AddOrder("ta_ordinal", OrderType.Ascending);
        var questions = service.RetrieveMultiple(questionQuery).Entities.Select(e =>
        {
            var type = e.GetAttributeValue<OptionSetValue>("ta_answertype");
            return new ScreeningQuestion(
                e.Id.ToString(),
                e.GetAttributeValue<string>("ta_name") ?? "Question",
                type is null ? ScreeningForm.AnswerTypes.Text : Choices.Label(Choices.AnswerType, type.Value),
                ScreeningForm.ParseChoices(e.GetAttributeValue<string>("ta_answerchoices")),
                e.GetAttributeValue<bool?>("ta_required") == true);
        }).ToList();

        var answerQuery = new QueryExpression("ta_screeninganswer") { ColumnSet = new ColumnSet("ta_kitquestion", "ta_answer") };
        answerQuery.Criteria.AddCondition("ta_interview", ConditionOperator.Equal, interviewId);
        answerQuery.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
        var answers = new Dictionary<string, string?>();
        foreach (var e in service.RetrieveMultiple(answerQuery).Entities)
        {
            var question = e.GetAttributeValue<EntityReference>("ta_kitquestion");
            if (question is not null)
            {
                answers[question.Id.ToString()] = e.GetAttributeValue<string>("ta_answer");
            }
        }

        ScreeningForm.CheckAnswers(questions, answers);
    }

    /// <summary>The status of every active interview on a requisition, for AllFeedbackIn.</summary>
    private static IEnumerable<string> InterviewStatuses(IOrganizationService service, Guid requisitionId)
    {
        var query = new QueryExpression("ta_interview") { ColumnSet = new ColumnSet("ta_interviewstatus") };
        query.Criteria.AddCondition("ta_requisition", ConditionOperator.Equal, requisitionId);
        query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
        return service.RetrieveMultiple(query).Entities
            .Select(e => e.GetAttributeValue<OptionSetValue>("ta_interviewstatus"))
            .Select(v => v is null ? string.Empty : Choices.Label(Choices.InterviewStatus, v.Value))
            .ToList();
    }

    private static string? Optional(IPluginExecutionContext context, string name)
    {
        return context.InputParameters.Contains(name) && context.InputParameters[name] is string s && s.Length > 0 ? s : null;
    }

    /// <summary>Result of a transition. A plain class: net462 has no System.ValueTuple and the sandbox loads no extra assemblies.</summary>
    internal sealed class Outcome
    {
        public Outcome(string from, string to, Guid? logId, Guid? requisitionId = null)
        {
            From = from;
            To = to;
            LogId = logId;
            RequisitionId = requisitionId;
        }

        public string From { get; }

        public string To { get; }

        public Guid? LogId { get; }

        /// <summary>The requisition the row belongs to.</summary>
        public Guid? RequisitionId { get; }
    }
}
