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
/// Custom API ta_CheckWatchlist (ADR 0012, 0013). Inputs: CandidateId, ApplicationId (resolved to its candidate),
/// Decision, Reason, ActorId, Source, CorrelationId, all optional.
/// - A candidate (or application) alone: checks the candidate's newest redacted resume against every Watchlist entry.
/// - Nothing: checks every candidate with a redacted resume (after a watchlist upload).
/// - A candidate and Decision ("Cleared" | "Confirmed"): records a person's decision on the hit, with an Activity log row.
/// ta_Redact also runs the check after each resume it redacts. Outputs: Status (the candidate's watchlist status),
/// Checked (candidates checked).
/// </summary>
public sealed class WatchlistPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var candidate = Optional(context, "CandidateId") is { } c
            ? Guid.Parse(c)
            : Optional(context, "ApplicationId") is { } a ? WatchlistCheck.CandidateOf(service, Guid.Parse(a)) : (Guid?)null;
        var decision = Optional(context, "Decision");
        var correlationId = Optional(context, "CorrelationId");

        if (decision is not null)
        {
            if (candidate is null)
            {
                throw new InvalidPluginExecutionException("ta_CheckWatchlist: a decision needs the CandidateId.");
            }

            var actor = Optional(context, "ActorId");
            context.OutputParameters["Status"] = WatchlistCheck.Decide(
                service, candidate.Value, decision, Optional(context, "Reason"), actor is null ? null : Guid.Parse(actor), Optional(context, "Source") ?? "App", correlationId);
            context.OutputParameters["Checked"] = 0;
            return;
        }

        var entries = WatchlistCheck.Entries(service);
        if (candidate is not null)
        {
            context.OutputParameters["Status"] = WatchlistCheck.Run(service, candidate.Value, entries, correlationId) ?? string.Empty;
            context.OutputParameters["Checked"] = 1;
            return;
        }

        var query = new QueryExpression("ta_application") { ColumnSet = new ColumnSet("ta_candidate") };
        query.Criteria.AddCondition("ta_currentresume", ConditionOperator.NotNull);
        var candidates = WatchlistCheck.All(service, query)
            .Select(r => r.GetAttributeValue<EntityReference>("ta_candidate")?.Id)
            .Where(id => id.HasValue)
            .Select(id => id!.Value)
            .Distinct()
            .ToList();
        var checkedCount = candidates.Count(id => WatchlistCheck.Run(service, id, entries, correlationId) is not null);

        context.OutputParameters["Status"] = string.Empty;
        context.OutputParameters["Checked"] = checkedCount;
    }

    private static string? Optional(IPluginExecutionContext context, string name) =>
        context.InputParameters.Contains(name) && context.InputParameters[name] is string s && !string.IsNullOrWhiteSpace(s) ? s : null;
}

/// <summary>The watchlist check and decision over Dataverse; the rules are in <see cref="Watchlist"/>.</summary>
internal static class WatchlistCheck
{
    private static readonly string[] CandidateColumns =
    {
        "ta_watchliststatus", "ta_watchlisthits", "ta_watchlistdecision", "ta_correlationid",
    };

