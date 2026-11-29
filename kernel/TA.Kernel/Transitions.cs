using System;
using System.Collections.Generic;
using System.Linq;

namespace TA.Kernel;

public enum Scope
{
    Requisition,

    /// <summary>One candidate on one requisition (ADR 0005); its label is the queue.</summary>
    Application,

    /// <summary>One one-way video interview of an application (ADR 0003); its label is the video interview status.</summary>
    VideoInterview,

    /// <summary>One interview of an application at one level, with one interviewer (ADR 0011); its label is the interview status.</summary>
    Interview,
}

public sealed class TransitionRule
{
    public TransitionRule(Scope scope, string[] from, string action, string[] to)
    {
        Scope = scope;
        From = from;
        Action = action;
        To = to;
    }

    public Scope Scope { get; }

    /// <summary>Labels the row may currently have. Empty means any value.</summary>
    public string[] From { get; }

    public string Action { get; }

    /// <summary>Allowed target labels. One entry for a fixed target, several when the caller chooses (Triage).</summary>
    public string[] To { get; }
}

public sealed class TransitionNotAllowedException : Exception
{
    public TransitionNotAllowedException(string message)
        : base(message)
    {
    }
}

/// <summary>The allowed-transition table from data-model/transitions.md. The only place status and queue rules live.</summary>
public static class Transitions
{
    public static class Status
    {
        public const string Draft = "Draft";
        public const string CriteriaReview = "Criteria review";
        public const string CriteriaLocked = "Criteria locked";
        public const string Screening = "Screening";
        public const string Interviewing = "Interviewing";
        public const string DecisionPending = "Decision pending";
        public const string Closed = "Closed";
    }

    public static class Queue
    {
        public const string Unscreened = "Unscreened";
        public const string StrongEvidence = "Strong evidence";
        public const string Mixed = "Mixed";
        public const string Unclear = "Unclear";
        public const string NeedsReview = "Needs review";
        public const string Interview = "Interview";
        public const string Hold = "Hold";
    }

    /// <summary>A video interview's session, never a verdict: reviewers rate on scorecards (ADR 0003).</summary>
    public static class VideoStatus
    {
        public const string Invited = "Invited";
        public const string InProgress = "In progress";
        public const string Submitted = "Submitted";
        public const string Reviewed = "Reviewed";
        public const string Expired = "Expired";
        public const string Withdrawn = "Withdrawn";
    }

    /// <summary>An assigned interview (ADR 0011): scheduled, then the interviewer's feedback, or cancelled.</summary>
    public static class InterviewStatus
    {
        public const string Scheduled = "Scheduled";
        public const string FeedbackSubmitted = "Feedback submitted";
        public const string Cancelled = "Cancelled";
    }

    /// <summary>The From value of a row whose status has never been set (a requisition just created).</summary>
    private const string NoValue = "";

    private static readonly string[] ScreenedQueues = { Queue.StrongEvidence, Queue.Mixed, Queue.Unclear, Queue.NeedsReview };

    /// <summary>Requisition statuses in the order a requisition moves through them.</summary>
    private static readonly string[] StatusOrder =
    {
        Status.Draft, Status.CriteriaReview, Status.CriteriaLocked, Status.Screening, Status.Interviewing, Status.DecisionPending, Status.Closed,
    };

    /// <summary>
    /// The statuses a flow may advance a requisition to. Criteria locked only records a lock already made: a person's
    /// (the card's or the app's Lock button), or the extraction flow's automatic one (ADR 0020). Other decisions and
    /// closing stay with people.
    /// </summary>
    private static readonly string[] AdvanceTargets = { Status.CriteriaReview, Status.CriteriaLocked, Status.Screening, Status.Interviewing };

