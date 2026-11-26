using System;
using System.Collections.Generic;
using System.Linq;

namespace TA.Kernel.Plugins;

/// <summary>
/// Maps choice labels to option values. Values follow the publisher's choice value prefix (71000) in the order
/// listed in data-model/naming.md. If a choice is created in a different order, fix the numbers here, nowhere else.
/// </summary>
internal static class Choices
{
    private const int Base = 710000000;

    public static readonly IReadOnlyList<string> RequisitionStatus = new[] { "Draft", "Criteria review", "Criteria locked", "Screening", "Interviewing", "Decision pending", "Closed" };
    public static readonly IReadOnlyList<string> VersionStatus = new[] { "Draft", "Proposed", "Locked", "Published", "Approved", "Acknowledged", "Superseded" };
    public static readonly IReadOnlyList<string> Queue = new[] { "Unscreened", "Strong evidence", "Mixed", "Unclear", "Needs review", "Interview", "Hold" };
    public static readonly IReadOnlyList<string> Verdict = new[] { "Met", "Partly met", "Unclear" };
    public static readonly IReadOnlyList<string> CriterionType = new[] { "Must have", "Nice to have" };
    public static readonly IReadOnlyList<string> ParseStatus = new[] { "Pending", "Parsed", "Failed" };
    public static readonly IReadOnlyList<string> LogKind = new[] { "Transition", "Decision", "Outcome", "Reminder", "Error", "Access", "Watchlist" };
    public static readonly IReadOnlyList<string> ActionSource = new[] { "App", "Card", "Flow", "Kernel" };
    public static readonly IReadOnlyList<string> MarketMetric = MarketVerifier.Metrics;
    public static readonly IReadOnlyList<string> VideoInterviewStatus = new[] { "Invited", "In progress", "Submitted", "Reviewed", "Expired", "Withdrawn" };
    public static readonly IReadOnlyList<string> InterviewStatus = new[] { "Scheduled", "Feedback submitted", "Cancelled" };
    public static readonly IReadOnlyList<string> WatchlistStatus = Watchlist.Statuses;
    public static readonly IReadOnlyList<string> WatchlistDecision = Watchlist.Decisions;
    public static readonly IReadOnlyList<string> WatchlistList = Watchlist.Lists;
    public static readonly IReadOnlyList<string> QuestionKind = new[] { "Question", "Probe", "Screening" };
    public static readonly IReadOnlyList<string> RoundType = ScreeningForm.RoundTypes;
    public static readonly IReadOnlyList<string> AnswerType = ScreeningForm.AnswerTypeList;

    public static int Value(IReadOnlyList<string> choice, string label)
    {
        var index = choice.ToList().FindIndex(l => string.Equals(l, label, StringComparison.Ordinal));
        if (index < 0)
        {
            throw new ArgumentException($"Unknown label '{label}'.", nameof(label));
        }

        return Base + index;
    }

    public static string Label(IReadOnlyList<string> choice, int value)
    {
        var index = value - Base;
        if (index < 0 || index >= choice.Count)
        {
            throw new ArgumentException($"Unknown option value {value}.", nameof(value));
        }

        return choice[index];
    }
}
