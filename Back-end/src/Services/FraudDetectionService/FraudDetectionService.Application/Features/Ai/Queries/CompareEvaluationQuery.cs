using System.Text.Json;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
namespace FraudDetectionService.Application.Features.Ai.Queries;

public record CompareEvaluationQuery(Guid Id);
public sealed class CompareEvaluationQueryHandler(IFraudRepository repository, IAiClient ai)
{
    public const string SchemaMismatchMessage = "Giao dịch được đánh giá bằng feature schema cũ/không phải USD; không thể chấm lại bằng mô hình hiện tại.";

    public async Task<object?> Handle(CompareEvaluationQuery query, CancellationToken ct)
    {
        var tx = await repository.GetAsync(query.Id, ct);
        if (tx == null)
            return null;
        var e = tx.Evaluation;
        var riskSignals = e.AnalysisStrategy == "RiskSignals";
        // Đặc trưng đã lưu chỉ có ý nghĩa với mô hình hiện tại khi cùng schema 2 và cùng đơn vị tiền USD.
        if (e.FeatureSchemaVersion != FeatureVector.SchemaVersion || tx.Currency != CardChannels.Currency)
        {
            var savedRules = riskSignals
                ? JsonSerializer.Deserialize<List<RiskFinding>>(e.RiskFindingsJson, DetectionService.Json)!.Where(x => x.Source != "model").ToList()
                : null;
            return new
            {
                analysisStrategy = e.AnalysisStrategy, ruleScore = riskSignals ? (double?)null : e.RuleScore,
                ruleDecision = savedRules == null ? null : RiskSignalAnalyzer.Decision(savedRules),
                historicalDecision = e.Decision, mlScore = (double?)null, modelVersion = (string?)null,
                aiAssessment = (AiPrediction?)null, hybridScore = (double?)null, hybridDecision = (string?)null,
                riskFindings = savedRules, aiStatus = "SchemaMismatch", featureSchemaVersion = e.FeatureSchemaVersion,
                currency = tx.Currency, policyVersion = e.RuleVersion, message = SchemaMismatchMessage, note = SchemaMismatchMessage
            };
        }
        var f = JsonSerializer.Deserialize<FeatureVector>(e.FeaturesJson, DetectionService.Json)!;
        var prediction = await ai.PredictAsync(tx.Id, f, ct);
        prediction = prediction?.IsValid() == true ? prediction with { Explanations = AiPrediction.CleanExplanations(prediction.Explanations) } : null;
        if (riskSignals)
        {
            // Use immutable evidence and policy from the original assessment, never today's history.
            var savedPolicy = JsonSerializer.Deserialize<RulePolicy>(e.PolicyJson, DetectionService.Json)!;
            var savedFindings = JsonSerializer.Deserialize<List<RiskFinding>>(e.RiskFindingsJson, DetectionService.Json)!;
            var rules = savedFindings.Where(x => x.Source != "model").ToList();
            var hybridFindings = RiskSignalAnalyzer.WithModel(rules, prediction, "Hybrid");
            return new { analysisStrategy = "RiskSignals", ruleScore = (double?)null,
                ruleDecision = RiskSignalAnalyzer.Decision(rules), historicalDecision = e.Decision, mlScore = prediction?.Score,
                modelVersion = prediction?.ModelVersion, aiAssessment = prediction, hybridScore = (double?)null,
                hybridDecision = RiskSignalAnalyzer.Decision(hybridFindings), riskFindings = hybridFindings,
                aiStatus = prediction == null ? "Unavailable" : "Available", featureSchemaVersion = e.FeatureSchemaVersion,
                currency = tx.Currency, policyVersion = savedPolicy.Version, message = (string?)null,
                note = "Dấu hiệu và chính sách gốc đã lưu; chạy lại AI trên đặc trưng gốc với mô hình và ngưỡng validation hiện tại. Hybrid chuyển REVIEW nếu luật hoặc AI yêu cầu; không cộng điểm, không sửa kết quả đã lưu." };
        }
        return new
        {
            analysisStrategy = "LegacyScore",
            ruleScore = e.RuleScore,
            ruleDecision = (string?)null,
            historicalDecision = e.Decision,
            historicalFinalScore = e.FinalScore,
            mlScore = prediction?.Score,
            modelVersion = prediction?.ModelVersion,
            aiAssessment = prediction,
            hybridScore = (double?)null,
            hybridDecision = (string?)null,
            aiStatus = prediction == null ? "Unavailable" : "Available",
            featureSchemaVersion = e.FeatureSchemaVersion,
            currency = tx.Currency,
            policyVersion = e.RuleVersion,
            message = (string?)null,
            note = "Giữ kết quả chấm điểm lịch sử; AI hiện tại chạy riêng trên đặc trưng đã lưu. Không tính lại điểm Hybrid cũ và không suy diễn dấu hiệu RiskSignals."
        };
    }
}
