using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace TA.Kernel;

public sealed class RedactionResult
{
    public RedactionResult(string redactedText, IReadOnlyDictionary<string, string> map)
    {
        RedactedText = redactedText;
        Map = map;
    }

    public string RedactedText { get; }

    /// <summary>Placeholder to original value. Stored in the Redaction map column, never shown to a prompt.</summary>
    public IReadOnlyDictionary<string, string> Map { get; }

    public string Version => KernelVersion.Value;
}

/// <summary>
/// ta_Redact: rule-based redaction of parsed resume text. Emails, phone numbers, web links, street addresses,
/// dates of birth and the candidate's name (header heuristic plus any names the caller already knows).
/// Recall is measured against the synthetic manifest in TA.Kernel.Tests.
/// </summary>
public static class Redactor
{
    private static readonly Regex Email = new(@"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", RegexOptions.Compiled);
    private static readonly Regex Url = new(@"(https?://|www\.)[^\s)]+|(?<![\w/])(linkedin\.com|github\.com)/[^\s)]+", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    // One line only (spaces and tabs, never a line break), 9 or more digits; PhoneLike() then drops years, versions
    // and grouped large numbers.
    private static readonly Regex Phone = new(@"(?<!\w)(?=(?:[ \t().+-]*\d){9,})(\+?\(?\d[\d \t().-]{7,}\d)(?!\w)", RegexOptions.Compiled);

    // A house number, one to three capitalised name words, then a street word, all on one line: "105 Juniper Road",
    // "221B Baker Street". Case-sensitive and no sentence breaks inside, so "6 engineers to drive", "30 percent along the
    // way" and "3 AWS Lambda Migrations. Drive cost down" are left alone. The whole line goes, as the city usually follows.
    private static readonly Regex Address = new(
        @"^.*\b\d{1,5}[A-Za-z]?[ \t]+(?:[A-Z][A-Za-z'\-]*[ \t]+){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Lane|Ln|Boulevard|Blvd|Way|Place|Court|Crescent|Marg|Nagar)\b\.?.*$",
        RegexOptions.Compiled | RegexOptions.Multiline);
    private static readonly Regex DigitGroup = new(@"\d+", RegexOptions.Compiled);
    private static readonly Regex DateOfBirth = new(@"^.*\b(date of birth|dob|born on|born)\b.*$", RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.Multiline);
    private static readonly Regex NameLine = new(@"^(?:[A-Z][a-zA-Z'\-]+)(?:\s+[A-Z][a-zA-Z'\-]+){1,3}$", RegexOptions.Compiled);

    public static RedactionResult Redact(string parsedText, IEnumerable<string>? knownNames = null)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        var text = parsedText ?? string.Empty;

        // Structured values first, so an email or link that contains the name is captured whole.
        var header = FindHeaderName(text);
        text = Replace(text, Email, "EMAIL", map);
        text = Replace(text, Url, "LINK", map);
        text = Replace(text, Phone, "PHONE", map, PhoneLike);
        text = Replace(text, Address, "ADDRESS", map);
        text = Replace(text, DateOfBirth, "DOB", map);

        // Then the candidate's name: the full name, and each part on its own ("Jovlin enjoys", "Mr Thorne").
        var names = new List<string>(knownNames ?? Enumerable.Empty<string>());
        if (header is not null)
        {
            names.Insert(0, header);
        }

        foreach (var name in names.Where(n => !string.IsNullOrWhiteSpace(n)).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var placeholder = Add(map, "NAME", name);
            text = Regex.Replace(text, @"\b" + Regex.Escape(name) + @"\b", placeholder, RegexOptions.IgnoreCase);
            foreach (var part in name.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).Where(p => p.Length >= 3))
            {
                text = Regex.Replace(text, @"\b" + Regex.Escape(part) + @"\b", placeholder, RegexOptions.IgnoreCase);
            }
        }

        return new RedactionResult(text, map);
    }

    private static string Replace(string text, Regex pattern, string kind, Dictionary<string, string> map, Func<string, bool>? accept = null)
    {
        return pattern.Replace(text, m => accept is null || accept(m.Value) ? Add(map, kind, m.Value) : m.Value);
    }

    /// <summary>False for runs of digits that are not phone numbers: year ranges, version lists, grouped large numbers.</summary>
    private static bool PhoneLike(string candidate)
    {
        var groups = DigitGroup.Matches(candidate).Cast<Match>().Select(g => g.Value).ToList();
        var digits = groups.Sum(g => g.Length);
        if (digits > 15)
        {
            return false;
        }

        if (groups.All(g => g.Length == 4 && (g.StartsWith("19", StringComparison.Ordinal) || g.StartsWith("20", StringComparison.Ordinal))))
        {
            return false;
        }

        // Versions ("3.10 3.11 3.12") are mostly short groups joined by dots; French numbers ("06 12 34 56 78") use spaces.
        if (groups.Count(g => g.Length <= 2) * 2 > groups.Count && candidate.Contains("."))
        {
            return false;
        }

        return !(groups.Count >= 3 && !candidate.StartsWith("+", StringComparison.Ordinal) && groups.Skip(1).All(g => g.Length == 3) && groups[0].Length <= 3);
    }

    private static string Add(Dictionary<string, string> map, string kind, string original)
    {
        var existing = map.FirstOrDefault(kv => kv.Value == original && kv.Key.StartsWith("[" + kind, StringComparison.Ordinal));
        if (existing.Key is not null)
        {
            return existing.Key;
        }

        var n = map.Keys.Count(k => k.StartsWith("[" + kind, StringComparison.Ordinal)) + 1;
        var placeholder = $"[{kind}_{n}]";
        map[placeholder] = original;
        return placeholder;
    }

    private static string? FindHeaderName(string text)
    {
        foreach (var raw in text.Split('\n').Take(5))
        {
            var line = raw.Trim();
            if (line.Length == 0)
            {
                continue;
            }

            return NameLine.IsMatch(line) ? line : null;
        }

        return null;
    }
}
