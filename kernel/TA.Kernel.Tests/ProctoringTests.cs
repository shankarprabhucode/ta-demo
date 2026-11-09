using System.Collections.Generic;
using System.Linq;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class ProctoringTests
{
    private const long End = 120_000; // a two-minute answer

    private static ProctoringEvent E(string type, long at, int? faces = null) => new(type, at, faces);

    private static ProctoringEvent Faces(long at, int faces) => new(ProctoringEvent.Faces, at, faces);

    private static string[] Kinds(IEnumerable<ProctoringFlag> flags) => flags.Select(f => f.Kind).ToArray();

    [Fact]
    public void A_clean_answer_has_no_flags()
    {
        var events = new List<ProctoringEvent>();
        for (long t = 0; t <= End; t += 500)
        {
            events.Add(Faces(t, 1));
        }

        Assert.Empty(Proctoring.Flags(events, End));
    }

    [Fact]
    public void Every_tab_switch_is_flagged_with_its_span()
    {
        var flags = Proctoring.Flags(
            new[]
            {
                E(ProctoringEvent.Hidden, 10_000),
                E(ProctoringEvent.Visible, 10_400),
                E(ProctoringEvent.Hidden, 50_000),
                E(ProctoringEvent.Visible, 58_000),
            },
            End);

        Assert.Equal(new[] { ProctoringFlag.TabHidden, ProctoringFlag.TabHidden }, Kinds(flags));
        Assert.Equal((10_000L, 10_400L), (flags[0].StartMs, flags[0].EndMs));
        Assert.Equal((50_000L, 58_000L), (flags[1].StartMs, flags[1].EndMs));
    }

    [Fact]
    public void A_span_still_open_at_the_end_closes_at_the_end()
    {
        var flag = Assert.Single(Proctoring.Flags(new[] { E(ProctoringEvent.FullscreenExit, 90_000) }, End));
        Assert.Equal(ProctoringFlag.FullscreenLeft, flag.Kind);
        Assert.Equal((90_000L, End), (flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void A_repeated_start_does_not_open_a_second_span()
    {
        var flags = Proctoring.Flags(
            new[] { E(ProctoringEvent.Blur, 1_000), E(ProctoringEvent.Blur, 2_000), E(ProctoringEvent.Focus, 3_000), E(ProctoringEvent.Focus, 4_000) },
            End);

        var flag = Assert.Single(flags);
        Assert.Equal((ProctoringFlag.WindowBlur, 1_000L, 3_000L), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void A_blur_that_overlaps_a_hidden_tab_is_covered_by_the_tab_flag()
    {
        // Switching tabs also blurs the window: one flag, not two.
        var flags = Proctoring.Flags(
            new[]
            {
                E(ProctoringEvent.Blur, 20_000),
                E(ProctoringEvent.Hidden, 20_010),
                E(ProctoringEvent.Visible, 25_000),
                E(ProctoringEvent.Focus, 25_020),
                E(ProctoringEvent.Blur, 70_000),
                E(ProctoringEvent.Focus, 71_000),
            },
            End);

        Assert.Equal(new[] { ProctoringFlag.TabHidden, ProctoringFlag.WindowBlur }, Kinds(flags));
        Assert.Equal(70_000L, flags[1].StartMs);
    }

    [Fact]
    public void A_second_display_is_flagged_once()
    {
        var flag = Assert.Single(Proctoring.Flags(new[] { E(ProctoringEvent.ExtendedDisplay, 0), E(ProctoringEvent.ExtendedDisplay, 60_000) }, End));
        Assert.Equal((ProctoringFlag.SecondDisplay, 0L, 0L), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void No_face_for_more_than_five_seconds_is_flagged_and_a_short_glance_away_is_not()
    {
        var flags = Proctoring.Flags(
            new[]
            {
                Faces(0, 1),
                Faces(10_000, 0),
                Faces(13_000, 1), // 3 seconds: not flagged
                Faces(30_000, 0),
                Faces(32_000, 0),
                Faces(36_000, 1), // 6 seconds: flagged
                Faces(40_000, 0),
                Faces(45_000, 1), // exactly 5 seconds: not flagged (more than 5)
            },
            End);

        var flag = Assert.Single(flags);
        Assert.Equal((ProctoringFlag.NoFace, 30_000L, 36_000L), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void Two_or_more_faces_for_more_than_two_seconds_is_flagged()
    {
        var flags = Proctoring.Flags(
            new[] { Faces(0, 1), Faces(5_000, 2), Faces(6_000, 3), Faces(8_500, 1), Faces(9_000, 2), Faces(10_000, 1) },
            End);

        var flag = Assert.Single(flags);
        Assert.Equal((ProctoringFlag.SeveralFaces, 5_000L, 8_500L), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void A_face_run_still_open_at_the_end_runs_to_the_end()
    {
        var flag = Assert.Single(Proctoring.Flags(new[] { Faces(0, 1), Faces(110_000, 0) }, End));
        Assert.Equal((ProctoringFlag.NoFace, 110_000L, End), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void Events_arrive_in_any_order_and_flags_come_out_in_time_order()
    {
        var flags = Proctoring.Flags(
            new[]
            {
                Faces(36_000, 1),
                E(ProctoringEvent.Visible, 12_000),
                Faces(30_000, 0),
                E(ProctoringEvent.Hidden, 11_000),
                Faces(0, 1),
            },
            End);

        Assert.Equal(new[] { ProctoringFlag.TabHidden, ProctoringFlag.NoFace }, Kinds(flags));
    }

    [Fact]
    public void Unknown_events_events_after_the_end_and_face_events_without_a_count_are_ignored()
    {
        var flags = Proctoring.Flags(
            new[]
            {
                E("mouse-move", 1_000),
                E(ProctoringEvent.Faces, 2_000),
                E(ProctoringEvent.Hidden, End + 1),
                E(ProctoringEvent.Hidden, -50),
                E(ProctoringEvent.Visible, 300),
            },
            End);

        var flag = Assert.Single(flags);
        Assert.Equal((ProctoringFlag.TabHidden, 0L, 300L), (flag.Kind, flag.StartMs, flag.EndMs));
    }

    [Fact]
    public void Too_many_events_are_refused()
    {
        var events = Enumerable.Range(0, Proctoring.MaxEvents + 1).Select(i => Faces(i, 1));
        Assert.Throws<System.ArgumentException>(() => Proctoring.Flags(events, End));
    }

    [Fact]
    public void Flags_describe_the_session_and_never_score_it()
    {
        // Rule 4 and 9: a flag is a kind and a time span; there is no number to total or rank.
        var properties = typeof(ProctoringFlag).GetProperties().Select(p => p.Name).OrderBy(n => n).ToArray();
        Assert.Equal(new[] { "EndMs", "Kind", "StartMs" }, properties);
    }
}
