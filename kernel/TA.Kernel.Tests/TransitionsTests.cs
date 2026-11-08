using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class TransitionsTests
{
    [Theory]
    [InlineData("Draft", "SubmitCriteria", "Criteria review")]
    [InlineData("Criteria review", "RequestChanges", "Draft")]
    [InlineData("Criteria review", "LockCriteria", "Criteria locked")]
    [InlineData("Criteria locked", "ReopenCriteria", "Criteria review")]
    [InlineData("Screening", "ReopenCriteria", "Criteria review")]
    [InlineData("Criteria locked", "StartScreening", "Screening")]
    [InlineData("Screening", "StartInterviews", "Interviewing")]
    [InlineData("Interviewing", "AllScorecardsIn", "Decision pending")]
    [InlineData("Decision pending", "CloseRequisition", "Closed")]
    public void Requisition_allowed_transitions(string from, string action, string expected)
    {
        Assert.Equal(expected, Transitions.Apply(Scope.Requisition, from, action));
    }

    [Fact]
    public void Scopes_are_requisition_and_application()
    {
        // ta_Transition parses the Scope input by name; the old "Candidate" scope is gone (ADR 0005).
        Assert.True(System.Enum.TryParse<Scope>("Application", true, out var scope) && scope == Scope.Application);
        Assert.False(System.Enum.TryParse<Scope>("Candidate", true, out _));
    }

    [Theory]
    [InlineData("Draft", "LockCriteria")]
    [InlineData("Closed", "Reopen")]
    [InlineData("Interviewing", "ReopenCriteria")]
    [InlineData("Screening", "CloseRequisition")]
    [InlineData("Draft", "Reject")]
    public void Requisition_refused_transitions(string from, string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Requisition, from, action));
    }

    [Theory]
    [InlineData("Strong evidence", "MoveToInterview", "Interview")]
    [InlineData("Hold", "MoveToInterview", "Interview")]
    [InlineData("Interview", "PutOnHold", "Hold")]
    [InlineData("Needs review", "PutOnHold", "Hold")]
    [InlineData("Hold", "ReturnToReview", "Needs review")]
    [InlineData("Interview", "Retriage", "Unscreened")]
    public void Application_allowed_transitions(string from, string action, string expected)
    {
        Assert.Equal(expected, Transitions.Apply(Scope.Application, from, action));
    }

    [Theory]
    [InlineData("Strong evidence")]
    [InlineData("Mixed")]
    [InlineData("Unclear")]
    [InlineData("Needs review")]
    public void Triage_moves_an_unscreened_candidate_to_the_requested_queue(string target)
    {
        Assert.Equal(target, Transitions.Apply(Scope.Application, "Unscreened", "Triage", target));
    }

    [Fact]
    public void Triage_refuses_interview_as_a_target()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Application, "Unscreened", "Triage", "Interview"));
    }

    [Theory]
    [InlineData("Unscreened", "MoveToInterview")]
    [InlineData("Unscreened", "Retriage")]
    [InlineData("Interview", "ReturnToReview")]
    [InlineData("Mixed", "Reject")]
    public void Application_refused_transitions(string from, string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Application, from, action));
    }

    [Fact]
    public void A_new_requisition_is_opened_to_draft()
    {
        Assert.Equal("Draft", Transitions.Apply(Scope.Requisition, string.Empty, "Open"));
    }

    [Theory]
    [InlineData("Draft")]
    [InlineData("Screening")]
    public void Open_only_applies_to_a_requisition_without_status(string from)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Requisition, from, "Open"));
    }

    [Fact]
    public void No_rule_mentions_reject()
    {
        Assert.DoesNotContain(Transitions.Rules, r => r.Action.Contains("Reject", System.StringComparison.OrdinalIgnoreCase));
    }
}
