using System.Collections.Generic;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class ScreenTests
{
    private const string Resume = "Five years building Spark pipelines on Databricks. Mentored two junior engineers. Some exposure to Terraform.";

    private static EvidenceInput Must(string id, Verdict v, string? quote) => new(id, true, v, quote);

    private static EvidenceInput Nice(string id, Verdict v, string? quote) => new(id, false, v, quote);

    [Fact]
    public void Every_must_have_met_is_strong_evidence()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Must("mentoring", Verdict.Met, "Mentored two junior engineers"),
            Nice("terraform", Verdict.Unclear, null),
        });

        Assert.Equal("Strong evidence", result.Queue);
        Assert.All(result.Items, i => Assert.Equal(i.ModelVerdict == Verdict.Unclear ? Verdict.Unclear : i.ModelVerdict, i.FinalVerdict));
    }

    [Fact]
    public void Nice_to_have_verdicts_never_change_the_queue()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Nice("terraform", Verdict.PartlyMet, "Some exposure to Terraform"),
            Nice("kafka", Verdict.Unclear, null),
        });

        Assert.Equal("Strong evidence", result.Queue);
    }

    [Fact]
    public void A_partly_met_must_have_is_mixed()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Must("terraform", Verdict.PartlyMet, "Some exposure to Terraform"),
        });

        Assert.Equal("Mixed", result.Queue);
    }

    [Fact]
    public void An_unclear_must_have_is_unclear()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Must("kafka", Verdict.Unclear, null),
        });

        Assert.Equal("Unclear", result.Queue);
    }

    [Fact]
    public void A_must_have_quote_that_fails_verification_downgrades_and_routes_to_needs_review()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "ten years of Spark"),
        });

        Assert.Equal("Needs review", result.Queue);
        Assert.False(result.Items[0].QuoteVerified);
        Assert.Equal(Verdict.Unclear, result.Items[0].FinalVerdict);
        Assert.Equal(Verdict.Met, result.Items[0].ModelVerdict);
    }

    [Fact]
    public void A_nice_to_have_quote_that_fails_verification_only_downgrades_that_item()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput>
        {
            Must("spark", Verdict.Met, "building Spark pipelines on Databricks"),
            Nice("terraform", Verdict.Met, "Terraform expert"),
        });

        Assert.Equal("Strong evidence", result.Queue);
        Assert.Equal(Verdict.Unclear, result.Items[1].FinalVerdict);
    }

    [Fact]
    public void Parse_failure_is_needs_review() =>
        Assert.Equal("Needs review", Screen.Run(string.Empty, false, new List<EvidenceInput>()).Queue);

    [Fact]
    public void No_items_is_needs_review() =>
        Assert.Equal("Needs review", Screen.Run(Resume, true, new List<EvidenceInput>()).Queue);

    [Fact]
    public void Reason_names_the_rule_that_fired()
    {
        var result = Screen.Run(Resume, true, new List<EvidenceInput> { Must("spark", Verdict.PartlyMet, "building Spark pipelines") });
        Assert.StartsWith("Mixed", result.Reason, System.StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(1, null, true)]
    [InlineData(2, 1, true)]
    [InlineData(2, 2, true)]
    [InlineData(1, 2, false)]
    public void Older_evidence_never_replaces_newer(int version, int? current, bool expected)
    {
        Assert.Equal(expected, Screen.MayBecomeCurrent(version, current));
    }
}
