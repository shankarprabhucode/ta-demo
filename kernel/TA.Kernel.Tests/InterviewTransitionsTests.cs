using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class InterviewTransitionsTests
{
    [Theory]
    [InlineData("", "Schedule", "Scheduled")]
    [InlineData("Scheduled", "SubmitFeedback", "Feedback submitted")]
    [InlineData("Scheduled", "Cancel", "Cancelled")]
    public void An_interview_is_scheduled_then_gets_feedback_or_is_cancelled(string from, string action, string to)
    {
        Assert.Equal(to, Transitions.Apply(Scope.Interview, from, action));
    }

    [Theory]
    [InlineData("Feedback submitted", "SubmitFeedback")]
    [InlineData("Feedback submitted", "Cancel")]
    [InlineData("Cancelled", "SubmitFeedback")]
    [InlineData("Scheduled", "Schedule")]
    public void Submitted_and_cancelled_interviews_are_final(string from, string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.Apply(Scope.Interview, from, action));
    }

    [Theory]
    [InlineData("Schedule")]
    [InlineData("SubmitFeedback")]
    [InlineData("Cancel")]
    public void Interview_steps_are_a_persons_decision(string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckActor(action, hasActor: false));
    }

    [Fact]
    public void Feedback_needs_a_recommendation_and_written_feedback()
    {
        Transitions.CheckFeedback(hasRecommendation: true, feedback: "Clear on AKS upgrades.");
        var none = Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckFeedback(hasRecommendation: false, feedback: "Good"));
        Assert.Contains("Move ahead, Hold or Reject", none.Message);
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckFeedback(hasRecommendation: true, feedback: "  "));
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckFeedback(hasRecommendation: true, feedback: null));
    }

    [Fact]
    public void An_interviewer_recommends_one_of_three_and_never_scores()
    {
        Assert.Equal(new[] { "Move ahead", "Hold", "Reject" }, Transitions.Recommendations);
    }

    [Fact]
    public void Only_a_shortlisted_candidate_on_an_interviewing_requisition_is_scheduled()
    {
        Transitions.CheckSchedule("Interview", "Interviewing");
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckSchedule("Hold", "Interviewing"));
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckSchedule("Interview", "Decision pending"));
    }

    [Theory]
    [InlineData(new[] { "Feedback submitted", "Feedback submitted" }, true)]
    [InlineData(new[] { "Feedback submitted", "Cancelled" }, true)]
    [InlineData(new[] { "Feedback submitted", "Scheduled" }, false)]
    [InlineData(new[] { "Cancelled" }, false)]
    [InlineData(new string[0], false)]
    public void All_feedback_is_in_when_every_interview_not_cancelled_has_it(string[] statuses, bool expected)
    {
        Assert.Equal(expected, Transitions.AllFeedbackIn(statuses));
    }

    [Fact]
    public void All_feedback_in_moves_an_interviewing_requisition_to_decision_pending()
    {
        Assert.Equal("Decision pending", Transitions.Apply(Scope.Requisition, "Interviewing", "AllFeedbackIn"));
    }
}
