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

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Empty_quote_fails(string? quote) => Assert.False(QuoteVerifier.Verify(Text, quote));
}
