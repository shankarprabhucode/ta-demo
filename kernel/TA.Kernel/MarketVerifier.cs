using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace TA.Kernel;

/// <summary>A figure the fetch prompt extracted from the agent's web research (schemas/market-fetch.v1.json).</summary>
public sealed class MarketPointCandidate
{
    public MarketPointCandidate(
        string metric,
        double value,
        string? unit,
        string? currency,
        string? skill,
        string? location,
        string? sourceName,
        string? sourceUrl,
        string? sourceDate,
        string? quote)
    {
        Metric = metric;
        Value = value;
        Unit = unit;
        Currency = currency;
        Skill = skill;
        Location = location;
        SourceName = sourceName;
        SourceUrl = sourceUrl;
        SourceDate = sourceDate;
        Quote = quote;
    }

    public string Metric { get; }

    public double Value { get; }

    public string? Unit { get; }

    public string? Currency { get; }

    public string? Skill { get; }

    public string? Location { get; }

    public string? SourceName { get; }

    public string? SourceUrl { get; }

    public string? SourceDate { get; }

    /// <summary>The source's sentence, copied verbatim from the agent's reply.</summary>
    public string? Quote { get; }
}

/// <summary>One candidate figure and whether it may become a Market data point; Reason says why not.</summary>
public sealed class MarketCheck
{
    public MarketCheck(MarketPointCandidate point, string? reason)
    {
        Point = point;
        Reason = reason;
    }

    public MarketPointCandidate Point { get; }

    public bool Kept => Reason is null;

    public string? Reason { get; }
}

/// <summary>
/// ADR 0008: a web market figure is kept only when the agent's reply contains its quote, the quote contains its value,
/// and the reply contains its source link. This proves the figure is what the reply says its source says; it cannot
/// prove the source is right, which is why every kept figure is shown with its link and date.
/// </summary>
public static class MarketVerifier
{
    /// <summary>The Market metric choice, in its order (provision/dv.py).</summary>
    public static readonly IReadOnlyList<string> Metrics = new[]
    {
        "Candidate pool", "Median pay", "Pay p25", "Pay p75", "Time to fill", "Scarcity", "Average pay", "Pay range low", "Pay range high", "Open roles",
    };

    private static readonly string[] PayMetrics = { "Median pay", "Pay p25", "Pay p75", "Average pay", "Pay range low", "Pay range high" };

    // A number with optional thousands separators and decimals, then an optional k/M (not the start of a word) or %.
    private static readonly Regex Number = new(@"(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(?:([kKmM])(?![A-Za-z])|(%))?", RegexOptions.Compiled);

    // A web address in the reply, up to whitespace or a closing bracket or quote.
    private static readonly Regex Link = new(@"https?://[^\s<>""')\]|]+", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public static IReadOnlyList<MarketCheck> Verify(string reply, IEnumerable<MarketPointCandidate> points)
    {
        var text = QuoteVerifier.Normalize(reply ?? string.Empty);
        var lower = text.ToLowerInvariant();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var checks = new List<MarketCheck>();
        foreach (var p in points)
        {
            var reason = Check(text, lower, p);
            if (reason is null && !seen.Add(Key(p)))
            {
                reason = "repeats an earlier figure";
            }

            checks.Add(new MarketCheck(p, reason));
        }

        return checks;
    }

    /// <summary>Every number in the text as a value: "$134,000" and "134K" are 134000, "1.2M" is 1200000, "65%" is 65 and 0.65.</summary>
    public static IReadOnlyList<double> NumbersIn(string text)
    {
        var numbers = new List<double>();
        foreach (Match m in Number.Matches(text ?? string.Empty))
        {
            var raw = m.Groups[1].Value.Replace(",", string.Empty) + m.Groups[2].Value;
            if (!double.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var n))
            {
                continue;
            }

            var suffix = m.Groups[3].Value.ToLowerInvariant();
            if (suffix == "k")
            {
                numbers.Add(n * 1_000);
            }
            else if (suffix == "m")
            {
                numbers.Add(n * 1_000_000);
            }
            else if (m.Groups[4].Success)
            {
                numbers.Add(n);
                numbers.Add(n / 100);
            }
            else
            {
                numbers.Add(n);
            }
        }

        return numbers;
    }

    private static string? Check(string text, string lower, MarketPointCandidate p)
    {
        if (!Metrics.Contains(p.Metric, StringComparer.Ordinal))
        {
            return $"unknown metric '{p.Metric}'";
        }

        if (PayMetrics.Contains(p.Metric, StringComparer.Ordinal) && string.IsNullOrWhiteSpace(p.Currency))
        {
            return "pay figure without a currency";
        }

        if (string.IsNullOrWhiteSpace(p.Quote))
        {
            return "no quote";
        }

        if (text.Length == 0 || !QuoteVerifier.Verify(text, p.Quote))
        {
            return "quote not in the agent's reply";
        }

        if (!NumbersIn(QuoteVerifier.Normalize(p.Quote!)).Any(n => Close(n, p.Value)))
        {
            return $"value {p.Value.ToString(CultureInfo.InvariantCulture)} not in the quote";
        }

        if (string.IsNullOrWhiteSpace(p.SourceUrl))
        {
            return "no source link";
        }

        var url = Url(p.SourceUrl!);
        if (!url.StartsWith("http://", StringComparison.Ordinal) && !url.StartsWith("https://", StringComparison.Ordinal))
        {
            return "source link is not a web address";
        }

        // The whole link, not a prefix of a longer one: "https://example.com" is not "https://example.com/salaries".
        return Link.Matches(lower).Cast<Match>().Any(m => Url(m.Value) == url) ? null : "source link not in the agent's reply";
    }

    /// <summary>Within half a percent: the same figure, however the source rounded or wrote it.</summary>
    private static bool Close(double a, double b) => Math.Abs(a - b) <= Math.Max(Math.Abs(b) * 0.005, 0.0001);

    private static string Url(string url) => url.Trim().TrimEnd('/', '.', ',', ')').ToLowerInvariant();

    private static string Key(MarketPointCandidate p) =>
        string.Join("|", p.Metric, (p.Skill ?? string.Empty).ToLowerInvariant(), p.Value.ToString(CultureInfo.InvariantCulture), Url(p.SourceUrl ?? string.Empty));
}
