using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>Rule 3: a person's decision always names the person, and a lock always has a locked criteria version.</summary>
public class HumanActionTests
{
    [Theory]
    [InlineData("LockCriteria")]
    [InlineData("RequestChanges")]
    [InlineData("MoveToInterview")]
    [InlineData("PutOnHold")]
    [InlineData("ReturnToReview")]
    [InlineData("CloseRequisition")]
    [InlineData("MarkReviewed")]
    public void A_decision_without_an_actor_is_refused(string action)
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckActor(action, hasActor: false));
        Transitions.CheckActor(action, hasActor: true);
    }

    [Theory]
    [InlineData("Open")]
    [InlineData("Triage")]
    [InlineData("Retriage")]
    [InlineData("StartScreening")]
    [InlineData("Submit")]
    public void Automatic_steps_need_no_actor(string action) => Transitions.CheckActor(action, hasActor: false);

    [Fact]
    public void Lock_criteria_needs_the_latest_version_locked()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckLock(criteriaLocked: false));
        Transitions.CheckLock(criteriaLocked: true);
    }
}
