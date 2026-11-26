using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace TA.Kernel;

/// <summary>One question on a recruiter screening form (ADR 0014): what is asked, the kind of answer and whether it is required.</summary>
public sealed class ScreeningQuestion
{
    public ScreeningQuestion(string id, string text, string answerType, IReadOnlyList<string>? choices = null, bool required = false)
    {
        Id = id;
        Text = text;
        AnswerType = answerType;
        Choices = choices ?? Array.Empty<string>();
        Required = required;
    }

    public string Id { get; }

    public string Text { get; }

    public string AnswerType { get; }

    public IReadOnlyList<string> Choices { get; }

    public bool Required { get; }
}

/// <summary>
/// The recruiter screening form (ADR 0014). Answers are facts the recruiter records on the call, never scores: this
/// only checks that every required question is answered and that each answer is of its question's kind. Nothing here
/// sorts, ranks or compares candidates by an answer.
/// </summary>
public static class ScreeningForm
{
    /// <summary>The length of the Answer column on Screening answer.</summary>
    public const int MaxAnswerLength = 2000;

    /// <summary>The round type whose interviews carry the form (choice "Round type").</summary>
    public const string RecruiterScreen = "Recruiter screen";

    /// <summary>Labels of the choice "Answer type", in its order.</summary>
    public static class AnswerTypes
    {
        public const string Text = "Text";
        public const string Number = "Number";
        public const string YesNo = "Yes or no";
        public const string Date = "Date";
        public const string Choice = "Choice";
    }

    /// <summary>The choice "Answer type", in its order (provision/dv.py).</summary>
    public static readonly IReadOnlyList<string> AnswerTypeList = new[] { AnswerTypes.Text, AnswerTypes.Number, AnswerTypes.YesNo, AnswerTypes.Date, AnswerTypes.Choice };

    /// <summary>The choice "Round type", in its order: what an interview level is for.</summary>
    public static readonly IReadOnlyList<string> RoundTypes = new[] { "Interview", RecruiterScreen };

    public static bool NeedsForm(string? roundType) => roundType == RecruiterScreen;

    /// <summary>A question's choices, written one per ";" or line; blanks and repeats (ignoring case) dropped.</summary>
    public static IReadOnlyList<string> ParseChoices(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return Array.Empty<string>();
        }

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return text!.Split(new[] { ';', '\n', '\r' }, StringSplitOptions.RemoveEmptyEntries)
            .Select(c => c.Trim())
            .Where(c => c.Length > 0 && seen.Add(c))
            .ToList();
    }

    /// <summary>What is wrong with the answers, one sentence per question, in question order; empty when the form is complete.</summary>
    public static IReadOnlyList<string> Problems(IEnumerable<ScreeningQuestion> questions, IReadOnlyDictionary<string, string?> answers)
    {
        var problems = new List<string>();
        foreach (var q in questions)
        {
            answers.TryGetValue(q.Id, out var raw);
            var answer = raw?.Trim() ?? string.Empty;
            if (answer.Length == 0)
            {
                if (q.Required)
                {
                    problems.Add($"Answer \"{q.Text}\".");
                }

                continue;
            }

            var problem = Check(q, answer);
            if (problem is not null)
            {
                problems.Add($"\"{q.Text}\": {problem}");
            }
        }

        return problems;
    }

    /// <summary>Refuses the submit of a recruiter screen while any answer is missing or of the wrong kind.</summary>
    public static void CheckAnswers(IEnumerable<ScreeningQuestion> questions, IReadOnlyDictionary<string, string?> answers)
    {
        var problems = Problems(questions, answers);
        if (problems.Count > 0)
        {
            throw new TransitionNotAllowedException("The screening form is not complete. " + string.Join(" ", problems));
        }
    }

    private static string? Check(ScreeningQuestion q, string answer)
    {
        if (answer.Length > MaxAnswerLength)
        {
            return $"keep the answer under {MaxAnswerLength} characters.";
        }

        switch (q.AnswerType)
        {
            case AnswerTypes.Number:
                return decimal.TryParse(answer, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out _)
                    ? null
                    : "give a number, such as 60 or 12.5.";
            case AnswerTypes.YesNo:
                return answer.Equals("Yes", StringComparison.OrdinalIgnoreCase) || answer.Equals("No", StringComparison.OrdinalIgnoreCase)
                    ? null
                    : "answer Yes or No.";
            case AnswerTypes.Date:
                return DateTime.TryParseExact(answer, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _)
                    ? null
                    : "give a date as YYYY-MM-DD.";
            case AnswerTypes.Choice:
                return q.Choices.Count == 0 || q.Choices.Any(c => c.Equals(answer, StringComparison.OrdinalIgnoreCase))
                    ? null
                    : "pick one of " + string.Join(", ", q.Choices) + ".";
            default:
                return null;
        }
    }
}
