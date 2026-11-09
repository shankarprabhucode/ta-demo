using System.Linq;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class VideoInterviewTransitionsTests
{
    [Theory]
    [InlineData("", "Invite", "Invited")]
    [InlineData("Invited", "Start", "In progress")]
    [InlineData("In progress", "Submit", "Submitted")]
    [InlineData("Submitted", "MarkReviewed", "Reviewed")]
    [InlineData("Invited", "Expire", "Expired")]
    [InlineData("In progress", "Expire", "Expired")]
    [InlineData("Invited", "Withdraw", "Withdrawn")]
    [InlineData("In progress", "Withdraw", "Withdrawn")]
    public void Allowed_transitions(string from, string action, string expected)
    {
        Assert.Equal(expected, Transitions.Apply(Scope.VideoInterview, from, action));
    }

    [Theory]
    [InlineData("Invited", "Invite")]
    [InlineData("Invited", "Submit")]
    [InlineData("Invited", "MarkReviewed")]
    [InlineData("Submitted", "Start")]
    [InlineData("Submitted", "Expire")]
    [InlineData("Submitted", "Withdraw")]
    [InlineData("Reviewed", "MarkReviewed")]
    [InlineData("Expired", "Start")]
    [InlineData("Withdrawn", "Start")]
    [InlineData("", "Start")]
    [InlineData("In progress", "Reject")]
    public void Refused_transitions(string from, string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.VideoInterview, from, action));
    }

    [Fact]
    public void Scope_parses_by_name_for_the_custom_api()
    {
        Assert.True(System.Enum.TryParse<Scope>("VideoInterview", true, out var scope) && scope == Scope.VideoInterview);
    }

    [Fact]
    public void A_video_interview_never_reaches_a_verdict()
    {
        // Rule 3 and 9: the statuses describe the session, never a pass or a fail.
        var targets = Transitions.Rules.Where(r => r.Scope == Scope.VideoInterview).SelectMany(r => r.To);
        Assert.DoesNotContain(targets, t => t.Contains("Pass") || t.Contains("Fail") || t.Contains("Reject"));
    }

    [Fact]
    public void Invite_needs_an_application_in_interview_on_an_interviewing_requisition()
    {
        Transitions.CheckInvite("Interview", "Interviewing");

        var queue = Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckInvite("Strong evidence", "Interviewing"));
        Assert.Equal("Only an application in the Interview queue can be invited; this one is in Strong evidence.", queue.Message);

        var status = Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckInvite("Interview", "Decision pending"));
        Assert.Equal("Video interviews need the requisition in Interviewing; it is Decision pending.", status.Message);

        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckInvite("", "Interviewing"));
    }
}
