using System.Collections.Generic;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>Triage against the locked must-haves, not only the ones the matching prompt happened to return.</summary>
public class ScreenCoverageTests
{
    private const string Resume = "Five years building Spark pipelines on Databricks. Mentored two junior engineers.";

    private static EvidenceInput Item(string criterionId, Verdict v, string? quote) => new(criterionId, false, v, quote);

    [Fact]
    public void A_must_have_the_prompt_left_out_makes_the_candidate_unclear()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Item("spark", Verdict.Met, "building Spark pipelines on Databricks"),
        }, new[] { "spark", "python" });

        Assert.Equal("Unclear", result.Queue);
        Assert.Contains("not assessed", result.Reason, System.StringComparison.Ordinal);
    }

    [Fact]
    public void Every_locked_must_have_met_is_strong_evidence()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Item("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Item("mentoring", Verdict.Met, "Mentored two junior engineers"),
        }, new[] { "spark", "mentoring" });

        Assert.Equal("Strong evidence", result.Queue);
    }

    [Fact]
    public void The_locked_list_decides_what_is_a_must_have()
    {
        // "mentoring" is not a locked must-have (nice-to-have or left out of the lock), so its Unclear does not count.
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Item("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Item("mentoring", Verdict.Unclear, null),
        }, new[] { "spark" });

        Assert.Equal("Strong evidence", result.Queue);
        Assert.True(result.Items[0].IsMustHave);
        Assert.False(result.Items[1].IsMustHave);
    }

    [Fact]
    public void No_locked_must_haves_needs_review_rather_than_strong_evidence()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Item("mentoring", Verdict.Met, "Mentored two junior engineers"),
        }, new string[0]);

        Assert.Equal("Needs review", result.Queue);
    }

    [Fact]
    public void Without_a_locked_list_no_must_haves_also_needs_review()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            new("mentoring", false, Verdict.Met, "Mentored two junior engineers"),
        });

        Assert.Equal("Needs review", result.Queue);
    }

    [Fact]
    public void Results_keep_the_input_order()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Item("b", Verdict.Met, "Mentored two junior engineers"),
            Item("a", Verdict.Met, "building Spark pipelines on Databricks"),
        }, new[] { "a", "b" });

        Assert.Equal("b", result.Items[0].CriterionId);
        Assert.Equal("a", result.Items[1].CriterionId);
    }
}
