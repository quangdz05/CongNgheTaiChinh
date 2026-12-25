using System.Text.Json;
using FraudDetectionService.Application;
using FraudDetectionService.Application.Features.Rules.Queries;
using FraudDetectionService.Domain;
using Xunit;

namespace FraudDetectionService.Tests;

/// <summary>Hiệu quả từng luật: precision theo kết luận cảnh báo, khoảng tin cậy Wilson, số vụ chỉ luật đó bắt được.</summary>
public sealed class RuleEffectivenessTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-01T00:00:00Z");

    private static RiskFinding F(string code, string action = "REVIEW", string source = "rule") => new(code, "card", code + " title", "evidence", source, action);

    private static LabelledEvaluation E(string decision, string? status, string? resolution, params RiskFinding[] findings) =>
        new(Guid.NewGuid(), Now.AddDays(-1), decision, EvaluationModes.RulesOnly, JsonSerializer.Serialize(findings, DetectionService.Json), status, resolution);

    [Fact]
    public void WilsonIntervalMatchesReferenceValues()
    {
        var (low, high) = RuleEffectiveness.Wilson(4, 5);
        Assert.Equal(.3755, low, 3);
        Assert.Equal(.9638, high, 3);
        Assert.Equal((0d, 0d), RuleEffectiveness.Wilson(0, 0));
        var (zeroLow, zeroHigh) = RuleEffectiveness.Wilson(0, 10);
        Assert.Equal(0, zeroLow, 6);
        Assert.Equal(.2775, zeroHigh, 3);
    }

    [Theory]
    [InlineData(29, 5, .9, .99, "InsufficientData")]
    [InlineData(30, 5, .01, .09, "LowPrecision")]
    [InlineData(30, 0, .35, .7, "Effective")]
    [InlineData(30, 0, .1, .4, "NoUniqueCatch")]
    [InlineData(30, 2, .1, .4, "Inconclusive")]
    public void AssessmentUsesSampleSizeAndConfidenceBounds(int concluded, int sole, double low, double high, string expected) =>
        Assert.Equal(expected, RuleEffectiveness.Assess(concluded, sole, low, high));

    [Fact]
    public void BuildCountsLabelsPrecisionAndSoleCatchesPerRule()
    {
        var rows = new[]
        {
            E("REVIEW", "Closed", "Fraud", F("CARD_TESTING")),
            E("REVIEW", "Closed", "Fraud", F("CARD_TESTING"), F("CNP_NO_3DS"), F("LIMITED_HISTORY", "INFORMATION", "data")),
            E("REVIEW", "Closed", "Legitimate", F("CNP_NO_3DS")),
            E("REVIEW", "Closed", "Unknown", F("CNP_NO_3DS")),
            E("REVIEW", "Closed", "Disputed", F("CNP_NO_3DS")),
            E("REVIEW", "InProgress", "Unknown", F("CARD_TESTING")),
            // Gian lận lọt (ALLOW, phát hiện nhờ báo cáo): dấu hiệu chỉ theo dõi và điểm AI shadow.
            E("ALLOW", "Closed", "Fraud", F("GEO_MISMATCH", "OBSERVE"), F("MODEL_SIGNAL", "OBSERVE", "model")),
            E("ALLOW", null, null, F("GEO_MISMATCH", "OBSERVE")),
            E("ALLOW", null, null),
        };
        var report = RuleEffectiveness.Build(rows, 90, Now);

        Assert.Equal((9, 6, 3, 1, 1, 2), (report.Evaluations, report.ReviewDecisions, report.ConfirmedFraud, report.MissedFraud, report.ConcludedLegitimate, report.Unclear));
        Assert.Equal(["CNP_NO_3DS", "CARD_TESTING", "GEO_MISMATCH", "MODEL_SIGNAL"], report.Rules.Select(r => r.Code));
        Assert.DoesNotContain(report.Rules, r => r.Code == "LIMITED_HISTORY");

        var testing = report.Rules[1];
        Assert.Equal((3, 2, 0, 0, 1, 1), (testing.ReviewTriggers, testing.Fraud, testing.Legitimate, testing.Unclear, testing.Open, testing.SoleCatches));
        Assert.Equal(1d, testing.Precision);
        Assert.Equal(2d / 3, testing.FraudShare!.Value, 6);
        Assert.Equal(3d / 9, testing.TriggerRate, 6);
        Assert.Equal("InsufficientData", testing.Assessment);

        var cnp = report.Rules[0];
        Assert.Equal((4, 1, 1, 2, 0), (cnp.ReviewTriggers, cnp.Fraud, cnp.Legitimate, cnp.Unclear, cnp.SoleCatches));
        Assert.Equal(.5, cnp.Precision);

        var geo = report.Rules[2];
        Assert.Equal((0, 2, 1), (geo.ReviewTriggers, geo.ObserveTriggers, geo.ObservedFraud));
        Assert.Null(geo.Precision);
        Assert.Equal("model", report.Rules[3].Source);
    }

    [Fact]
    public void EnoughLowPrecisionSamplesFlagRuleForReview()
    {
        var rows = Enumerable.Range(0, 60).Select(i => E("REVIEW", "Closed", i == 0 ? "Fraud" : "Legitimate", F("BUSINESS_LIMIT"), F("CARD_TESTING"))).ToList();
        var row = RuleEffectiveness.Build(rows, 0, Now).Rules.Single(r => r.Code == "BUSINESS_LIMIT");
        Assert.Equal((1, 59, 0), (row.Fraud, row.Legitimate, row.SoleCatches));
        Assert.True(row.PrecisionHigh < RuleEffectiveness.LowPrecisionCeiling);
        Assert.Equal("LowPrecision", row.Assessment);
    }
}
