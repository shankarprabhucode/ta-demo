using System.Collections.Generic;
using TA.Kernel;
using Xunit;

namespace TA.Kernel.Tests;

public class ScreeningFormTests
{
    private static ScreeningQuestion Q(string id, string type, bool required = true, string? choices = null) =>
        new(id, $"Question {id}", type, ScreeningForm.ParseChoices(choices), required);

    private static Dictionary<string, string?> A(params (string Id, string? Answer)[] answers)
    {
        var map = new Dictionary<string, string?>();
        foreach (var (id, answer) in answers)
        {
            map[id] = answer;
        }

        return map;
    }

    [Fact]
    public void A_complete_form_has_no_problems()
    {
        var questions = new[]
        {
            Q("q1", ScreeningForm.AnswerTypes.Text),
            Q("q2", ScreeningForm.AnswerTypes.Number),
            Q("q3", ScreeningForm.AnswerTypes.YesNo),
            Q("q4", ScreeningForm.AnswerTypes.Date),
            Q("q5", ScreeningForm.AnswerTypes.Choice, choices: "Office; Hybrid; Remote"),
        };
        var answers = A(("q1", "Pune"), ("q2", "60"), ("q3", "Yes"), ("q4", "2027-01-15"), ("q5", "hybrid"));

        Assert.Empty(ScreeningForm.Problems(questions, answers));
        ScreeningForm.CheckAnswers(questions, answers);
    }

    [Fact]
    public void A_required_question_needs_an_answer_and_an_optional_one_does_not()
    {
        var questions = new[] { Q("q1", ScreeningForm.AnswerTypes.Text), Q("q2", ScreeningForm.AnswerTypes.Text, required: false) };

        var problems = ScreeningForm.Problems(questions, A(("q1", "  ")));

        Assert.Equal(new[] { "Answer \"Question q1\"." }, problems);
    }

    [Theory]
    [InlineData(ScreeningForm.AnswerTypes.Number, "sixty")]
    [InlineData(ScreeningForm.AnswerTypes.Number, "-5")]
    [InlineData(ScreeningForm.AnswerTypes.YesNo, "Maybe")]
    [InlineData(ScreeningForm.AnswerTypes.Date, "15/01/2027")]
    [InlineData(ScreeningForm.AnswerTypes.Date, "2027-02-30")]
    [InlineData(ScreeningForm.AnswerTypes.Choice, "Moon")]
    public void An_answer_of_the_wrong_kind_is_refused_even_when_optional(string type, string answer)
    {
        var questions = new[] { Q("q1", type, required: false, choices: "Office; Hybrid") };

        Assert.Single(ScreeningForm.Problems(questions, A(("q1", answer))));
    }

    [Theory]
    [InlineData("12.5")]
    [InlineData("0")]
    [InlineData(" 90 ")]
    public void Numbers_are_plain_and_not_negative(string answer)
    {
        Assert.Empty(ScreeningForm.Problems(new[] { Q("q1", ScreeningForm.AnswerTypes.Number) }, A(("q1", answer))));
    }

    [Fact]
    public void Yes_and_no_ignore_case()
    {
        var questions = new[] { Q("q1", ScreeningForm.AnswerTypes.YesNo) };
        Assert.Empty(ScreeningForm.Problems(questions, A(("q1", "no"))));
        Assert.Empty(ScreeningForm.Problems(questions, A(("q1", "YES"))));
    }

    [Fact]
    public void A_choice_question_with_no_choices_takes_any_answer()
    {
        Assert.Empty(ScreeningForm.Problems(new[] { Q("q1", ScreeningForm.AnswerTypes.Choice) }, A(("q1", "Anything"))));
    }

    [Fact]
    public void An_unknown_answer_type_is_treated_as_text()
    {
        Assert.Empty(ScreeningForm.Problems(new[] { Q("q1", "Essay") }, A(("q1", "Some words"))));
    }

    [Fact]
    public void Every_problem_is_listed_and_the_check_names_them()
    {
        var questions = new[] { Q("q1", ScreeningForm.AnswerTypes.Text), Q("q2", ScreeningForm.AnswerTypes.Number) };

        var ex = Assert.Throws<TransitionNotAllowedException>(() => ScreeningForm.CheckAnswers(questions, A(("q2", "lots"))));

        Assert.Contains("Question q1", ex.Message);
        Assert.Contains("Question q2", ex.Message);
    }

    [Fact]
    public void An_answer_is_capped_at_the_column_length()
    {
        var questions = new[] { Q("q1", ScreeningForm.AnswerTypes.Text) };
        Assert.Single(ScreeningForm.Problems(questions, A(("q1", new string('x', ScreeningForm.MaxAnswerLength + 1)))));
    }

    [Theory]
    [InlineData("Office; Hybrid; Remote", new[] { "Office", "Hybrid", "Remote" })]
    [InlineData("Office\nHybrid\r\n Remote ;", new[] { "Office", "Hybrid", "Remote" })]
    [InlineData("A;a; ", new[] { "A" })]
    [InlineData(null, new string[0])]
    public void Choices_split_on_semicolons_and_lines(string? text, string[] expected)
    {
        Assert.Equal(expected, ScreeningForm.ParseChoices(text));
    }

    [Theory]
    [InlineData("Interview", false)]
    [InlineData("Recruiter screen", true)]
    [InlineData("", false)]
    public void Only_a_recruiter_screen_round_needs_the_form(string roundType, bool expected)
    {
        Assert.Equal(expected, ScreeningForm.NeedsForm(roundType));
    }
}
