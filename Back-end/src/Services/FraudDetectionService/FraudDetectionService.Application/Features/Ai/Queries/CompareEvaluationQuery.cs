using System.Text.Json;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
namespace FraudDetectionService.Application.Features.Ai.Queries;

public record CompareEvaluationQuery(Guid Id);
public sealed class CompareEvaluationQueryHandler(IFraudRepository repository, IAiClient ai)
{
    public async Task<object?> Handle(CompareEvaluationQuery query, CancellationToken ct)
    {
        var tx = await repository.GetAsync(query.Id, ct);
        if (tx == null)
            return null;
        var f = JsonSerializer.Deserialize<FeatureVector>(tx.Evaluation.FeaturesJson, DetectionService.Json)!;
        var prediction = await ai.PredictAsync(tx.Id, f, ct);
        if (prediction?.IsValid() != true) prediction = null;
        if (tx.Evaluation.AnalysisStrategy == "RiskSignals")
        {
            // Use immutable evidence and policy from the original assessment, never today's history.
            var savedPolicy = JsonSerializer.Deserialize<RulePolicy>(tx.Evaluation.PolicyJson, DetectionService.Json)!;
            var savedFindings = JsonSerializer.Deserialize<List<RiskFinding>>(tx.Evaluation.RiskFindingsJson, DetectionService.Json)!;
            var rules = savedFindings.Where(x => x.Source != "model").ToList();
            var hybridFindings = RiskSignalAnalyzer.WithModel(rules, prediction, "Hybrid");
            return new { analysisStrategy = "RiskSignals", ruleScore = (double?)null,
                ruleDecision = RiskSignalAnalyzer.Decision(rules), mlScore = prediction?.Score,
                modelVersion = prediction?.ModelVersion, aiAssessment = prediction, hybridScore = (double?)null,
                hybridDecision = RiskSignalAnalyzer.Decision(hybridFindings), riskFindings = hybridFindings,
                aiStatus = prediction == null ? "Unavailable" : "Available", policyVersion = savedPolicy.Version,
                note = "Dấu hiệu và chính sách gốc đã lưu; chạy lại AI trên đặc trưng gốc với mô hình và ngưỡng validation hiện tại. Hybrid chuyển REVIEW nếu luật hoặc AI yêu cầu; không cộng điểm, không sửa kết quả đã lưu." };
        }
        return new
        {
            analysisStrategy = "LegacyScore",
            ruleScore = tx.Evaluation.RuleScore,
            ruleDecision = (string?)null,
            historicalDecision = tx.Evaluation.Decision,
            historicalFinalScore = tx.Evaluation.FinalScore,
            mlScore = prediction?.Score,
            modelVersion = prediction?.ModelVersion,
            aiAssessment = prediction,
            hybridScore = (double?)null,
            hybridDecision = (string?)null,
            aiStatus = prediction == null ? "Unavailable" : "Available",
            policyVersion = tx.Evaluation.RuleVersion,
            note = "Giữ kết quả chấm điểm lịch sử; AI hiện tại chạy riêng trên đặc trưng đã lưu. Không tính lại điểm Hybrid cũ và không suy diễn dấu hiệu RiskSignals."
        };
    }
}
