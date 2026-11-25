using System.Linq;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

// Every organisation here is invented for the tests.
public class WatchlistTests
{
    private static readonly WatchlistEntry Brightpath = new("e1", "India employer", "Brightpath Infosystems Pvt. Ltd.", new[] { "Brightpath Infosys" }, "Red", "Yes");
    private static readonly WatchlistEntry Northvale = new("e2", "India university", "Northvale University of Science & Technology", new[] { "NUST Northvale" }, "Red", "Yes");
    private static readonly WatchlistEntry Quorra = new("e3", "USA company", "Quorrafin Inc");
    private static readonly WatchlistEntry Global = new("e4", "India employer", "Global Solutions Ltd");
    private static readonly WatchlistEntry[] All = { Brightpath, Northvale, Quorra, Global };

    private const string Resume =
        "[NAME_1]\nSoftware Engineer\nEXPERIENCE\nSenior Developer, BrightPath Infosystems Private Limited, Pune (2019-2022)\n" +
        "Built payment services in Java.\nEDUCATION\nB.Tech, Northvale University of Science and Technology, 2018";

    [Fact]
    public void A_clean_resume_is_clear()
    {
        var result = Watchlist.Check("Engineer at Acme Robotics Ltd\nM.Sc, State University", All);
        Assert.Equal(Watchlist.Status.Clear, result.Status);
        Assert.Empty(result.Hits);
    }

    [Fact]
    public void Names_match_across_case_punctuation_and_legal_suffixes()
    {
        var result = Watchlist.Check(Resume, All);
        Assert.Equal(Watchlist.Status.Match, result.Status);
        var employer = result.Hits.Single(h => h.Entry.Id == "e1");
        Assert.Equal(Watchlist.Status.Match, employer.Strength);
        Assert.Equal("Senior Developer, BrightPath Infosystems Private Limited, Pune (2019-2022)", employer.Line);
    }

    [Fact]
    public void Ampersand_and_and_are_the_same()
    {
        var hit = Watchlist.Check(Resume, All).Hits.Single(h => h.Entry.Id == "e2");
        Assert.Equal(Watchlist.Status.Match, hit.Strength);
        Assert.Equal("B.Tech, Northvale University of Science and Technology, 2018", hit.Line);
    }

    [Fact]
    public void An_alias_matches()
    {
        var hit = Watchlist.Check("Worked at Brightpath Infosys for two years", All).Hits.Single();
        Assert.Equal("Brightpath Infosys", hit.Matched);
        Assert.Equal(Watchlist.Status.Match, hit.Strength);
    }

    [Fact]
    public void A_name_must_be_whole_words()
    {
        Assert.Equal(Watchlist.Status.Clear, Watchlist.Check("Consultant at Brightpath Infosystemsx Labs", All).Status);
        Assert.Equal(Watchlist.Status.Clear, Watchlist.Check("Analyst, XBrightpath Infosystems", All).Status);
    }

    [Fact]
    public void A_one_word_core_is_only_a_possible_match()
    {
        var result = Watchlist.Check("Data analyst at Quorrafin, New York", All);
        Assert.Equal(Watchlist.Status.Possible, result.Status);
        Assert.Equal(Watchlist.Status.Possible, result.Hits.Single().Strength);
    }

    [Fact]
    public void The_full_name_beats_a_possible_match_on_another_line()
    {
        var hit = Watchlist.Check("Quorrafin partner programme\nAnalyst, Quorrafin Inc. (2020-2021)", All).Hits.Single();
        Assert.Equal(Watchlist.Status.Match, hit.Strength);
        Assert.Equal("Analyst, Quorrafin Inc. (2020-2021)", hit.Line);
    }

    [Fact]
    public void A_generic_one_word_core_is_never_looked_for()
    {
        Assert.Equal(new[] { ("global ltd", Watchlist.Status.Match) }, Watchlist.Forms("Global Ltd"));
        Assert.Equal(Watchlist.Status.Clear, Watchlist.Check("Led global solutions for retail", new[] { new WatchlistEntry("g", "India employer", "Global Ltd") }).Status);
    }

    [Fact]
    public void A_two_word_generic_name_still_matches_in_full()
    {
        var hit = Watchlist.Check("Developer, Global Solutions Ltd, Chennai", All).Hits.Single();
        Assert.Equal("e4", hit.Entry.Id);
    }

