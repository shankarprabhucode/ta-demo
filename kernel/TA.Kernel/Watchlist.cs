using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

namespace TA.Kernel;

/// <summary>One row of a watchlist the TA team keeps (ADR 0012): an employer or university it does not accept.</summary>
public sealed class WatchlistEntry
{
    public WatchlistEntry(string id, string list, string name, IReadOnlyList<string>? aliases = null, string? colour = null, string? dnhStatus = null)
    {
        Id = id;
        List = list;
        Name = name;
        Aliases = aliases ?? Array.Empty<string>();
        Colour = colour;
        DnhStatus = dnhStatus;
    }

    public string Id { get; }

    public string List { get; }

    public string Name { get; }

    public IReadOnlyList<string> Aliases { get; }

    public string? Colour { get; }

    public string? DnhStatus { get; }
}

/// <summary>A watchlist entry found in a resume: which name matched, how strongly, and the resume line it is on.</summary>
public sealed class WatchlistHit
{
    public WatchlistHit(WatchlistEntry entry, string matched, string strength, string line)
    {
        Entry = entry;
        Matched = matched;
        Strength = strength;
        Line = line;
    }

    public WatchlistEntry Entry { get; }

    /// <summary>The entry's name or alias as the watchlist spells it.</summary>
    public string Matched { get; }

    /// <summary><see cref="Watchlist.Status.Match"/> or <see cref="Watchlist.Status.Possible"/>.</summary>
    public string Strength { get; }

    /// <summary>The redacted resume line holding the name, verbatim (trimmed, at most 300 characters).</summary>
    public string Line { get; }
}

public sealed class WatchlistResult
{
    public WatchlistResult(string status, IReadOnlyList<WatchlistHit> hits)
    {
        Status = status;
        Hits = hits;
    }

    public string Status { get; }

    public IReadOnlyList<WatchlistHit> Hits { get; }

    /// <summary>The entries hit, sorted: a recruiter's decision stands while a re-check finds the same entries.</summary>
    public string Fingerprint => string.Join(",", Hits.Select(h => h.Entry.Id).OrderBy(id => id, StringComparer.Ordinal));
}

/// <summary>
/// Checks a redacted resume against the employer and university watchlists (ADR 0012). Deterministic: names are
/// normalised (case, punctuation, "&amp;", legal suffixes such as "Pvt Ltd") and looked for as whole words on each line.
/// A full name or a core name of two or more words is a Match; a one-word core name ("Infosoft" from "Infosoft Pvt
/// Ltd") is a Possible match, as one word is often something else. The check flags; a person decides, and nothing is
/// rejected (rule 3).
/// </summary>
public static class Watchlist
{
    public static class Status
    {
        public const string Clear = "Clear";
        public const string Possible = "Possible match";
        public const string Match = "Match";
    }

    public static class Decision
    {
        public const string Cleared = "Cleared";
        public const string Confirmed = "Confirmed";
    }

    public static readonly IReadOnlyList<string> Statuses = new[] { Status.Clear, Status.Possible, Status.Match };
    public static readonly IReadOnlyList<string> Decisions = new[] { Decision.Cleared, Decision.Confirmed };
    public static readonly IReadOnlyList<string> Lists = new[] { "India employer", "India university", "USA company" };

    public const int MaxLine = 300;

    // Words that end a company name without telling one company from another.
    private static readonly HashSet<string> LegalSuffixes = new(StringComparer.Ordinal)
    {
        "pvt", "private", "ltd", "limited", "llp", "llc", "inc", "incorporated", "corp", "corporation", "co", "company", "plc", "gmbh", "pte",
    };

    // A one-word core that is one of these says nothing on its own, so it is never looked for.
    private static readonly HashSet<string> Generic = new(StringComparer.Ordinal)
    {
        "the", "and", "of", "global", "national", "international", "india", "indian", "american", "usa", "technologies", "technology",
        "tech", "solutions", "systems", "services", "software", "infotech", "consulting", "consultants", "group", "enterprises",
        "institute", "university", "college", "academy", "school", "education", "management", "studies",
    };

    public const int MinCoreLength = 4;

    public static WatchlistResult Check(string redactedText, IEnumerable<WatchlistEntry> entries)
    {
        var lines = (redactedText ?? string.Empty)
            .Split('\n')
            .Select(l => l.Trim())
            .Where(l => l.Length > 0)
            .Select(l => (Original: l, Padded: " " + Normalize(l) + " "))
            .ToList();

        var hits = new List<WatchlistHit>();
        foreach (var entry in entries)
        {
            WatchlistHit? best = null;
            foreach (var name in new[] { entry.Name }.Concat(entry.Aliases).Where(n => !string.IsNullOrWhiteSpace(n)))
            {
                foreach (var (form, strength) in Forms(name))
                {
                    if (best is not null && (best.Strength == Status.Match || strength == Status.Possible))
                    {
                        continue;
                    }

                    var line = lines.FirstOrDefault(l => l.Padded.IndexOf(" " + form + " ", StringComparison.Ordinal) >= 0);
                    if (line.Original is not null)
                    {
                        best = new WatchlistHit(entry, name.Trim(), strength, Clip(line.Original));
                    }
                }
            }

            if (best is not null)
            {
                hits.Add(best);
            }
        }

        var status = hits.Any(h => h.Strength == Status.Match) ? Status.Match : hits.Count > 0 ? Status.Possible : Status.Clear;
        var ordered = hits
            .OrderBy(h => h.Strength == Status.Match ? 0 : 1)
            .ThenBy(h => h.Entry.List, StringComparer.Ordinal)
            .ThenBy(h => h.Entry.Name, StringComparer.Ordinal)
            .ToList();
        return new WatchlistResult(status, ordered);
    }

