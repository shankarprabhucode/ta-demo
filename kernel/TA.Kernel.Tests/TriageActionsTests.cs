using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class TriageActionsTests
{
    [Theory]
    [InlineData("Unscreened")]
    [InlineData("")]
    public void An_unscreened_candidate_is_triaged(string current)
    {
        Assert.Equal(new[] { "Triage" }, Transitions.TriageActions(current));
    }

    [Theory]
    [InlineData("Strong evidence")]
    [InlineData("Mixed")]
    [InlineData("Unclear")]
    [InlineData("Needs review")]
    public void A_candidate_in_an_automatic_queue_is_retriaged(string current)
    {
        Assert.Equal(new[] { "Retriage", "Triage" }, Transitions.TriageActions(current));
    }

    [Theory]
    [InlineData("Interview")]
    [InlineData("Hold")]
    public void A_candidate_a_person_moved_stays_where_they_put_it(string current)
    {
        Assert.Empty(Transitions.TriageActions(current));
    }

    [Fact]
    public void A_candidate_with_no_queue_counts_as_unscreened()
    {
        Assert.Equal("Mixed", Transitions.Apply(Scope.Application, string.Empty, "Triage", "Mixed"));
    }

    [Fact]
    public void A_requisition_with_no_status_is_still_refused()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Requisition, string.Empty, "SubmitCriteria"));
    }
}
