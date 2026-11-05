using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>When Advance points the requisition at its latest locked criteria version (Current criteria version).</summary>
public class CurrentCriteriaTests
{
    [Theory]
    [InlineData("Criteria locked")]
    [InlineData("Screening")]
    [InlineData("Interviewing")]
    public void A_locked_latest_version_becomes_current_on_every_step_that_needs_it(string target)
    {
        Assert.True(Transitions.RecordsCurrentCriteria(target, criteriaLocked: true));
    }

    [Theory]
    [InlineData("Criteria locked")]
    [InlineData("Screening")]
    public void An_unlocked_latest_version_never_becomes_current(string target)
    {
        Assert.False(Transitions.RecordsCurrentCriteria(target, criteriaLocked: false));
    }

    [Fact]
    public void Extracting_criteria_leaves_the_current_version_alone()
    {
        // A new proposal is not current until a person locks it.
        Assert.False(Transitions.RecordsCurrentCriteria("Criteria review", criteriaLocked: true));
    }
}
