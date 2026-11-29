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

    /// <summary>ADR 0020: a flow may record a lock nobody made, and only a flow, and only with no person named on it.</summary>
    [Fact]
    public void A_flow_may_record_an_automatic_lock_with_no_person()
    {
        Assert.True(Transitions.IsAutomaticLock("LockCriteria", lockedByPerson: false, hasActor: false, source: "Flow"));
        Transitions.CheckActor("LockCriteria", hasActor: false, automaticLock: true);
    }

    [Theory]
    [InlineData("App")]
    [InlineData("Card")]
    [InlineData("Kernel")]
    public void Only_a_flow_locks_automatically(string source)
    {
        Assert.False(Transitions.IsAutomaticLock("LockCriteria", lockedByPerson: false, hasActor: false, source: source));
    }

    [Fact]
    public void A_lock_a_person_made_is_never_automatic()
    {
        Assert.False(Transitions.IsAutomaticLock("LockCriteria", lockedByPerson: true, hasActor: false, source: "Flow"));
        Assert.False(Transitions.IsAutomaticLock("LockCriteria", lockedByPerson: false, hasActor: true, source: "Flow"));
    }

    [Theory]
    [InlineData("RequestChanges")]
    [InlineData("MoveToInterview")]
    [InlineData("PutOnHold")]
    [InlineData("CloseRequisition")]
    [InlineData("SubmitFeedback")]
    public void No_other_decision_is_ever_automatic(string action)
    {
        Assert.False(Transitions.IsAutomaticLock(action, lockedByPerson: false, hasActor: false, source: "Flow"));
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckActor(action, hasActor: false, automaticLock: true));
    }

    [Fact]
    public void The_log_says_whether_a_person_locked()
    {
        Assert.Equal("Criteria v3 were locked automatically; no person locked them (ADR 0020).", Transitions.LockComment(3, automatic: true));
        Assert.Equal("Criteria v3 was locked by a person in the app.", Transitions.LockComment(3, automatic: false));
    }

    [Fact]
    public void Lock_criteria_needs_the_latest_version_locked()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Transitions.CheckLock(criteriaLocked: false));
        Transitions.CheckLock(criteriaLocked: true);
    }
}
