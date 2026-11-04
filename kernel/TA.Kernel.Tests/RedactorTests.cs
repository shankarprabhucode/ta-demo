using System.Linq;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class RedactorTests
{
    private const string Resume = @"Priyanka Venkataraman
Senior Data Engineer
priyanka.v@example.com | +91 98765 43210 | linkedin.com/in/priyanka-v
12 Lakeview Road, Chennai
Date of birth: 14 March 1990

Summary
Priyanka has eight years of experience. Ms Venkataraman led the data platform team.
Contact: https://www.example.com/pv";

    [Fact]
    public void Header_name_is_redacted_everywhere()
    {
        var r = Redactor.Redact(Resume);
        Assert.DoesNotContain("Priyanka", r.RedactedText);
        Assert.DoesNotContain("Venkataraman", r.RedactedText);
        Assert.Equal("Priyanka Venkataraman", r.Map["[NAME_1]"]);
    }

    [Fact]
    public void Email_phone_links_address_and_dob_are_redacted()
    {
        var r = Redactor.Redact(Resume);
        Assert.DoesNotContain("example.com", r.RedactedText);
        Assert.DoesNotContain("98765", r.RedactedText);
        Assert.DoesNotContain("Lakeview", r.RedactedText);
        Assert.DoesNotContain("14 March 1990", r.RedactedText);
        Assert.Contains("[EMAIL_1]", r.RedactedText);
        Assert.Contains("[PHONE_1]", r.RedactedText);
        Assert.Contains("[ADDRESS_1]", r.RedactedText);
        Assert.Contains("[DOB_1]", r.RedactedText);
    }

    [Fact]
    public void Experience_text_survives()
    {
        var r = Redactor.Redact(Resume);
        Assert.Contains("eight years of experience", r.RedactedText);
        Assert.Contains("led the data platform team", r.RedactedText);
    }

    [Fact]
    public void Years_and_percentages_are_not_treated_as_phone_numbers()
    {
        var r = Redactor.Redact("Engineer\nReduced cost by 35% in 2019 across 3 regions; 2020-2023 tenure.");
        Assert.DoesNotContain("[PHONE", r.RedactedText);
    }

    [Fact]
    public void Known_names_are_redacted_even_without_a_header()
    {
        var r = Redactor.Redact("Summary\nReference: Daniel Okafor, former manager.", new[] { "Daniel Okafor" });
        Assert.DoesNotContain("Okafor", r.RedactedText);
    }

    [Fact]
    public void Every_placeholder_in_the_map_appears_in_the_text_and_nothing_else_is_bracketed()
    {
        var r = Redactor.Redact(Resume);
        Assert.All(r.Map.Keys, key => Assert.Contains(key, r.RedactedText));
        var restored = r.Map.Aggregate(r.RedactedText, (text, kv) => text.Replace(kv.Key, kv.Value));
        Assert.DoesNotMatch(@"\[(NAME|EMAIL|PHONE|LINK|ADDRESS|DOB)_\d+\]", restored);
    }
}
