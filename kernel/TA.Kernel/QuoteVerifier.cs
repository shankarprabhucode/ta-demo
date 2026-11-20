using System;
using System.Text;
using System.Text.RegularExpressions;

namespace TA.Kernel;

/// <summary>
/// Checks that a quote appears verbatim in the redacted resume text, allowing only whitespace and quote-mark differences.
/// The quote must start and end on word boundaries ("8 years of Java" is not in "8 years of JavaScript") and carry at
/// least <see cref="MinimumWords"/> words besides redaction placeholders, so a single word or token is never evidence.
/// </summary>
public static class QuoteVerifier
{
    public const int MinimumWords = 3;

    private static readonly Regex Whitespace = new(@"\s+", RegexOptions.Compiled);
    private static readonly Regex Placeholder = new(@"\[[A-Z]+_\d+\]", RegexOptions.Compiled);
    private static readonly Regex Word = new(@"[\p{L}\p{N}]+", RegexOptions.Compiled);

    public static bool Verify(string redactedText, string? quote)
    {
        if (string.IsNullOrWhiteSpace(quote) || string.IsNullOrWhiteSpace(redactedText))
        {
            return false;
        }

        var haystack = Normalize(redactedText);
        var needle = Normalize(quote!);
        if (Word.Matches(Placeholder.Replace(needle, " ")).Count < MinimumWords)
        {
            return false;
        }

        for (var at = haystack.IndexOf(needle, StringComparison.Ordinal); at >= 0; at = haystack.IndexOf(needle, at + 1, StringComparison.Ordinal))
        {
            var end = at + needle.Length;
            var startsClean = !IsWordChar(needle[0]) || at == 0 || !IsWordChar(haystack[at - 1]);
            var endsClean = !IsWordChar(needle[needle.Length - 1]) || end == haystack.Length || !IsWordChar(haystack[end]);
            if (startsClean && endsClean)
            {
                return true;
            }
        }

        return false;
    }

    private static bool IsWordChar(char c) => char.IsLetterOrDigit(c) || c == '_';

    public static string Normalize(string text)
    {
        var sb = new StringBuilder(text.Length);
        foreach (var ch in text)
        {
            sb.Append(ch switch
            {
                '‘' or '’' => '\'',
                '“' or '”' => '"',
                '–' or '—' => '-',
                ' ' => ' ',
                _ => ch,
            });
        }

        return Whitespace.Replace(sb.ToString(), " ").Trim();
    }
}
