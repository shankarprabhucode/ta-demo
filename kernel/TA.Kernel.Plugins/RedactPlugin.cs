using System;
using System.Linq;
using System.Text;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TA.Kernel.Plugins;

/// <summary>
/// Custom API ta_Redact. Input: ResumeId. Reads Parsed text, writes Redacted text, Redaction map, Parse status,
/// Redaction version, then checks the resume's candidate against the watchlists (ADR 0012, 0013). Output: ParseStatus,
/// PlaceholderCount.
/// </summary>
public sealed class RedactPlugin : IPlugin
{
    public void Execute(IServiceProvider serviceProvider)
    {
        var context = (IPluginExecutionContext)serviceProvider.GetService(typeof(IPluginExecutionContext));
        var factory = (IOrganizationServiceFactory)serviceProvider.GetService(typeof(IOrganizationServiceFactory));
        var service = factory.CreateOrganizationService(null);

        var resumeId = Guid.Parse((string)context.InputParameters["ResumeId"]);
        var resume = service.Retrieve("ta_resume", resumeId, new ColumnSet("ta_parsedtext", "ta_application", "ta_correlationid"));
        var parsed = resume.GetAttributeValue<string>("ta_parsedtext");

        var update = new Entity("ta_resume", resumeId);
        update["ta_redactionversion"] = KernelVersion.Value;

        if (string.IsNullOrWhiteSpace(parsed))
        {
            update["ta_parsestatus"] = new OptionSetValue(Choices.Value(Choices.ParseStatus, "Failed"));
            update["ta_parseerror"] = "No text came back from document recognition.";
            // Matching reads any resume with redacted text; text from an earlier file must not stand in for this one.
            update["ta_redactedtext"] = null;
            update["ta_redactionmap"] = null;
            service.Update(update);
            context.OutputParameters["ParseStatus"] = "Failed";
            context.OutputParameters["PlaceholderCount"] = 0;
            return;
        }

        var result = Redactor.Redact(parsed);
        update["ta_redactedtext"] = result.RedactedText;
        update["ta_redactionmap"] = ToJson(result.Map);
        update["ta_parsestatus"] = new OptionSetValue(Choices.Value(Choices.ParseStatus, "Parsed"));
        update["ta_parseerror"] = null;
        service.Update(update);

        if (resume.GetAttributeValue<EntityReference>("ta_application") is { } application)
        {
            if (WatchlistCheck.CandidateOf(service, application.Id) is { } candidate)
            {
                WatchlistCheck.Run(service, candidate, WatchlistCheck.Entries(service), resume.GetAttributeValue<string>("ta_correlationid"));
            }
        }

        context.OutputParameters["ParseStatus"] = "Parsed";
        context.OutputParameters["PlaceholderCount"] = result.Map.Count;
    }

    private static string ToJson(System.Collections.Generic.IReadOnlyDictionary<string, string> map)
    {
        var sb = new StringBuilder("{");
        sb.Append(string.Join(",", map.Select(kv => $"\"{Escape(kv.Key)}\":\"{Escape(kv.Value)}\"")));
        return sb.Append('}').ToString();
    }

    private static string Escape(string s)
    {
        var sb = new StringBuilder(s.Length);
        foreach (var c in s)
        {
            switch (c)
            {
                case '\\': sb.Append("\\\\"); break;
                case '"': sb.Append("\\\""); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ')
                    {
                        sb.Append("\\u").Append(((int)c).ToString("x4", System.Globalization.CultureInfo.InvariantCulture));
                    }
                    else
                    {
                        sb.Append(c);
                    }

                    break;
            }
        }

        return sb.ToString();
    }
}