    public static readonly IReadOnlyList<TransitionRule> Rules = new[]
    {
        new TransitionRule(Scope.Requisition, new[] { NoValue }, "Open", new[] { Status.Draft }),
        new TransitionRule(Scope.Requisition, new[] { Status.Draft }, "SubmitCriteria", new[] { Status.CriteriaReview }),
        new TransitionRule(Scope.Requisition, new[] { Status.CriteriaReview }, "RequestChanges", new[] { Status.Draft }),
        new TransitionRule(Scope.Requisition, new[] { Status.CriteriaReview }, "LockCriteria", new[] { Status.CriteriaLocked }),
        new TransitionRule(Scope.Requisition, new[] { Status.CriteriaLocked, Status.Screening }, "ReopenCriteria", new[] { Status.CriteriaReview }),
        new TransitionRule(Scope.Requisition, new[] { Status.CriteriaLocked }, "StartScreening", new[] { Status.Screening }),
        new TransitionRule(Scope.Requisition, new[] { Status.Screening }, "StartInterviews", new[] { Status.Interviewing }),
        new TransitionRule(Scope.Requisition, new[] { Status.Interviewing }, "AllScorecardsIn", new[] { Status.DecisionPending }),
        new TransitionRule(Scope.Requisition, new[] { Status.Interviewing }, "AllFeedbackIn", new[] { Status.DecisionPending }),
        new TransitionRule(Scope.Requisition, new[] { Status.DecisionPending }, "CloseRequisition", new[] { Status.Closed }),

        new TransitionRule(Scope.Application, new[] { Queue.Unscreened }, "Triage", ScreenedQueues),
        new TransitionRule(Scope.Application, ScreenedQueues.Concat(new[] { Queue.Hold }).ToArray(), "MoveToInterview", new[] { Queue.Interview }),
        new TransitionRule(Scope.Application, ScreenedQueues.Concat(new[] { Queue.Interview }).ToArray(), "PutOnHold", new[] { Queue.Hold }),
        new TransitionRule(Scope.Application, new[] { Queue.Hold }, "ReturnToReview", new[] { Queue.NeedsReview }),
        new TransitionRule(Scope.Application, ScreenedQueues.Concat(new[] { Queue.Interview, Queue.Hold }).ToArray(), "Retriage", new[] { Queue.Unscreened }),

        new TransitionRule(Scope.VideoInterview, new[] { NoValue }, "Invite", new[] { VideoStatus.Invited }),
        new TransitionRule(Scope.VideoInterview, new[] { VideoStatus.Invited }, "Start", new[] { VideoStatus.InProgress }),
        new TransitionRule(Scope.VideoInterview, new[] { VideoStatus.InProgress }, "Submit", new[] { VideoStatus.Submitted }),
        new TransitionRule(Scope.VideoInterview, new[] { VideoStatus.Submitted }, "MarkReviewed", new[] { VideoStatus.Reviewed }),
        new TransitionRule(Scope.VideoInterview, new[] { VideoStatus.Invited, VideoStatus.InProgress }, "Expire", new[] { VideoStatus.Expired }),
        new TransitionRule(Scope.VideoInterview, new[] { VideoStatus.Invited, VideoStatus.InProgress }, "Withdraw", new[] { VideoStatus.Withdrawn }),

        new TransitionRule(Scope.Interview, new[] { NoValue }, "Schedule", new[] { InterviewStatus.Scheduled }),
        new TransitionRule(Scope.Interview, new[] { InterviewStatus.Scheduled }, "SubmitFeedback", new[] { InterviewStatus.FeedbackSubmitted }),
        new TransitionRule(Scope.Interview, new[] { InterviewStatus.Scheduled }, "Cancel", new[] { InterviewStatus.Cancelled }),
    };

    /// <summary>
    /// Returns the new label for <paramref name="action"/> applied to a row currently at <paramref name="from"/>.
    /// <paramref name="requestedTo"/> is only consulted when the rule allows several targets.
    /// </summary>
    public static string Apply(Scope scope, string from, string action, string? requestedTo = null)
    {
        if (string.IsNullOrWhiteSpace(from))
        {
            // An application with no queue is unscreened; a requisition or video interview with no status can only be
            // opened or invited.
            from = scope == Scope.Application ? Queue.Unscreened : NoValue;
        }

        var rule = Rules.FirstOrDefault(r =>
            r.Scope == scope
            && string.Equals(r.Action, action, StringComparison.Ordinal)
            && (r.From.Length == 0 || r.From.Contains(from, StringComparer.Ordinal)));

        if (rule is null)
        {
            throw new TransitionNotAllowedException($"{action} is not allowed from '{from}' on {scope}.");
        }

        if (rule.To.Length == 1)
        {
            return rule.To[0];
        }

        if (requestedTo is null || !rule.To.Contains(requestedTo, StringComparer.Ordinal))
        {
            throw new TransitionNotAllowedException($"{action} requires a target in [{string.Join(", ", rule.To)}].");
        }

        return requestedTo;
    }

