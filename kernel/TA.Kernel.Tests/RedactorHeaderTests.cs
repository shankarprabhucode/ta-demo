using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>Names, phones, addresses and dates of birth in layouts other than the synthetic set's.</summary>
public class RedactorHeaderTests
{
    [Theory]
    [InlineData("Senior Software Engineer\nJosé Núñez\njose@example.com", "José Núñez")]
    [InlineData("Curriculum Vitae\n\nAnna Kowalski\nData engineer", "Anna Kowalski")]
    [InlineData("RESUME\nPRIYA RAMAN\nCloud architect", "PRIYA RAMAN")]
    [InlineData("Dr. Mei Lin Chen\nPrincipal scientist", "Mei Lin Chen")]
    [InlineData("Rahul Mehta, PMP\nProject manager", "Rahul Mehta")]
    [InlineData("Ana de la Cruz | Toronto\nProduct manager", "Ana de la Cruz")]
    [InlineData("Profile\nName: Tomás Ortega\nBackend developer", "Tomás Ortega")]
    public void The_name_is_found_below_a_title_or_with_accents_honorifics_and_credentials(string header, string name)
    {
        var r = Redactor.Redact(header + "\n\nSummary\nBuilt contact flows for a bank.");
        Assert.Equal(name, r.Map["[NAME_1]"]);
        Assert.DoesNotContain(name, r.RedactedText);
    }

    [Fact]
    public void A_job_title_line_is_never_taken_for_the_name()
    {
        var r = Redactor.Redact("Senior Software Engineer\nSummary\nSenior engineer who led software delivery for 8 years.");
        Assert.DoesNotContain("[NAME", r.RedactedText);
        Assert.Contains("Senior engineer who led software delivery", r.RedactedText);
    }

    [Fact]
    public void Parts_of_the_name_are_redacted_in_the_body()
    {
        var r = Redactor.Redact("Senior Software Engineer\nJosé Núñez\n\nSummary\nNúñez led the team; José wrote the runbooks.");
        Assert.DoesNotContain("Núñez", r.RedactedText);
        Assert.DoesNotContain("José", r.RedactedText);
        Assert.Contains("Senior Software Engineer", r.RedactedText);
    }

    [Theory]
    [InlineData("Mobile: 555-0134")]
    [InlineData("Tel: +1 (416) 555-0185 ext. 22")]
    [InlineData("Phone - 0412 345 678")]
    public void Labelled_phone_numbers_are_redacted(string line)
    {
        var r = Redactor.Redact("Contact\n" + line);
        Assert.Contains("[PHONE_1]", r.RedactedText);
        Assert.DoesNotMatch(@"\d{3}", r.RedactedText.Replace("[PHONE_1]", string.Empty));
    }

    [Theory]
    [InlineData("Address: Flat 4, Rosewood Apartments, Pune", "Rosewood")]
    [InlineData("Toronto, ON M5V 2T6", "M5V")]
    [InlineData("London SW1A 1AA", "SW1A")]
    [InlineData("Austin, TX 78701", "78701")]
    [InlineData("12 Kingsway Terrace, Leeds", "Kingsway")]
    public void Other_address_formats_are_redacted(string line, string trace)
    {
        var r = Redactor.Redact("Contact\n" + line + "\n\nSummary\nRan 3 migrations.");
        Assert.DoesNotContain(trace, r.RedactedText);
        Assert.Contains("[ADDRESS_1]", r.RedactedText);
        Assert.Contains("Ran 3 migrations.", r.RedactedText);
    }

    [Theory]
    [InlineData("D.O.B: 03/04/1991")]
    [InlineData("Birth date: 3 April 1991")]
    [InlineData("Age: 34")]
    public void Other_date_of_birth_formats_are_redacted(string line)
    {
        var r = Redactor.Redact("Contact\n" + line);
        Assert.Contains("[DOB_1]", r.RedactedText);
    }

    [Theory]
    [InlineData("Led the ON call rota for 12 services")]
    [InlineData("Reached 99.95 percent uptime across the TX 2 cluster")]
    [InlineData("Managed the agency's average age of tickets down by half")]
    public void Experience_lines_that_look_like_postcodes_or_ages_are_kept(string line)
    {
        var r = Redactor.Redact("Summary\n" + line);
        Assert.Contains(line, r.RedactedText);
    }
}
