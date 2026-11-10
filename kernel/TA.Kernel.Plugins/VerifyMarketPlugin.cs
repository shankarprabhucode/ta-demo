using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_VerifyMarket (ADR 0008). Input: MarketFetchId. Reads the fetch's Research text (the agent's reply) and
/// Extracted (the fetch prompt's JSON), keeps the figures MarketVerifier accepts as Market data point rows, and records
/// Kept, Dropped and Dropped reasons on the fetch. Outputs: Kept, Dropped.
/// </summary>
public sealed class VerifyMarketPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var fetchId = Guid.Parse((string)context.InputParameters["MarketFetchId"]);
        var fetch = service.Retrieve("ta_marketfetch", fetchId, new ColumnSet("ta_name", "ta_researchtext", "ta_extracted", "ta_requisition", "ta_correlationid"));
        var requisitionRef = fetch.GetAttributeValue<EntityReference>("ta_requisition");
        var requisition = service.Retrieve("ta_requisition", requisitionRef.Id, new ColumnSet("ta_name", "ta_level", "ta_location"));

        List<MarketPointCandidate> candidates;
        try
        {
            candidates = Parse(fetch.GetAttributeValue<string>("ta_extracted") ?? string.Empty);
        }
        catch (SerializationException ex)
        {
            throw new InvalidPluginExecutionException($"ta_VerifyMarket: Extracted is not the market fetch JSON: {ex.Message}", ex);
        }

        var checks = MarketVerifier.Verify(fetch.GetAttributeValue<string>("ta_researchtext") ?? string.Empty, candidates);
        var name = fetch.GetAttributeValue<string>("ta_name") ?? "Market fetch";
        var n = 0;
        foreach (var check in checks.Where(c => c.Kept))
        {
            n++;
            var p = check.Point;
            var row = new Entity("ta_marketdatapoint");
            row["ta_name"] = Truncate($"{name} {n} {p.Metric}{(string.IsNullOrWhiteSpace(p.Skill) ? string.Empty : " / " + p.Skill)}", 300);
            row["ta_requisition"] = requisitionRef;
            row["ta_marketfetch"] = new EntityReference("ta_marketfetch", fetchId);
            row["ta_role"] = Truncate(requisition.GetAttributeValue<string>("ta_name"), 100);
            row["ta_level"] = Truncate(requisition.GetAttributeValue<string>("ta_level"), 50);
            row["ta_location"] = Truncate(string.IsNullOrWhiteSpace(p.Location) ? requisition.GetAttributeValue<string>("ta_location") : p.Location, 100);
            row["ta_skill"] = Truncate(p.Skill, 100);
            row["ta_metric"] = new OptionSetValue(Choices.Value(Choices.MarketMetric, p.Metric));
            row["ta_value"] = Convert.ToDecimal(p.Value, CultureInfo.InvariantCulture);
            row["ta_currency"] = Truncate(p.Currency?.Trim().ToUpperInvariant(), 3);
            row["ta_unit"] = Truncate(p.Unit, 50);
            row["ta_sourcename"] = Truncate(p.SourceName, 200);
            row["ta_sourceurl"] = Truncate(p.SourceUrl?.Trim(), 1000);
            row["ta_quote"] = Truncate(p.Quote, 2000);
            var asOf = SourceDate(p.SourceDate);
            if (asOf.HasValue)
            {
                row["ta_asof"] = asOf.Value;
            }

            row["ta_correlationid"] = fetch.GetAttributeValue<string>("ta_correlationid");
            service.Create(row);
        }

        var dropped = checks.Where(c => !c.Kept).ToList();
        var update = new Entity("ta_marketfetch", fetchId);
        update["ta_kept"] = n;
        update["ta_dropped"] = dropped.Count;
        update["ta_droppedreasons"] = Truncate(
            string.Join("\n", dropped.Select(c => $"{c.Point.Metric} {c.Point.Value.ToString(CultureInfo.InvariantCulture)}: {c.Reason}")),
            4000);
        update["ta_verifierversion"] = KernelVersion.Value;
        service.Update(update);

        context.OutputParameters["Kept"] = n;
        context.OutputParameters["Dropped"] = dropped.Count;
    }

    /// <summary>"2026-09-15", "2026-09" or "2026" as a date; anything else is left empty rather than guessed.</summary>
    internal static DateTime? SourceDate(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        foreach (var format in new[] { "yyyy-MM-dd", "yyyy-MM", "yyyy" })
        {
            if (DateTime.TryParseExact(text!.Trim(), format, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var d))
            {
                return d;
            }
        }

        return null;
    }

    private static List<MarketPointCandidate> Parse(string json)
    {
        var serializer = new DataContractJsonSerializer(typeof(Extracted));
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(json));
        var extracted = (Extracted?)serializer.ReadObject(stream);
        return (extracted?.DataPoints ?? new List<ExtractedPoint>())
            .Where(p => p is not null && p.Value.HasValue)
            .Select(p => new MarketPointCandidate(p.Metric ?? string.Empty, p.Value!.Value, p.Unit, p.Currency, p.Skill, p.Location, p.SourceName, p.SourceUrl, p.SourceDate, p.Quote))
            .ToList();
    }

    private static string? Truncate(string? s, int max) => s is null || s.Length <= max ? s : s.Substring(0, max);

    [DataContract]
    private sealed class Extracted
    {
        [DataMember(Name = "datapoints")]
        public List<ExtractedPoint>? DataPoints { get; set; }
    }

    [DataContract]
    private sealed class ExtractedPoint
    {
        [DataMember(Name = "metric")]
        public string? Metric { get; set; }

        [DataMember(Name = "value")]
        public double? Value { get; set; }

        [DataMember(Name = "unit")]
        public string? Unit { get; set; }

        [DataMember(Name = "currency")]
        public string? Currency { get; set; }

        [DataMember(Name = "skill")]
        public string? Skill { get; set; }

        [DataMember(Name = "location")]
        public string? Location { get; set; }

        [DataMember(Name = "source_name")]
        public string? SourceName { get; set; }

        [DataMember(Name = "source_url")]
        public string? SourceUrl { get; set; }

        [DataMember(Name = "source_date")]
        public string? SourceDate { get; set; }

        [DataMember(Name = "quote")]
        public string? Quote { get; set; }
    }
}
