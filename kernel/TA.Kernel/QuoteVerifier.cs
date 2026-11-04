using System;
using System.Text;
using System.Text.RegularExpressions;

namespace TA.Kernel;

/// <summary>Checks that a quote appears verbatim in the redacted resume text, allowing only whitespace and quote-mark differences.</summary>
public static class QuoteVerifier
{
    private static readonly Regex Whitespace = new(@"\s+", RegexOptions.Compiled);

    public static bool Verify(string redactedText, string? quote)
    {
        if (string.IsNullOrWhiteSpace(quote) || string.IsNullOrWhiteSpace(redactedText))
        {
            return false;
        }

        var haystack = Normalize(redactedText);
        var needle = Normalize(quote!);
        return needle.Length > 0 && haystack.IndexOf(needle, StringComparison.Ordinal) >= 0;
    }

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