    /// <summary>Actions that record a person's decision. ta_Transition refuses them without an actor (rule 3).</summary>
    public static readonly IReadOnlyList<string> HumanActions = new[]
    {
        "LockCriteria", "RequestChanges", "MoveToInterview", "PutOnHold", "ReturnToReview", "CloseRequisition", "MarkReviewed",
        "Schedule", "SubmitFeedback", "Cancel", "AllFeedbackIn",
    };

    /// <summary>
    /// Whether a LockCriteria step records a lock no person made (ADR 0020): the latest criteria version is Locked with
    /// nobody named on it, no person is named on the call, and the caller is a flow. The flow that extracts criteria
    /// locks them when the environment's setting says so; the app and the cards can only ever record a person's lock.
    /// </summary>
    public static bool IsAutomaticLock(string action, bool lockedByPerson, bool hasActor, string source)
    {
        return action == "LockCriteria" && !lockedByPerson && !hasActor && string.Equals(source, "Flow", StringComparison.Ordinal);
    }

    /// <summary>
    /// Throws when <paramref name="action"/> is a person's decision and no person is named. The one exception is a
    /// criteria lock recorded as automatic (<see cref="IsAutomaticLock"/>); every other decision always names its person.
    /// </summary>
    public static void CheckActor(string action, bool hasActor, bool automaticLock = false)
    {
        if (automaticLock && action == "LockCriteria")
        {
            return;
        }

        if (!hasActor && HumanActions.Contains(action, StringComparer.Ordinal))
        {
            throw new TransitionNotAllowedException($"{action} records a person's decision and needs the person (ActorId).");
        }
    }

    /// <summary>
    /// Whether an application move also starts interviews on its requisition: the first candidate a person moves to
    /// Interview takes a Screening requisition to Interviewing (StartInterviews). The interview kit is built straight after
    /// the lock, so building it no longer moves the requisition.
    /// </summary>
    public static bool StartsInterviews(string applicationAction, string requisitionStatus)
    {
        return applicationAction == "MoveToInterview" && requisitionStatus == Status.Screening;
    }

    /// <summary>
    /// What an interviewer recommends after an interview (ADR 0015), the choice "Recommendation" in its order. A
    /// recommendation, never a decision: the hiring manager records the outcome. Never counted, totalled or ranked.
    /// </summary>
    public static readonly IReadOnlyList<string> Recommendations = new[] { "Move ahead", "Hold", "Reject" };

    /// <summary>SubmitFeedback needs the interviewer's recommendation and written feedback (rule 9: both are theirs).</summary>
    public static void CheckFeedback(bool hasRecommendation, string? feedback)
    {
        if (!hasRecommendation)
        {
            throw new TransitionNotAllowedException("Choose a recommendation before submitting the feedback: Move ahead, Hold or Reject.");
        }

        if (string.IsNullOrWhiteSpace(feedback))
        {
            throw new TransitionNotAllowedException("Write the feedback before submitting: what you heard that supports your recommendation.");
        }
    }

    /// <summary>Schedule needs the application shortlisted (Interview queue) on a requisition that is interviewing.</summary>
    public static void CheckSchedule(string applicationQueue, string requisitionStatus)
    {
        if (applicationQueue != Queue.Interview)
        {
            var queue = string.IsNullOrWhiteSpace(applicationQueue) ? Queue.Unscreened : applicationQueue;
            throw new TransitionNotAllowedException($"Only a candidate in the Interview queue can be scheduled; this one is in {queue}.");
        }

        if (requisitionStatus != Status.Interviewing)
        {
            throw new TransitionNotAllowedException($"Interviews are scheduled while the requisition is Interviewing; it is {requisitionStatus}.");
        }
    }

    /// <summary>
    /// Whether every interview on a requisition that was not cancelled has its feedback, with at least one: then a person
    /// may move it to Decision pending (AllFeedbackIn).
    /// </summary>
    public static bool AllFeedbackIn(IEnumerable<string> interviewStatuses)
    {
        var live = interviewStatuses.Where(s => s != InterviewStatus.Cancelled).ToList();
        return live.Count > 0 && live.All(s => s == InterviewStatus.FeedbackSubmitted);
    }

    /// <summary>The log comment of a LockCriteria step: who locked, or that nobody did.</summary>
    public static string LockComment(int version, bool automatic)
    {
        return automatic
            ? $"Criteria v{version} were locked automatically; no person locked them (ADR 0020)."
            : $"Criteria v{version} was locked by a person in the app.";
    }

