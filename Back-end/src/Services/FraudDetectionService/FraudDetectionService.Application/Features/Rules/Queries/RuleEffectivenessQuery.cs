using System.Text.Json;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;

namespace FraudDetectionService.Application.Features.Rules.Queries;

/// <summary>Hiệu quả từng luật trong <paramref name="Days"/> ngày gần nhất theo thời điểm giao dịch (0 = toàn bộ).</summary>
public record RuleEffectivenessQuery(int Days = RuleEffectiveness.DefaultDays);

public sealed record RuleEffectivenessRow(
    string Code, string Title, string Group, string Source,
    int ReviewTriggers, int ObserveTriggers, double TriggerRate,
    int Fraud, int Legitimate, int Unclear, int Open,
    double? Precision, double? PrecisionLow, double? PrecisionHigh,
    int SoleCatches, double? FraudShare, int ObservedFraud, string Assessment);

public sealed record RuleEffectivenessReport(
    int Days, DateTimeOffset GeneratedAt, int MinConcluded,
    int Evaluations, int ReviewDecisions, int ConfirmedFraud, int MissedFraud, int ConcludedLegitimate, int Unclear,
    IReadOnlyList<RuleEffectivenessRow> Rules);

/// <summary>
/// Đo luật bằng kết luận của cảnh báo đã đóng (áp dụng cho cả case). Precision = gian lận / (gian lận + hợp lệ);
/// "Chưa rõ"/"Mâu thuẫn" đếm riêng, không tính vào precision. Khoảng tin cậy Wilson 95% để không kết luận từ vài mẫu.
/// Chỉ để đo và hỗ trợ quyết định sửa luật; không tự sửa luật và không đưa nhãn vào huấn luyện.
/// </summary>
public static class RuleEffectiveness
{
    public const int DefaultDays = 90;
    public const int MaxDays = 3650;
    /// <summary>Số cảnh báo đã có kết luận gian lận/hợp lệ tối thiểu trước khi đánh giá một luật.</summary>
    public const int MinConcluded = 30;
    /// <summary>Cận trên khoảng tin cậy dưới mức này: kể cả ước lượng lạc quan, luật vẫn báo nhầm phần lớn.</summary>
    public const double LowPrecisionCeiling = .10;
    /// <summary>Cận dưới khoảng tin cậy từ mức này: luật đáng tin ngay cả với ước lượng thận trọng.</summary>
    public const double EffectiveFloor = .30;
    private static readonly string[] MeasuredSources = ["rule", "watchlist", "model"];

    public static RuleEffectivenessReport Build(IReadOnlyList<LabelledEvaluation> evaluations, int days, DateTimeOffset now)
    {
        var parsed = evaluations.Select(e => (Row: e, Label: LabelOf(e), Findings: Signals(e.RiskFindingsJson))).ToList();
        var fraudTotal = parsed.Count(p => p.Label == Label.Fraud);
        var rows = parsed.SelectMany(p => p.Findings.Select(f => (p.Row, p.Label, p.Findings, Finding: f)))
            .GroupBy(x => x.Finding.Code)
            .Select(g =>
            {
                var first = g.First().Finding;
                var review = g.Where(x => x.Finding.Action == "REVIEW").ToList();
                int Count(Label label) => review.Count(x => x.Label == label);
                var fraud = Count(Label.Fraud);
                var legitimate = Count(Label.Legitimate);
                var concluded = fraud + legitimate;
                var (low, high) = Wilson(fraud, concluded);
                var sole = review.Count(x => x.Label == Label.Fraud && x.Findings.Count(f => f.Action == "REVIEW") == 1);
                return new RuleEffectivenessRow(
                    g.Key, first.Title, first.Group, first.Source,
                    review.Count, g.Count(x => x.Finding.Action == "OBSERVE"),
                    evaluations.Count == 0 ? 0 : (double)review.Count / evaluations.Count,
                    fraud, legitimate, Count(Label.Unclear), Count(Label.Open),
                    concluded == 0 ? null : (double)fraud / concluded, concluded == 0 ? null : low, concluded == 0 ? null : high,
                    sole, fraudTotal == 0 ? null : (double)fraud / fraudTotal,
                    g.Count(x => x.Finding.Action == "OBSERVE" && x.Label == Label.Fraud),
                    Assess(concluded, sole, low, high));
            })
            .OrderByDescending(r => r.ReviewTriggers).ThenByDescending(r => r.ObserveTriggers).ThenBy(r => r.Code, StringComparer.Ordinal)
            .ToList();
        return new RuleEffectivenessReport(days, now, MinConcluded, evaluations.Count,
            evaluations.Count(e => e.Decision != "ALLOW"), fraudTotal,
            parsed.Count(p => p.Label == Label.Fraud && p.Row.Decision == "ALLOW"),
            parsed.Count(p => p.Label == Label.Legitimate), parsed.Count(p => p.Label == Label.Unclear), rows);
    }

