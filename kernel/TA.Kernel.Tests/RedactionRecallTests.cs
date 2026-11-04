using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

/// <summary>
/// Recall test against the synthetic manifest: every planted personal value must be absent from the redacted text.
/// Yields no cases when evals/synthetic/output has not been generated (run `make synth`).
/// </summary>
public class RedactionRecallTests
{
    public static IEnumerable<object[]> Resumes()
    {
        var root = FindRepoRoot();
        if (root is null)
        {
            yield break;
        }

        var manifestPath = Path.Combine(root, "evals", "synthetic", "output", "manifest.json");
        if (!File.Exists(manifestPath))
        {
            yield break;
        }

        using var doc = JsonDocument.Parse(File.ReadAllText(manifestPath));
        foreach (var resume in doc.RootElement.GetProperty("resumes").EnumerateArray())
        {
            var file = Path.Combine(root, resume.GetProperty("text_file").GetString()!);
            var planted = new List<string>();
            foreach (var value in resume.GetProperty("planted_pii").EnumerateObject())
            {
                planted.Add(value.Value.GetString()!);
            }

            yield return new object[] { resume.GetProperty("candidate_code").GetString()!, file, planted.ToArray() };
        }
    }

    [Theory]
    [MemberData(nameof(Resumes))]
    public void Every_planted_value_is_removed(string candidateCode, string textFile, string[] planted)
    {
        var redacted = Redactor.Redact(File.ReadAllText(textFile)).RedactedText;
        foreach (var value in planted)
        {
            Assert.False(redacted.Contains(value, System.StringComparison.OrdinalIgnoreCase), $"{candidateCode}: '{value}' survived redaction");
        }
    }

    private static string? FindRepoRoot()
    {
        var dir = new DirectoryInfo(Directory.GetCurrentDirectory());
        while (dir is not null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "CLAUDE.md")))
            {
                return dir.FullName;
            }

            dir = dir.Parent;
        }

        return null;
    }
}
