using System;
using Microsoft.Xrm.Sdk;

namespace TA.Kernel.Plugins;

/// <summary>Writes Activity log rows. Identifiers and versions only, never text from a resume or JD.</summary>
internal static class Log
{
    public static Guid Write(
        IOrganizationService service,
        Guid requisitionId,
        Guid? applicationId,
        string kind,
        string action,
        string? fromValue,
        string? toValue,
        Guid? actorId,
        string source,
        string? comment,
        string? correlationId,
        string? artifact = null,
        Guid? artifactId = null,
        int? artifactVersion = null)
    {
        var row = new Entity("ta_activitylog");
        row["ta_name"] = $"{action} at {DateTime.UtcNow:u}";
        row["ta_requisition"] = new EntityReference("ta_requisition", requisitionId);
        if (applicationId.HasValue)
        {
            row["ta_application"] = new EntityReference("ta_application", applicationId.Value);
        }

        row["ta_kind"] = new OptionSetValue(Choices.Value(Choices.LogKind, kind));
        row["ta_action"] = action;
        row["ta_fromvalue"] = fromValue;
        row["ta_tovalue"] = toValue;
        if (actorId.HasValue)
        {
            row["ta_actor"] = new EntityReference("systemuser", actorId.Value);
        }

        row["ta_source"] = new OptionSetValue(Choices.Value(Choices.ActionSource, source));
        row["ta_comment"] = comment;
        row["ta_occurredat"] = DateTime.UtcNow;
        row["ta_correlationid"] = correlationId;
        if (artifact is not null)
        {
            row["ta_artifact"] = artifact;
        }

        if (artifactId.HasValue)
        {
            row["ta_artifactid"] = artifactId.Value.ToString();
        }

        if (artifactVersion.HasValue)
        {
            row["ta_artifactversion"] = artifactVersion.Value;
        }

        return service.Create(row);
    }
}
