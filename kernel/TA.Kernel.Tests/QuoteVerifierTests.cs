using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class QuoteVerifierTests
{
    private const string Text = "Led migration of a 40 TB warehouse to Snowflake.\nBuilt dbt models   with CI checks.\n“Owner” of the on-call rota.";

    [Fact]
    public void Exact_substring_verifies() => Assert.True(QuoteVerifier.Verify(Text, "warehouse to Snowflake"));

    [Fact]
    public void Whitespace_differences_are_ignored() => Assert.True(QuoteVerifier.Verify(Text, "Built dbt models with CI checks."));

    [Fact]
    public void Line_breaks_in_the_quote_are_ignored() => Assert.True(QuoteVerifier.Verify(Text, "Snowflake.\nBuilt dbt"));

    [Fact]
    public void Curly_quotes_match_straight_quotes() => Assert.True(QuoteVerifier.Verify(Text, "\"Owner\" of the on-call"));

    [Fact]
    public void Paraphrase_fails() => Assert.False(QuoteVerifier.Verify(Text, "migrated a large warehouse to Snowflake"));

    [Fact]
    public void Case_differences_fail() => Assert.False(QuoteVerifier.Verify(Text, "built DBT models"));

    [Fact]
    public void A_quote_must_start_and_end_on_word_boundaries()
    {
        const string resume = "Wrote 8 years of JavaScript for the payments team.";
        Assert.False(QuoteVerifier.Verify(resume, "8 years of Java"));
        Assert.False(QuoteVerifier.Verify(resume, "rote 8 years of JavaScript"));
        Assert.True(QuoteVerifier.Verify(resume, "8 years of JavaScript"));
    }

    [Fact]
    public void A_quote_that_appears_once_with_a_boundary_verifies_even_after_a_partial_match()
    {
        Assert.True(QuoteVerifier.Verify("Javanese apps. Then 3 years of Java services.", "3 years of Java"));
    }

    [Theory]
    [InlineData("a")]
    [InlineData("Snowflake")]
    [InlineData("[NAME_1]")]
    [InlineData("[NAME_1] [EMAIL_1] led")]
    public void A_quote_too_short_to_be_evidence_fails(string quote)
    {
        Assert.False(QuoteVerifier.Verify("[NAME_1] [EMAIL_1] led a Snowflake migration. a", quote));
    }

    [Fact]
    public void Punctuation_at_either_end_does_not_need_a_boundary() => Assert.True(QuoteVerifier.Verify(Text, "“Owner” of the on-call rota."));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Empty_quote_fails(string? quote) => Assert.False(QuoteVerifier.Verify(Text, quote));
}
