using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class AdvanceTests
{
    [Theory]
    [InlineData("Draft", "Criteria review", true, new[] { "SubmitCriteria" })]
    [InlineData("Criteria review", "Screening", true, new[] { "LockCriteria", "StartScreening" })]
    [InlineData("Criteria locked", "Screening", true, new[] { "StartScreening" })]
    [InlineData("Draft", "Screening", true, new[] { "SubmitCriteria", "LockCriteria", "StartScreening" })]
    [InlineData("Screening", "Interviewing", true, new[] { "StartInterviews" })]
    [InlineData("Criteria review", "Interviewing", true, new[] { "LockCriteria", "StartScreening", "StartInterviews" })]
    public void Advance_walks_forward_through_the_allowed_rules(string from, string target, bool criteriaLocked, string[] expected)
    {
        Assert.Equal(expected, Transitions.AdvancePath(from, target, criteriaLocked));
    }

    [Theory]
    [InlineData("Criteria review", "Criteria review")]
    [InlineData("Screening", "Screening")]
    [InlineData("Interviewing", "Interviewing")]
    public void Advance_to_the_current_status_does_nothing(string from, string target)
    {
        Assert.Empty(Transitions.AdvancePath(from, target, criteriaLocked: true));
    }

    [Theory]
    [InlineData("Interviewing", "Criteria review")]
    [InlineData("Interviewing", "Screening")]
    public void Advance_past_the_target_does_nothing(string from, string target)
    {
        Assert.Empty(Transitions.AdvancePath(from, target, criteriaLocked: true));
    }

    [Theory]
    [InlineData("Criteria locked")]
    [InlineData("Screening")]
    public void Extracting_criteria_again_after_the_lock_reopens_them(string from)
    {
        Assert.Equal(new[] { "ReopenCriteria" }, Transitions.AdvancePath(from, "Criteria review", criteriaLocked: true));
        Assert.Equal("Criteria review", Transitions.Apply(Scope.Requisition, from, "ReopenCriteria"));
    }

    [Theory]
    [InlineData("Decision pending", "Criteria review")]
    [InlineData("Decision pending", "Screening")]
    [InlineData("Closed", "Interviewing")]
    [InlineData("Closed", "Criteria review")]
    public void A_decided_or_closed_requisition_takes_no_more_ai_work(string from, string target)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.AdvancePath(from, target, criteriaLocked: true));
    }

    [Fact]
    public void Advance_to_criteria_review_does_not_need_locked_criteria()
    {
        Assert.Equal(new[] { "ReopenCriteria" }, Transitions.AdvancePath("Screening", "Criteria review", criteriaLocked: false));
    }

    [Theory]
    [InlineData("Screening", "Screening")]
    [InlineData("Interviewing", "Screening")]
    [InlineData("Interviewing", "Interviewing")]
    public void Screening_and_interviews_always_need_the_latest_criteria_locked(string from, string target)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.AdvancePath(from, target, criteriaLocked: false));
    }

    [Theory]
    [InlineData("Criteria review", "Screening")]
    [InlineData("Draft", "Interviewing")]
    public void Advance_needs_criteria_locked_by_a_person_to_pass_criteria_review(string from, string target)
    {
        var ex = Assert.Throws<TransitionNotAllowedException>(() => Transitions.AdvancePath(from, target, criteriaLocked: false));
        Assert.Contains("Locked", ex.Message, System.StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("Criteria review", true, new[] { "LockCriteria" })]
    [InlineData("Draft", true, new[] { "SubmitCriteria", "LockCriteria" })]
    [InlineData("Criteria locked", true, new string[0])]
    [InlineData("Interviewing", true, new string[0])]
    public void Advance_to_criteria_locked_records_the_lock_a_person_made(string from, bool criteriaLocked, string[] expected)
    {
        Assert.Equal(expected, Transitions.AdvancePath(from, "Criteria locked", criteriaLocked));
    }

    [Fact]
    public void Advance_to_criteria_locked_needs_the_criteria_locked()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.AdvancePath("Criteria review", "Criteria locked", criteriaLocked: false));
    }

    [Theory]
    [InlineData("Decision pending")]
    [InlineData("Closed")]
    [InlineData("Draft")]
    public void Advance_only_reaches_the_statuses_a_flow_may_set(string target)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.AdvancePath("Draft", target, criteriaLocked: true));
    }

    [Fact]
    public void Advance_from_an_empty_status_opens_the_requisition_first()
    {
        Assert.Equal(new[] { "Open", "SubmitCriteria" }, Transitions.AdvancePath(string.Empty, "Criteria review", criteriaLocked: false));
    }

    [Fact]
    public void Every_advance_step_is_an_allowed_rule()
    {
        var status = "Draft";
        foreach (var action in Transitions.AdvancePath(status, "Interviewing", criteriaLocked: true))
        {
            status = Transitions.Apply(Scope.Requisition, status, action);
        }

        Assert.Equal("Interviewing", status);
    }
}
