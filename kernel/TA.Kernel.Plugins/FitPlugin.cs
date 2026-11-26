using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_VerifyFit (ADR 0013). Input: RequisitionMatchId. Reads the match's Evidence (the TA Match evidence v2
/// prompt's JSON for one open requisition), verifies every quote against the resume's redacted text, sorts the match with
/// the screening rules against that requisition's locked must-haves, and writes Triage queue, Triage reason, the verified
/// Evidence and Verifier version. Nothing moves: a match is a suggestion a recruiter acts on. Outputs: Queue, Reason.
/// </summary>
public sealed class FitPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var matchId = Guid.Parse((string)context.InputParameters["RequisitionMatchId"]);
        var match = service.Retrieve("ta_requisitionmatch", matchId, new ColumnSet("ta_evidence", "ta_resume", "ta_criteriaversion"));
        var resumeRef = match.GetAttributeValue<EntityReference>("ta_resume");
        var redacted = resumeRef is null ? null : service.Retrieve("ta_resume", resumeRef.Id, new ColumnSet("ta_redactedtext")).GetAttributeValue<string>("ta_redactedtext");

        List<Item> items;
        try
        {
            items = Read(match.GetAttributeValue<string>("ta_evidence") ?? string.Empty);
        }
        catch (SerializationException ex)
        {
            throw new InvalidPluginExecutionException($"ta_VerifyFit: Evidence is not the match evidence JSON: {ex.Message}", ex);
        }

        var criteriaVersion = match.GetAttributeValue<EntityReference>("ta_criteriaversion");
        var criteria = criteriaVersion is null ? new Dictionary<string, (string Name, bool MustHave)>() : LockedCriteria(service, criteriaVersion.Id);
        var mustHaves = criteria.Where(c => c.Value.MustHave).Select(c => c.Key).ToList();
        var inputs = items
            .Select(i => new EvidenceInput(Key(i.CriterionId), mustHaves.Contains(Key(i.CriterionId)), Parse(i.Verdict), i.Quote))
            .ToList();
        var result = Screen.Run(redacted ?? string.Empty, !string.IsNullOrWhiteSpace(redacted), inputs, mustHaves);

        var verified = result.Items.Select((r, n) => new Item
        {
            CriterionId = r.CriterionId,
            Criterion = criteria.TryGetValue(r.CriterionId, out var c) ? c.Name : null,
            MustHave = r.IsMustHave,
            Verdict = r.FinalVerdict switch { Verdict.Met => "met", Verdict.PartlyMet => "partly_met", _ => "unclear" },
            Quote = items[n].Quote,
            Verified = r.QuoteVerified,
        }).ToList();

        var update = new Entity("ta_requisitionmatch", matchId);
        update["ta_triagequeue"] = new OptionSetValue(Choices.Value(Choices.Queue, result.Queue));
        update["ta_triagereason"] = Truncate(result.Reason, 1000);
        update["ta_evidence"] = Write(verified);
        update["ta_verifierversion"] = KernelVersion.Value;
        service.Update(update);

        context.OutputParameters["Queue"] = result.Queue;
        context.OutputParameters["Reason"] = result.Reason;
    }

    private static string Key(string? id) => Guid.TryParse(id, out var g) ? g.ToString() : id ?? string.Empty;

    private static Verdict Parse(string? verdict) => verdict switch
    {
        "met" => Verdict.Met,
        "partly_met" => Verdict.PartlyMet,
        _ => Verdict.Unclear,
    };

    /// <summary>The criteria of a version kept in the lock: id to (name, must-have).</summary>
    private static Dictionary<string, (string Name, bool MustHave)> LockedCriteria(IOrganizationService service, Guid criteriaVersionId)
    {
        var query = new QueryExpression("ta_criterion") { ColumnSet = new ColumnSet("ta_name", "ta_criteriontype") };
        query.Criteria.AddCondition("ta_criteriaversion", ConditionOperator.Equal, criteriaVersionId);
        query.Criteria.AddCondition("ta_includedinlock", ConditionOperator.Equal, true);
        var mustHave = Choices.Value(Choices.CriterionType, "Must have");
        return service.RetrieveMultiple(query).Entities.ToDictionary(
            e => e.Id.ToString(),
            e => (e.GetAttributeValue<string>("ta_name") ?? string.Empty, e.GetAttributeValue<OptionSetValue>("ta_criteriontype")?.Value == mustHave));
    }

    private static List<Item> Read(string json)
    {
        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(json));
        var doc = (Doc?)new DataContractJsonSerializer(typeof(Doc)).ReadObject(stream);
        return doc?.Items?.Where(i => i is not null).ToList() ?? new List<Item>();
    }

    private static string Write(List<Item> items)
    {
        var serializer = new DataContractJsonSerializer(typeof(Doc));
        using var stream = new MemoryStream();
        serializer.WriteObject(stream, new Doc { Items = items });
        return Encoding.UTF8.GetString(stream.ToArray());
    }

    private static string? Truncate(string? s, int max) => s is null || s.Length <= max ? s : s.Substring(0, max);

    [DataContract]
    private sealed class Doc
    {
        [DataMember(Name = "items")]
        public List<Item>? Items { get; set; }
    }

    [DataContract]
    private sealed class Item
    {
        [DataMember(Name = "criterion_id", Order = 1)]
        public string? CriterionId { get; set; }

        [DataMember(Name = "criterion", Order = 2, EmitDefaultValue = false)]
        public string? Criterion { get; set; }

        [DataMember(Name = "must_have", Order = 3)]
        public bool MustHave { get; set; }

        [DataMember(Name = "verdict", Order = 4)]
        public string? Verdict { get; set; }

        [DataMember(Name = "quote", Order = 5)]
        public string? Quote { get; set; }

        [DataMember(Name = "verified", Order = 6)]
        public bool Verified { get; set; }
    }
}