    [Fact]
    public void Redaction_placeholders_do_not_break_a_line()
    {
        var hit = Watchlist.Check("[NAME_1] worked at Quorrafin Inc in [ADDRESS_1]", All).Hits.Single();
        Assert.Equal(Watchlist.Status.Match, hit.Strength);
    }

    [Fact]
    public void Each_entry_is_reported_once_and_matches_come_first()
    {
        var result = Watchlist.Check(Resume + "\nAlso at Brightpath Infosys\nQuorrafin hackathon", All);
        Assert.Equal(new[] { "e1", "e2", "e3" }, result.Hits.Select(h => h.Entry.Id).OrderBy(i => i));
        Assert.Equal(Watchlist.Status.Possible, result.Hits.Last().Strength);
        Assert.Equal("e1,e2,e3", result.Fingerprint);
    }

    [Fact]
    public void The_demo_pack_sample_list_hits_a_synthetic_resume_line()
    {
        // docs/demo/demo-pack/4 - Watchlists and evals/synthetic/generate.py's employer line.
        var demo = new WatchlistEntry("d1", "India employer", "Demo Finance Co", Watchlist.SplitAliases("Demo Finance Company Pvt Ltd; Demo Finance Services"), "Red", "Yes");
        var hit = Watchlist.Check("Experience\n\nDemo Finance Co, 2018 to 2020\n- Built dashboards", new[] { demo }).Hits.Single();
        Assert.Equal(Watchlist.Status.Match, hit.Strength);
        Assert.Equal("Demo Finance Co, 2018 to 2020", hit.Line);
    }

    [Fact]
    public void A_long_line_is_clipped()
    {
        var line = "Engineer at Quorrafin Inc " + new string('x', 400);
        Assert.Equal(Watchlist.MaxLine, Watchlist.Check(line, All).Hits.Single().Line.Length);
    }

    [Fact]
    public void An_empty_resume_or_list_is_clear()
    {
        Assert.Equal(Watchlist.Status.Clear, Watchlist.Check(string.Empty, All).Status);
        Assert.Equal(Watchlist.Status.Clear, Watchlist.Check(Resume, Enumerable.Empty<WatchlistEntry>()).Status);
    }

    [Fact]
    public void Alias_cells_split_on_separators()
    {
        Assert.Equal(new[] { "BPI", "Brightpath Infosys", "BP Infosystems" }, Watchlist.SplitAliases("BPI; Brightpath Infosys | BP Infosystems\n bpi"));
        Assert.Empty(Watchlist.SplitAliases(" - "));
        Assert.Empty(Watchlist.SplitAliases(null));
    }

    [Fact]
    public void Normalize_keeps_abbreviations_together()
    {
        Assert.Equal("st marys college and school", Watchlist.Normalize("St. Mary's College & School"));
        Assert.Equal("pvt ltd", Watchlist.Normalize("Pvt. Ltd."));
    }

    [Fact]
    public void A_decision_needs_a_person_a_hit_a_known_value_and_a_reason_to_clear()
    {
        Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckDecision(Watchlist.Status.Match, Watchlist.Decision.Confirmed, null, hasActor: false));
        Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckDecision(Watchlist.Status.Clear, Watchlist.Decision.Confirmed, null, hasActor: true));
        Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckDecision(null, Watchlist.Decision.Confirmed, null, hasActor: true));
        Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckDecision(Watchlist.Status.Match, "Rejected", "x", hasActor: true));
        Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckDecision(Watchlist.Status.Possible, Watchlist.Decision.Cleared, "  ", hasActor: true));
        Watchlist.CheckDecision(Watchlist.Status.Possible, Watchlist.Decision.Cleared, "Different company, same first word", hasActor: true);
        Watchlist.CheckDecision(Watchlist.Status.Match, Watchlist.Decision.Confirmed, null, hasActor: true);
    }

    [Fact]
    public void Interview_waits_for_a_cleared_hit()
    {
        Watchlist.CheckMoveToInterview(null, null);
        Watchlist.CheckMoveToInterview(Watchlist.Status.Clear, null);
        Watchlist.CheckMoveToInterview(Watchlist.Status.Match, Watchlist.Decision.Cleared);
        var open = Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckMoveToInterview(Watchlist.Status.Possible, null));
        Assert.Contains("possible match", open.Message);
        var confirmed = Assert.Throws<TransitionNotAllowedException>(() => Watchlist.CheckMoveToInterview(Watchlist.Status.Match, Watchlist.Decision.Confirmed));
        Assert.Contains("confirmed", confirmed.Message);
    }
}
