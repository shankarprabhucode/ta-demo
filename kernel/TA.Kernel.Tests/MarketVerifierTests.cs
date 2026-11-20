using System.Linq;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class MarketVerifierTests
{
    private const string Reply =
        "Here is what public sources say for a Senior data engineer in Toronto.\n" +
        "- \"The median salary for a senior data engineer in Toronto is $134,000 per year.\" | Source: Example Salary Guide | URL: https://salaries.example.com/data-engineer-toronto | Date: 2026-09\n" +
        "- \"Advertised pay ranges from 115K to 160K CAD.\" | Source: Example Jobs Board | URL: https://jobs.example.org/report?q=data+engineer | Date: 2026-10\n" +
        "- \"About 1.2M tech workers live in the region; roles take 46 days to fill on average.\" | Source: Example Labour Report | URL: https://labour.example.net/2026 | Date: 2026-08\n" +
        "- \"Kafka appears in 65% of postings.\" | Source: Example Skills Index | URL: https://skills.example.com/kafka | Date: 2026-07\n";

    private static MarketPointCandidate Point(
        string metric = "Median pay",
        double value = 134000,
        string? currency = "CAD",
        string? quote = "The median salary for a senior data engineer in Toronto is $134,000 per year.",
        string? url = "https://salaries.example.com/data-engineer-toronto",
        string? skill = null) =>
        new(metric, value, unit: "per year", currency: currency, skill: skill, location: "Toronto", sourceName: "Example Salary Guide", sourceUrl: url, sourceDate: "2026-09", quote: quote);

    private static MarketCheck One(MarketPointCandidate p) => Assert.Single(MarketVerifier.Verify(Reply, new[] { p }));

    [Fact]
    public void Keeps_a_figure_whose_quote_value_and_link_are_all_in_the_reply()
    {
        var check = One(Point());
        Assert.True(check.Kept);
        Assert.Null(check.Reason);
    }

    [Theory]
    [InlineData("Pay range low", 115000, "Advertised pay ranges from 115K to 160K CAD.", "https://jobs.example.org/report?q=data+engineer")]
    [InlineData("Pay range high", 160000, "Advertised pay ranges from 115K to 160K CAD.", "https://jobs.example.org/report?q=data+engineer")]
    [InlineData("Candidate pool", 1200000, "About 1.2M tech workers live in the region; roles take 46 days to fill on average.", "https://labour.example.net/2026")]
    [InlineData("Time to fill", 46, "About 1.2M tech workers live in the region; roles take 46 days to fill on average.", "https://labour.example.net/2026")]
    public void Reads_numbers_written_with_k_m_and_commas(string metric, double value, string quote, string url)
    {
        var currency = metric.StartsWith("Pay") ? "CAD" : null;
        Assert.True(One(Point(metric, value, currency, quote, url)).Kept);
    }

    [Theory]
    [InlineData(65)]
    [InlineData(0.65)]
    public void Reads_a_percentage_as_either_65_or_0_65(double value)
    {
        Assert.True(One(Point("Scarcity", value, null, "Kafka appears in 65% of postings.", "https://skills.example.com/kafka", "Kafka")).Kept);
    }

    [Fact]
    public void Drops_a_quote_the_reply_does_not_contain()
    {
        var check = One(Point(quote: "The median salary is $150,000."));
        Assert.False(check.Kept);
        Assert.Equal("quote not in the agent's reply", check.Reason);
    }

    [Fact]
    public void Drops_a_value_that_is_not_in_its_quote()
    {
        // The model read the right sentence but wrote down a different number.
        var check = One(Point(value: 143000));
        Assert.False(check.Kept);
        Assert.Equal("value 143000 not in the quote", check.Reason);
    }

    [Fact]
    public void Drops_a_link_that_is_missing_made_up_or_not_a_web_address()
    {
        Assert.Equal("no source link", One(Point(url: null)).Reason);
        Assert.Equal("source link not in the agent's reply", One(Point(url: "https://salaries.example.com/other")).Reason);
        Assert.Equal("source link is not a web address", One(Point(url: "salaries.example.com/data-engineer-toronto")).Reason);
    }

    [Theory]
    [InlineData("https://salaries.example.com")]
    [InlineData("https://salaries.example.com/data-engineer")]
    [InlineData("https://jobs.example.org/report")]
    [InlineData("https://example.com")]
    public void Drops_a_link_that_is_only_part_of_a_link_in_the_reply(string url)
    {
        Assert.Equal("source link not in the agent's reply", One(Point(url: url)).Reason);
    }

    [Fact]
    public void Accepts_a_link_with_a_trailing_slash_or_different_letter_case()
    {
        Assert.True(One(Point(url: "https://Salaries.example.com/data-engineer-toronto/")).Kept);
    }

    [Fact]
    public void Drops_unknown_metrics_and_pay_without_a_currency()
    {
        Assert.Equal("unknown metric 'Bonus'", One(Point(metric: "Bonus")).Reason);
        Assert.Equal("pay figure without a currency", One(Point(currency: null)).Reason);
        Assert.Equal("no quote", One(Point(quote: " ")).Reason);
    }

    [Fact]
    public void Keeps_the_first_of_two_identical_figures_and_drops_the_repeat()
    {
        var checks = MarketVerifier.Verify(Reply, new[] { Point(), Point() });
        Assert.True(checks[0].Kept);
        Assert.Equal("repeats an earlier figure", checks[1].Reason);
    }

    [Fact]
    public void An_empty_reply_keeps_nothing()
    {
        Assert.False(MarketVerifier.Verify(" ", new[] { Point() }).Single().Kept);
        Assert.Empty(MarketVerifier.Verify(Reply, System.Array.Empty<MarketPointCandidate>()));
    }

    [Theory]
    [InlineData("$134,000", 134000)]
    [InlineData("134k", 134000)]
    [InlineData("1.2M", 1200000)]
    [InlineData("46 days", 46)]
    [InlineData("C$98.5K", 98500)]
    public void Finds_numbers_in_text(string text, double expected)
    {
        Assert.Contains(expected, MarketVerifier.NumbersIn(text));
    }
}