    /// <summary>LockCriteria only records a lock already made: the latest criteria version must already be Locked.</summary>
    public static void CheckLock(bool criteriaLocked)
    {
        if (!criteriaLocked)
        {
            throw new TransitionNotAllowedException("The criteria are not locked yet: lock the latest criteria version first.");
        }
    }

    /// <summary>
    /// Invite's preconditions beyond the video interview's own status: only a shortlisted application (Interview queue)
    /// on a requisition that is interviewing. Throws <see cref="TransitionNotAllowedException"/> otherwise.
    /// </summary>
    public static void CheckInvite(string applicationQueue, string requisitionStatus)
    {
        if (applicationQueue != Queue.Interview)
        {
            var queue = string.IsNullOrWhiteSpace(applicationQueue) ? Queue.Unscreened : applicationQueue;
            throw new TransitionNotAllowedException($"Only an application in the Interview queue can be invited; this one is in {queue}.");
        }

        if (requisitionStatus != Status.Interviewing)
        {
            throw new TransitionNotAllowedException($"Video interviews need the requisition in Interviewing; it is {requisitionStatus}.");
        }
    }

    /// <summary>
    /// The forward actions that take a requisition from <paramref name="from"/> to <paramref name="target"/>, each one an
    /// allowed rule. Empty when it is already at or past the target, with one exception: Criteria review from Criteria
    /// locked or Screening is ReopenCriteria (a person clicked Extract criteria again). Decision pending and Closed
    /// refuse all AI work. Criteria locked, Screening and Interviewing always need the latest criteria version locked by a person
    /// (<paramref name="criteriaLocked"/>), so nobody screens or interviews against criteria that are being revised.
    /// </summary>
    public static IReadOnlyList<string> AdvancePath(string from, string target, bool criteriaLocked)
    {
        if (!AdvanceTargets.Contains(target, StringComparer.Ordinal))
        {
            throw new TransitionNotAllowedException($"A flow cannot advance a requisition to '{target}'.");
        }

        var opening = string.IsNullOrWhiteSpace(from);
        var current = opening ? Status.Draft : from;
        var start = Array.IndexOf(StatusOrder, current);
        var end = Array.IndexOf(StatusOrder, target);
        if (start < 0)
        {
            throw new TransitionNotAllowedException($"Unknown requisition status '{from}'.");
        }

        if (current == Status.DecisionPending || current == Status.Closed)
        {
            throw new TransitionNotAllowedException($"The requisition is {current}; it takes no more AI work.");
        }

        // Extracting criteria again on a locked requisition reopens them; interviews already running are left alone.
        if (target == Status.CriteriaReview && (current == Status.CriteriaLocked || current == Status.Screening))
        {
            return new[] { "ReopenCriteria" };
        }

        if (end >= Array.IndexOf(StatusOrder, Status.CriteriaLocked) && !criteriaLocked)
        {
            throw new TransitionNotAllowedException("The criteria are not locked yet: set the latest criteria version's Version status to Locked first.");
        }

        var actions = new List<string>();
        if (opening)
        {
            actions.Add("Open");
        }

        for (var i = start; i < end; i++)
        {
            var rule = Rules.First(r =>
                r.Scope == Scope.Requisition && r.From.Contains(StatusOrder[i], StringComparer.Ordinal) && r.To.SequenceEqual(new[] { StatusOrder[i + 1] }));
            actions.Add(rule.Action);
        }

        return actions;
    }

    /// <summary>
    /// Whether Advance to <paramref name="target"/> makes the latest criteria version the requisition's current one:
    /// on every step that needs locked criteria (Criteria locked, Screening, Interviewing), when that version is locked.
    /// A new proposal (Criteria review) is never current until a person locks it.
    /// </summary>
    public static bool RecordsCurrentCriteria(string target, bool criteriaLocked)
    {
        return criteriaLocked && (target == Status.CriteriaLocked || target == Status.Screening || target == Status.Interviewing);
    }

    /// <summary>
    /// The queue actions ta_Screen applies after a new evidence version: an unscreened application is triaged, one in an
    /// automatic queue is retriaged then triaged, and one a person put in Interview or Hold stays there.
    /// </summary>
    public static IReadOnlyList<string> TriageActions(string currentQueue)
    {
        if (string.IsNullOrWhiteSpace(currentQueue) || currentQueue == Queue.Unscreened)
        {
            return new[] { "Triage" };
        }

        return ScreenedQueues.Contains(currentQueue, StringComparer.Ordinal) ? new[] { "Retriage", "Triage" } : Array.Empty<string>();
    }
}