    /// <summary>InsufficientData → chưa kết luận; LowPrecision → nới ngưỡng hoặc hạ xuống theo dõi; NoUniqueCatch → mọi gian lận
    /// đều có luật khác bắt; Effective → giữ; Inconclusive → đủ mẫu nhưng chưa rõ ràng, tiếp tục theo dõi.</summary>
    public static string Assess(int concluded, int soleCatches, double low, double high) =>
        concluded < MinConcluded ? "InsufficientData"
        : high < LowPrecisionCeiling ? "LowPrecision"
        : low >= EffectiveFloor ? "Effective"
        : soleCatches == 0 ? "NoUniqueCatch"
        : "Inconclusive";

    /// <summary>Khoảng tin cậy Wilson 95% cho tỷ lệ k/n; (0, 0) khi n = 0.</summary>
    public static (double Low, double High) Wilson(int k, int n)
    {
        if (n == 0)
            return (0, 0);
        const double z = 1.959963984540054;
        var p = (double)k / n;
        var denominator = 1 + z * z / n;
        var centre = (p + z * z / (2 * n)) / denominator;
        var margin = z * Math.Sqrt(p * (1 - p) / n + z * z / (4.0 * n * n)) / denominator;
        return (Math.Max(0, centre - margin), Math.Min(1, centre + margin));
    }

    private enum Label { None, Open, Fraud, Legitimate, Unclear }

    private static Label LabelOf(LabelledEvaluation e) => e.AlertStatus switch
    {
        null => Label.None,
        "Closed" => e.Resolution switch { "Fraud" => Label.Fraud, "Legitimate" => Label.Legitimate, _ => Label.Unclear },
        _ => Label.Open
    };

    private static List<RiskFinding> Signals(string json) =>
        (JsonSerializer.Deserialize<List<RiskFinding>>(json, DetectionService.Json) ?? [])
            .Where(f => MeasuredSources.Contains(f.Source) && f.Action is "REVIEW" or "OBSERVE")
            // Một giao dịch chỉ đếm mỗi mã một lần.
            .GroupBy(f => f.Code).Select(g => g.OrderBy(f => f.Action == "REVIEW" ? 0 : 1).First()).ToList();
}

public sealed class RuleEffectivenessQueryHandler(IFraudRepository repository, TimeProvider clock)
{
    public async Task<RuleEffectivenessReport> Handle(RuleEffectivenessQuery query, CancellationToken ct)
    {
        if (query.Days is < 0 or > RuleEffectiveness.MaxDays)
            throw new ArgumentException($"Số ngày phải từ 0 (toàn bộ) đến {RuleEffectiveness.MaxDays}.");
        var now = clock.GetUtcNow();
        var rows = await repository.LabelledEvaluationsAsync(query.Days == 0 ? null : now.AddDays(-query.Days), ct);
        return RuleEffectiveness.Build(rows, query.Days, now);
    }
}
