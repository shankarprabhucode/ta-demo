using System;
using System.Collections.Generic;
using System.Linq;

namespace TA.Kernel;

public enum Verdict
{
    Met,
    PartlyMet,
    Unclear,
}

public sealed class EvidenceInput
{
    public EvidenceInput(string criterionId, bool isMustHave, Verdict modelVerdict, string? quote)
    {
        CriterionId = criterionId;
        IsMustHave = isMustHave;
        ModelVerdict = modelVerdict;
        Quote = quote;
    }

    public string CriterionId { get; }

    public bool IsMustHave { get; }

    public Verdict ModelVerdict { get; }

    public string? Quote { get; }
}

public sealed class EvidenceResult
{
    public EvidenceResult(string criterionId, bool isMustHave, Verdict modelVerdict, Verdict finalVerdict, bool quoteVerified)
    {
        CriterionId = criterionId;
        IsMustHave = isMustHave;
        ModelVerdict = modelVerdict;
        FinalVerdict = finalVerdict;
        QuoteVerified = quoteVerified;
    }

    public string CriterionId { get; }

    public bool IsMustHave { get; }

    public Verdict ModelVerdict { get; }

    public Verdict FinalVerdict { get; }

    public bool QuoteVerified { get; }
}

public sealed class ScreenResult
{
    public ScreenResult(IReadOnlyList<EvidenceResult> items, string queue, string reason)
    {
        Items = items;
        Queue = queue;
        Reason = reason;
    }

    public IReadOnlyList<EvidenceResult> Items { get; }

    public string Queue { get; }

    public string Reason { get; }
}

/// <summary>ta_Screen: verify every quote, downgrade unverifiable verdicts to Unclear, then triage on must-have criteria only.</summary>
public static class Screen
{
    /// <summary>Triage using each item's own must-have flag (no locked list available).</summary>
    public static ScreenResult Run(string redactedText, bool parseSucceeded, IReadOnlyList<EvidenceInput> items)
    {
        return Triage(redactedText, parseSucceeded, items, i => i.IsMustHave, new List<string>());
    }

    /// <summary>
    /// Triage against the locked must-haves: <paramref name="lockedMustHaves"/> are the criterion ids of the locked
    /// version's must-haves still included in the lock, and an item is a must-have exactly when its CriterionId is one of
    /// them. A locked must-have with no item was not assessed and counts as Unclear.
    /// </summary>
    public static ScreenResult Run(string redactedText, bool parseSucceeded, IReadOnlyList<EvidenceInput> items, IReadOnlyCollection<string> lockedMustHaves)
    {
        var locked = new HashSet<string>(lockedMustHaves, StringComparer.Ordinal);
        var assessed = new HashSet<string>(items.Select(i => i.CriterionId), StringComparer.Ordinal);
        var notAssessed = locked.Where(id => !assessed.Contains(id)).ToList();
        return Triage(redactedText, parseSucceeded, items, i => locked.Contains(i.CriterionId), notAssessed, locked.Count);
    }

    private static ScreenResult Triage(
        string redactedText,
        bool parseSucceeded,
        IReadOnlyList<EvidenceInput> items,
        Func<EvidenceInput, bool> isMustHave,
        IReadOnlyList<string> notAssessed,
        int? lockedCount = null)
    {
        var results = items.Select(item =>
        {
            var verified = QuoteVerifier.Verify(redactedText, item.Quote);
            var final = verified ? item.ModelVerdict : Verdict.Unclear;
            return new EvidenceResult(item.CriterionId, isMustHave(item), item.ModelVerdict, final, verified);
        }).ToList();

        var mustHaves = results.Where(r => r.IsMustHave).ToList();

        // Needs review conditions come first: they describe evidence we cannot trust at all.
        if (!parseSucceeded)
        {
            return new ScreenResult(results, Transitions.Queue.NeedsReview, "Needs review: resume parse failed");
        }

        if (results.Count == 0)
        {
            return new ScreenResult(results, Transitions.Queue.NeedsReview, "Needs review: no evidence items");
        }

        if ((lockedCount ?? mustHaves.Count) == 0)
        {
            return new ScreenResult(results, Transitions.Queue.NeedsReview, "Needs review: no must-have criteria to triage on");
        }

        if (mustHaves.Any(r => !r.QuoteVerified && r.ModelVerdict != Verdict.Unclear))
        {
            return new ScreenResult(results, Transitions.Queue.NeedsReview, "Needs review: a must-have quote failed verification");
        }

        if (notAssessed.Count > 0)
        {
            return new ScreenResult(results, Transitions.Queue.Unclear, $"Unclear: {notAssessed.Count} must-have(s) not assessed by matching");
        }

        if (mustHaves.All(r => r.FinalVerdict == Verdict.Met))
        {
            return new ScreenResult(results, Transitions.Queue.StrongEvidence, "Strong evidence: every must-have met");
        }

        if (mustHaves.All(r => r.FinalVerdict != Verdict.Unclear))
        {
            return new ScreenResult(results, Transitions.Queue.Mixed, "Mixed: no must-have unclear, at least one partly met");
        }

        return new ScreenResult(results, Transitions.Queue.Unclear, "Unclear: at least one must-have unclear");
    }

    /// <summary>
    /// Whether evidence version <paramref name="version"/> may become the application's current one: only when no
    /// version is current yet or the current one is not newer. A retried or late run on older evidence never replaces
    /// newer evidence, nor moves the queue.
    /// </summary>
    public static bool MayBecomeCurrent(int version, int? currentVersion) => currentVersion is null || version >= currentVersion.Value;
}
