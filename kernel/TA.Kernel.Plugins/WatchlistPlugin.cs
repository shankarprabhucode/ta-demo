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
/// Custom API ta_CheckWatchlist (ADR 0012). Inputs: ApplicationId, Decision, Reason, ActorId, Source, CorrelationId,
/// all optional.
/// - ApplicationId alone: checks that application's newest redacted resume against every Watchlist entry.
/// - Nothing: checks every application with a redacted resume (after a watchlist upload).
/// - ApplicationId and Decision ("Cleared" | "Confirmed"): records a person's decision on the hit, with an Activity log row.
/// ta_Redact also runs the check after each resume it redacts. Outputs: Status (the application's watchlist status),
/// Checked (applications checked).
/// </summary>
public sealed class WatchlistPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var application = Optional(context, "ApplicationId");
        var decision = Optional(context, "Decision");
        var correlationId = Optional(context, "CorrelationId");

        if (decision is not null)
        {
            if (application is null)
            {
                throw new InvalidPluginExecutionException("ta_CheckWatchlist: a decision needs the ApplicationId.");
            }

            var actor = Optional(context, "ActorId");
            context.OutputParameters["Status"] = WatchlistCheck.Decide(
                service, Guid.Parse(application), decision, Optional(context, "Reason"), actor is null ? null : Guid.Parse(actor), Optional(context, "Source") ?? "App", correlationId);
            context.OutputParameters["Checked"] = 0;
            return;
        }

        var entries = WatchlistCheck.Entries(service);
        if (application is not null)
        {
            context.OutputParameters["Status"] = WatchlistCheck.Run(service, Guid.Parse(application), entries, correlationId) ?? string.Empty;
            context.OutputParameters["Checked"] = 1;
            return;
        }

        var query = new QueryExpression("ta_application") { ColumnSet = new ColumnSet(false) };
        query.Criteria.AddCondition("ta_currentresume", ConditionOperator.NotNull);
        var checkedCount = 0;
        foreach (var row in WatchlistCheck.All(service, query))
        {
            if (WatchlistCheck.Run(service, row.Id, entries, correlationId) is not null)
            {
                checkedCount++;
            }
        }

        context.OutputParameters["Status"] = string.Empty;
        context.OutputParameters["Checked"] = checkedCount;
    }

    private static string? Optional(IPluginExecutionContext context, string name) =>
        context.InputParameters.Contains(name) && context.InputParameters[name] is string s && !string.IsNullOrWhiteSpace(s) ? s : null;
}

/// <summary>The watchlist check and decision over Dataverse; the rules are in <see cref="Watchlist"/>.</summary>
internal static class WatchlistCheck
{
    private static readonly string[] ApplicationColumns =
    {
        "ta_requisition", "ta_watchliststatus", "ta_watchlisthits", "ta_watchlistdecision", "ta_correlationid",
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
    /// Checks one application's newest redacted resume and records the result. A recruiter's decision stands while the
    /// same entries are hit; a different set clears it. Returns the status, or null when there is no redacted resume.
    /// </summary>
    public static string? Run(IOrganizationService service, Guid applicationId, IReadOnlyList<WatchlistEntry> entries, string? correlationId)
    {
        var resume = NewestRedactedResume(service, applicationId);
        if (resume is null)
        {
            return null;
        }

        var application = service.Retrieve("ta_application", applicationId, new ColumnSet(ApplicationColumns));
        var before = Label(application, "ta_watchliststatus", Choices.WatchlistStatus);
        var beforeFingerprint = Hits.Read(application.GetAttributeValue<string>("ta_watchlisthits")).Fingerprint;

        var result = Watchlist.Check(resume.GetAttributeValue<string>("ta_redactedtext") ?? string.Empty, entries);
        var update = new Entity("ta_application", applicationId);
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

        var requisition = application.GetAttributeValue<EntityReference>("ta_requisition");
        if (requisition is not null && result.Status != Watchlist.Status.Clear && (before != result.Status || result.Fingerprint != beforeFingerprint))
        {
            Log.Write(
                service, requisition.Id, applicationId, "Watchlist", "WatchlistCheck", before, result.Status, null, "Kernel",
                $"{result.Hits.Count} watchlist {(result.Hits.Count == 1 ? "entry" : "entries")} found in the resume; a person reviews it.",
                correlationId ?? application.GetAttributeValue<string>("ta_correlationid"));
        }

        return result.Status;
    }

    public static string Decide(IOrganizationService service, Guid applicationId, string decision, string? reason, Guid? actorId, string source, string? correlationId)
    {
        var application = service.Retrieve("ta_application", applicationId, new ColumnSet(ApplicationColumns));
        var status = Label(application, "ta_watchliststatus", Choices.WatchlistStatus);
        try
        {
            Watchlist.CheckDecision(status, decision, reason, actorId.HasValue);
        }
        catch (TransitionNotAllowedException ex)
        {
            throw new InvalidPluginExecutionException(ex.Message, ex);
        }

        var before = Label(application, "ta_watchlistdecision", Choices.WatchlistDecision);
        var update = new Entity("ta_application", applicationId);
        update["ta_watchlistdecision"] = new OptionSetValue(Choices.Value(Choices.WatchlistDecision, decision));
        update["ta_watchlistreason"] = string.IsNullOrWhiteSpace(reason) ? null : reason!.Trim();
        update["ta_watchlistdecidedby"] = new EntityReference("systemuser", actorId!.Value);
        update["ta_watchlistdecidedat"] = DateTime.UtcNow;
        service.Update(update);

        var requisition = application.GetAttributeValue<EntityReference>("ta_requisition");
        Log.Write(
            service, requisition.Id, applicationId, "Decision", "WatchlistDecision", before ?? status, decision, actorId, source, reason,
            correlationId ?? application.GetAttributeValue<string>("ta_correlationid"));
        return status!;
    }

    public static (string? Status, string? Decision) Read(IOrganizationService service, Guid applicationId)
    {
        var application = service.Retrieve("ta_application", applicationId, new ColumnSet("ta_watchliststatus", "ta_watchlistdecision"));
        return (Label(application, "ta_watchliststatus", Choices.WatchlistStatus), Label(application, "ta_watchlistdecision", Choices.WatchlistDecision));
    }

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

    private static Entity? NewestRedactedResume(IOrganizationService service, Guid applicationId)
    {
        var query = new QueryExpression("ta_resume") { ColumnSet = new ColumnSet("ta_redactedtext"), TopCount = 1 };
        query.Criteria.AddCondition("ta_application", ConditionOperator.Equal, applicationId);
        query.Criteria.AddCondition("ta_redactedtext", ConditionOperator.NotNull);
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
