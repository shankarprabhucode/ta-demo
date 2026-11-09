using System;
using System.Collections.Generic;
using System.Linq;

namespace TA.Kernel;

/// <summary>
/// One event the interview site's browser reports during an answer (ADR 0003, light proctoring). Only the type, the
/// time and, for face samples, the number of faces: no images, embeddings or biometric templates.
/// </summary>
public sealed class ProctoringEvent
{
    public const string Hidden = "hidden";
    public const string Visible = "visible";
    public const string Blur = "blur";
    public const string Focus = "focus";
    public const string FullscreenExit = "fullscreen-exit";
    public const string FullscreenEnter = "fullscreen-enter";
    public const string ExtendedDisplay = "extended-display";

    /// <summary>A face-detector sample; <see cref="FaceCount"/> holds the count.</summary>
    public const string Faces = "faces";

    public ProctoringEvent(string type, long atMs, int? faceCount = null)
    {
        Type = type;
        AtMs = atMs;
        FaceCount = faceCount;
    }

    public string Type { get; }

    /// <summary>Milliseconds from the start of the answer.</summary>
    public long AtMs { get; }

    public int? FaceCount { get; }
}

/// <summary>
/// A moment for a reviewer to watch: a kind and a time span within the answer. It informs and never decides: there is
/// no score, count or combination that rejects, ranks or scores a candidate (rules 3, 4 and 9).
/// </summary>
public sealed class ProctoringFlag
{
    public const string TabHidden = "tab-hidden";
    public const string WindowBlur = "window-blur";
    public const string FullscreenLeft = "fullscreen-left";
    public const string SecondDisplay = "second-display";
    public const string NoFace = "no-face";
    public const string SeveralFaces = "several-faces";

    public ProctoringFlag(string kind, long startMs, long endMs)
    {
        Kind = kind;
        StartMs = startMs;
        EndMs = endMs;
    }

    public string Kind { get; }

    public long StartMs { get; }

    public long EndMs { get; }
}

/// <summary>Turns an answer's raw browser events into flags with fixed thresholds. The interview API runs it on upload.</summary>
public static class Proctoring
{
    /// <summary>No face for longer than this is flagged; a glance away is not.</summary>
    public const long NoFaceMs = 5_000;

    /// <summary>Two or more faces for longer than this is flagged.</summary>
    public const long SeveralFacesMs = 2_000;

    /// <summary>More events than this is not a real answer: refused rather than processed.</summary>
    public const int MaxEvents = 10_000;

    public static IReadOnlyList<ProctoringFlag> Flags(IEnumerable<ProctoringEvent> events, long answerEndMs)
    {
        var all = (events ?? Enumerable.Empty<ProctoringEvent>()).ToList();
        if (all.Count > MaxEvents)
        {
            throw new ArgumentException($"An answer reports at most {MaxEvents} proctoring events; this one has {all.Count}.", nameof(events));
        }

        // Within the answer only, in time order; the sort is stable, so events at the same time keep their order.
        var ordered = all
            .Where(e => e is not null && e.AtMs <= answerEndMs)
            .Select(e => e.AtMs < 0 ? new ProctoringEvent(e.Type, 0, e.FaceCount) : e)
            .OrderBy(e => e.AtMs)
            .ToList();

        var flags = new List<ProctoringFlag>();
        var hidden = Spans(ordered, ProctoringEvent.Hidden, ProctoringEvent.Visible, answerEndMs, ProctoringFlag.TabHidden);
        flags.AddRange(hidden);

        // Switching tabs also blurs the window; the tab flag already covers that moment.
        flags.AddRange(Spans(ordered, ProctoringEvent.Blur, ProctoringEvent.Focus, answerEndMs, ProctoringFlag.WindowBlur)
            .Where(b => !hidden.Any(h => b.StartMs <= h.EndMs && h.StartMs <= b.EndMs)));
        flags.AddRange(Spans(ordered, ProctoringEvent.FullscreenExit, ProctoringEvent.FullscreenEnter, answerEndMs, ProctoringFlag.FullscreenLeft));

        var display = ordered.FirstOrDefault(e => e.Type == ProctoringEvent.ExtendedDisplay);
        if (display is not null)
        {
            flags.Add(new ProctoringFlag(ProctoringFlag.SecondDisplay, display.AtMs, display.AtMs));
        }

        var samples = ordered.Where(e => e.Type == ProctoringEvent.Faces && e.FaceCount.HasValue).ToList();
        flags.AddRange(FaceRuns(samples, n => n == 0, NoFaceMs, answerEndMs, ProctoringFlag.NoFace));
        flags.AddRange(FaceRuns(samples, n => n >= 2, SeveralFacesMs, answerEndMs, ProctoringFlag.SeveralFaces));

        return flags.OrderBy(f => f.StartMs).ThenBy(f => f.Kind, StringComparer.Ordinal).ToList();
    }

    /// <summary>Each start event opens a span until the next end event, or the end of the answer.</summary>
    private static List<ProctoringFlag> Spans(List<ProctoringEvent> events, string start, string end, long answerEndMs, string kind)
    {
        var spans = new List<ProctoringFlag>();
        long? openedAt = null;
        foreach (var e in events)
        {
            if (e.Type == start && openedAt is null)
            {
                openedAt = e.AtMs;
            }
            else if (e.Type == end && openedAt is not null)
            {
                spans.Add(new ProctoringFlag(kind, openedAt.Value, e.AtMs));
                openedAt = null;
            }
        }

        if (openedAt is not null)
        {
            spans.Add(new ProctoringFlag(kind, openedAt.Value, answerEndMs));
        }

        return spans;
    }

    /// <summary>
    /// A run starts at the first sample matching <paramref name="matches"/> and lasts until the next sample that does
    /// not, or the end of the answer. Flagged when it lasts longer than <paramref name="minMs"/>.
    /// </summary>
    private static IEnumerable<ProctoringFlag> FaceRuns(List<ProctoringEvent> samples, Func<int, bool> matches, long minMs, long answerEndMs, string kind)
    {
        long? runStart = null;
        foreach (var sample in samples)
        {
            var hit = matches(sample.FaceCount!.Value);
            if (hit && runStart is null)
            {
                runStart = sample.AtMs;
            }
            else if (!hit && runStart is not null)
            {
                if (sample.AtMs - runStart.Value > minMs)
                {
                    yield return new ProctoringFlag(kind, runStart.Value, sample.AtMs);
                }

                runStart = null;
            }
        }

        if (runStart is not null && answerEndMs - runStart.Value > minMs)
        {
            yield return new ProctoringFlag(kind, runStart.Value, answerEndMs);
        }
    }
}
