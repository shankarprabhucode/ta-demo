using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>Redaction must not remove evidence: ordinary experience lines survive, planted personal data does not.</summary>
public class RedactorPrecisionTests
{
    [Theory]
    [InlineData("Led a team of 6 engineers to drive the migration to Kafka")]
    [InlineData("Cut costs 30 percent along the way")]
    [InlineData("Managed 4 analysts in place of a vendor")]
    [InlineData("Ran 3 workshops on the road to production")]
    [InlineData("Shipped 12 services; led the court-ordered audit response")]
    [InlineData("Mentored 4 Junior Engineers\nDrive adoption of dbt across teams")]
    [InlineData("Managed 5 Product Lines\nLane 2 project for the payments team")]
    [InlineData("Led 3 AWS Lambda Migrations. Drive cost down by a third")]
    public void Experience_lines_with_street_words_are_kept(string line)
    {
        var r = Redactor.Redact("Summary\n" + line);
        Assert.Contains(line.Replace("\n", "\n"), r.RedactedText);
        Assert.DoesNotContain("[ADDRESS", r.RedactedText);
    }

    [Theory]
    [InlineData("2015 - 2019\n2019 - 2023")]
    [InlineData("Python 3.10 3.11 3.12")]
    [InlineData("Jan 2016 – Mar 2019 | 2019 – 2024")]
    [InlineData("Processed 2 000 000 000 events a day")]
    public void Years_and_versions_are_not_phone_numbers(string text)
    {
        var r = Redactor.Redact("Experience\n" + text);
        Assert.DoesNotContain("[PHONE", r.RedactedText);
    }

    [Theory]
    [InlineData("+91 98765 41732")]
    [InlineData("+44 7700 900614")]
    [InlineData("+1 416 555 0185")]
    [InlineData("(416) 555-0185")]
    [InlineData("416.555.0185")]
    [InlineData("+33 6 12 34 56 78")]
    [InlineData("06 12 34 56 78")]
    public void Planted_phone_formats_are_redacted(string phone)
    {
        var r = Redactor.Redact($"Contact\n{phone} | someone@example.com");
        Assert.DoesNotContain(phone, r.RedactedText);
        Assert.Contains("[PHONE_1]", r.RedactedText);
    }

    [Theory]
    [InlineData("105 Juniper Road, Bengaluru")]
    [InlineData("138 Fenwick Road, Paris")]
    [InlineData("12 Lakeview Road, Chennai")]
    [InlineData("7 Queen St. West, Toronto")]
    [InlineData("221B Baker Street, London")]
    [InlineData("42 MG Marg, Pune")]
    public void Planted_address_formats_are_redacted(string address)
    {
        var r = Redactor.Redact($"Contact\n{address}");
        Assert.DoesNotContain(address.Split(',')[0], r.RedactedText);
        Assert.Contains("[ADDRESS_1]", r.RedactedText);
    }
}