    /// <summary>
    /// The normalised forms a name is looked for in: the full name, then the name without legal suffixes or a leading
    /// "the". Two or more words are a Match, one word a Possible match, and a one-word form that is generic or shorter
    /// than <see cref="MinCoreLength"/> is not looked for.
    /// </summary>
    public static IReadOnlyList<(string Form, string Strength)> Forms(string name)
    {
        var full = Normalize(name);
        var words = full.Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries).ToList();
        var forms = new List<(string, string)>();
        if (words.Count == 0)
        {
            return forms;
        }

        if (words.Count > 1)
        {
            forms.Add((full, Status.Match));
        }
        else if (words[0].Length >= MinCoreLength && !Generic.Contains(words[0]))
        {
            forms.Add((full, Status.Possible));
        }

        if (words.Count > 0 && words[0] == "the")
        {
            words.RemoveAt(0);
        }

        while (words.Count > 0 && LegalSuffixes.Contains(words[words.Count - 1]))
        {
            words.RemoveAt(words.Count - 1);
        }

        var core = string.Join(" ", words);
        if (words.Count >= 2 && core != full)
        {
            forms.Add((core, Status.Match));
        }
        else if (words.Count == 1 && core != full && words[0].Length >= MinCoreLength && !Generic.Contains(words[0]))
        {
            forms.Add((core, Status.Possible));
        }

        return forms;
    }

    /// <summary>Lower case, "&amp;" as "and", every other non-letter, non-digit as a space, single spaces.</summary>
    public static string Normalize(string text)
    {
        var sb = new StringBuilder(text.Length + 8);
        foreach (var ch in (text ?? string.Empty).ToLower(CultureInfo.InvariantCulture))
        {
            if (char.IsLetterOrDigit(ch))
            {
                sb.Append(ch);
            }
            else if (ch == '&')
            {
                sb.Append(" and ");
            }
            else if (ch == '.' || ch == '\'' || ch == '’')
            {
                // "Pvt." and "St. Mary's" keep their word together.
            }
            else
            {
                sb.Append(' ');
            }
        }

        return string.Join(" ", sb.ToString().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries));
    }

    /// <summary>A watchlist cell holding several names: split on ";", "|", "/" and line breaks.</summary>
    public static IReadOnlyList<string> SplitAliases(string? cell)
    {
        return (cell ?? string.Empty)
            .Split(new[] { ';', '|', '/', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries)
            .Select(a => a.Trim())
            .Where(a => a.Length > 0 && Normalize(a).Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    /// <summary>
    /// A recruiter's decision on a hit: only on a Match or Possible match, by a person, one of <see cref="Decisions"/>,
    /// and Cleared says why (the reason is what an auditor reads).
    /// </summary>
    public static void CheckDecision(string? status, string? decision, string? reason, bool hasActor)
    {
        if (!hasActor)
        {
            throw new TransitionNotAllowedException("A watchlist decision is a person's: it needs the actor.");
        }

        if (status != Status.Match && status != Status.Possible)
        {
            throw new TransitionNotAllowedException($"There is no watchlist hit to decide on; the check is {status ?? "not run"}.");
        }

        if (decision is null || !Decisions.Contains(decision))
        {
            throw new TransitionNotAllowedException($"The decision must be {string.Join(" or ", Decisions)}.");
        }

        if (decision == Decision.Cleared && string.IsNullOrWhiteSpace(reason))
        {
            throw new TransitionNotAllowedException("Say why the hit is cleared, for example that it is a different organisation.");
        }
    }

    /// <summary>
    /// Moving to Interview needs any watchlist hit cleared by a person. A confirmed hit stays out of Interview until
    /// someone clears it (for instance after background verification); it is never rejected by the system.
    /// </summary>
    public static void CheckMoveToInterview(string? status, string? decision)
    {
        if (status != Status.Match && status != Status.Possible)
        {
            return;
        }

        if (decision == Decision.Confirmed)
        {
            throw new TransitionNotAllowedException("This candidate's watchlist hit is confirmed: clear it (with the reason) before moving them to Interview.");
        }

        if (decision != Decision.Cleared)
        {
            throw new TransitionNotAllowedException($"This candidate has a watchlist {status!.ToLowerInvariant()}: review it and record a decision before moving them to Interview.");
        }
    }

    private static string Clip(string line) => line.Length <= MaxLine ? line : line.Substring(0, MaxLine);
}