    public static List<WatchlistEntry> Entries(IOrganizationService service)
    {
        var query = new QueryExpression("ta_watchlistentry")
        {
            ColumnSet = new ColumnSet("ta_name", "ta_list", "ta_alsoknownas", "ta_colourcode", "ta_dnhstatus"),
        };
        query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);
        return All(service, query)
            .Select(e => new WatchlistEntry(
                e.Id.ToString(),
                e.GetAttributeValue<OptionSetValue>("ta_list") is { } list ? Choices.Label(Choices.WatchlistList, list.Value) : string.Empty,
                e.GetAttributeValue<string>("ta_name") ?? string.Empty,
                Watchlist.SplitAliases(e.GetAttributeValue<string>("ta_alsoknownas")),
                e.GetAttributeValue<string>("ta_colourcode"),
                e.GetAttributeValue<string>("ta_dnhstatus")))
            .ToList();
    }

    /// <summary>
    /// Checks a candidate's newest redacted resume (across their applications) and records the result on the candidate.
    /// A recruiter's decision stands while the same entries are hit; a different set clears it. Returns the status, or
    /// null when the candidate has no redacted resume.
    /// </summary>
    public static string? Run(IOrganizationService service, Guid candidateId, IReadOnlyList<WatchlistEntry> entries, string? correlationId)
    {
        var resume = NewestRedactedResume(service, candidateId);
        if (resume is null)
        {
            return null;
        }

        var candidate = service.Retrieve("ta_candidate", candidateId, new ColumnSet(CandidateColumns));
        var before = Label(candidate, "ta_watchliststatus", Choices.WatchlistStatus);
        var beforeFingerprint = Hits.Read(candidate.GetAttributeValue<string>("ta_watchlisthits")).Fingerprint;

        var result = Watchlist.Check(resume.GetAttributeValue<string>("ta_redactedtext") ?? string.Empty, entries);
        var update = new Entity("ta_candidate", candidateId);
        update["ta_watchliststatus"] = new OptionSetValue(Choices.Value(Choices.WatchlistStatus, result.Status));
        update["ta_watchlisthits"] = Hits.Write(result, entries.Count);
        update["ta_watchlistcheckedat"] = DateTime.UtcNow;
        if (result.Fingerprint != beforeFingerprint)
        {
            update["ta_watchlistdecision"] = null;
            update["ta_watchlistreason"] = null;
            update["ta_watchlistdecidedby"] = null;
            update["ta_watchlistdecidedat"] = null;
        }

        service.Update(update);

        // The log row sits on the case file the resume came from (the Activity log is parental to a requisition).
        var requisition = resume.GetAttributeValue<EntityReference>("ta_requisition");
        var application = resume.GetAttributeValue<EntityReference>("ta_application");
        if (requisition is not null && result.Status != Watchlist.Status.Clear && (before != result.Status || result.Fingerprint != beforeFingerprint))
        {
            Log.Write(
                service, requisition.Id, application?.Id, "Watchlist", "WatchlistCheck", before, result.Status, null, "Kernel",
                $"{result.Hits.Count} watchlist {(result.Hits.Count == 1 ? "entry" : "entries")} found in the resume; a person reviews it.",
                correlationId ?? candidate.GetAttributeValue<string>("ta_correlationid"));
        }

        return result.Status;
    }

    public static string Decide(IOrganizationService service, Guid candidateId, string decision, string? reason, Guid? actorId, string source, string? correlationId)
    {
        var candidate = service.Retrieve("ta_candidate", candidateId, new ColumnSet(CandidateColumns));
        var status = Label(candidate, "ta_watchliststatus", Choices.WatchlistStatus);
        try
        {
            Watchlist.CheckDecision(status, decision, reason, actorId.HasValue);
        }
        catch (TransitionNotAllowedException ex)
        {
            throw new InvalidPluginExecutionException(ex.Message, ex);
        }

        var before = Label(candidate, "ta_watchlistdecision", Choices.WatchlistDecision);
        var update = new Entity("ta_candidate", candidateId);
        update["ta_watchlistdecision"] = new OptionSetValue(Choices.Value(Choices.WatchlistDecision, decision));
        update["ta_watchlistreason"] = string.IsNullOrWhiteSpace(reason) ? null : reason!.Trim();
        update["ta_watchlistdecidedby"] = new EntityReference("systemuser", actorId!.Value);
        update["ta_watchlistdecidedat"] = DateTime.UtcNow;
        service.Update(update);

        var resume = NewestRedactedResume(service, candidateId);
        if (resume?.GetAttributeValue<EntityReference>("ta_requisition") is { } requisition)
        {
            Log.Write(
                service, requisition.Id, resume.GetAttributeValue<EntityReference>("ta_application")?.Id, "Decision", "WatchlistDecision", before ?? status, decision,
                actorId, source, reason, correlationId ?? candidate.GetAttributeValue<string>("ta_correlationid"));
        }

        return status!;
    }

    /// <summary>The candidate's watchlist status and decision, read before a move to Interview.</summary>
    public static (string? Status, string? Decision) ReadForApplication(IOrganizationService service, Guid applicationId)
    {
        var candidateId = CandidateOf(service, applicationId);
        if (candidateId is null)
        {
            return (null, null);
        }

        var candidate = service.Retrieve("ta_candidate", candidateId.Value, new ColumnSet("ta_watchliststatus", "ta_watchlistdecision"));
        return (Label(candidate, "ta_watchliststatus", Choices.WatchlistStatus), Label(candidate, "ta_watchlistdecision", Choices.WatchlistDecision));
    }

    public static Guid? CandidateOf(IOrganizationService service, Guid applicationId) =>
        service.Retrieve("ta_application", applicationId, new ColumnSet("ta_candidate")).GetAttributeValue<EntityReference>("ta_candidate")?.Id;

    public static IEnumerable<Entity> All(IOrganizationService service, QueryExpression query)
    {
        query.PageInfo = new PagingInfo { Count = 5000, PageNumber = 1 };
        while (true)
        {
            var page = service.RetrieveMultiple(query);
            foreach (var e in page.Entities)
            {
                yield return e;
            }

            if (!page.MoreRecords)
            {
                yield break;
            }

            query.PageInfo.PageNumber++;
            query.PageInfo.PagingCookie = page.PagingCookie;
        }
    }

    /// <summary>The newest resume with redacted text on any of the candidate's applications.</summary>
    private static Entity? NewestRedactedResume(IOrganizationService service, Guid candidateId)
    {
        var query = new QueryExpression("ta_resume") { ColumnSet = new ColumnSet("ta_redactedtext", "ta_requisition", "ta_application"), TopCount = 1 };
        query.Criteria.AddCondition("ta_redactedtext", ConditionOperator.NotNull);
        var application = query.AddLink("ta_application", "ta_application", "ta_applicationid");
        application.LinkCriteria.AddCondition("ta_candidate", ConditionOperator.Equal, candidateId);
        query.AddOrder("createdon", OrderType.Descending);
        return service.RetrieveMultiple(query).Entities.FirstOrDefault();
    }

    private static string? Label(Entity row, string column, IReadOnlyList<string> choice) =>
        row.GetAttributeValue<OptionSetValue>(column) is { } v ? Choices.Label(choice, v.Value) : null;

    /// <summary>The Watchlist hits column: {"entries": n, "hits": [...]}, read by the app.</summary>
    private static class Hits
    {
        public static string Write(WatchlistResult result, int entries)
        {
            var doc = new Doc
            {
                Entries = entries,
                Hits = result.Hits.Select(h => new Hit
                {
                    EntryId = h.Entry.Id,
                    List = h.Entry.List,
                    Entry = h.Entry.Name,
                    Matched = h.Matched,
                    Strength = h.Strength,
                    Line = h.Line,
                    Colour = h.Entry.Colour,
                    Dnh = h.Entry.DnhStatus,
                }).ToList(),
            };
            var serializer = new DataContractJsonSerializer(typeof(Doc));
            using var stream = new MemoryStream();
            serializer.WriteObject(stream, doc);
            var json = Encoding.UTF8.GetString(stream.ToArray());
            // The column holds 10000 characters: drop the last hits rather than write broken JSON.
            while (json.Length > 10000 && doc.Hits.Count > 1)
            {
                doc.Hits.RemoveAt(doc.Hits.Count - 1);
                using var again = new MemoryStream();
                serializer.WriteObject(again, doc);
                json = Encoding.UTF8.GetString(again.ToArray());
            }

            return json;
        }

        public static WatchlistResult Read(string? json)
        {
            if (string.IsNullOrWhiteSpace(json))
            {
                return new WatchlistResult(Watchlist.Status.Clear, Array.Empty<WatchlistHit>());
            }

            try
            {
                using var stream = new MemoryStream(Encoding.UTF8.GetBytes(json));
                var doc = (Doc?)new DataContractJsonSerializer(typeof(Doc)).ReadObject(stream);
                var hits = (doc?.Hits ?? new List<Hit>())
                    .Select(h => new WatchlistHit(new WatchlistEntry(h.EntryId ?? string.Empty, h.List ?? string.Empty, h.Entry ?? string.Empty), h.Matched ?? string.Empty, h.Strength ?? string.Empty, h.Line ?? string.Empty))
                    .ToList();
                return new WatchlistResult(Watchlist.Status.Clear, hits);
            }
            catch (SerializationException)
            {
                return new WatchlistResult(Watchlist.Status.Clear, Array.Empty<WatchlistHit>());
            }
        }
    }

    [DataContract]
    private sealed class Doc
    {
        [DataMember(Name = "entries", Order = 1)]
        public int Entries { get; set; }

        [DataMember(Name = "hits", Order = 2)]
        public List<Hit> Hits { get; set; } = new();
    }

    [DataContract]
    private sealed class Hit
    {
        [DataMember(Name = "entryId", Order = 1)]
        public string? EntryId { get; set; }

        [DataMember(Name = "list", Order = 2)]
        public string? List { get; set; }

        [DataMember(Name = "entry", Order = 3)]
        public string? Entry { get; set; }

        [DataMember(Name = "matched", Order = 4)]
        public string? Matched { get; set; }

        [DataMember(Name = "strength", Order = 5)]
        public string? Strength { get; set; }

        [DataMember(Name = "line", Order = 6)]
        public string? Line { get; set; }

        [DataMember(Name = "colour", Order = 7)]
        public string? Colour { get; set; }

        [DataMember(Name = "dnh", Order = 8)]
        public string? Dnh { get; set; }
    }
}
