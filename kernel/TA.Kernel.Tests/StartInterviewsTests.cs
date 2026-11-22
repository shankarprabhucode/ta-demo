using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class StartInterviewsTests
{
    [Fact]
    public void The_first_candidate_moved_to_Interview_starts_interviews_on_a_screening_requisition()
    {
        Assert.True(Transitions.StartsInterviews("MoveToInterview", "Screening"));
    }

    [Theory]
    [InlineData("MoveToInterview", "Interviewing")]
    [InlineData("MoveToInterview", "Decision pending")]
    [InlineData("MoveToInterview", "Closed")]
    [InlineData("MoveToInterview", "Criteria locked")]
    [InlineData("PutOnHold", "Screening")]
    [InlineData("ReturnToReview", "Screening")]
    [InlineData("Triage", "Screening")]
    public void Other_moves_or_statuses_leave_the_requisition_where_it_is(string action, string requisitionStatus)
    {
        Assert.False(Transitions.StartsInterviews(action, requisitionStatus));
    }
}
