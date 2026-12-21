namespace FraudDetectionService.Domain;

public sealed class Evaluation
{
    public Guid TransactionId
    {
        get; set;
    }
    public string Mode { get; set; } = "RulesOnly";
    /// <summary>Policy: theo chính sách; Override: chỉ định riêng (Admin/kiểm thử/demo); Request: bản ghi cũ do người gửi chọn.</summary>
    public string ModeSource { get; set; } = EvaluationModes.SourcePolicy;
    public double RuleScore
    {
        get; set;
    }
    public double? MlScore
    {
        get; set;
    }
    public double FinalScore
    {
        get; set;
    }
    public string Decision { get; set; } = "ALLOW";
    public string AiStatus { get; set; } = "Disabled";
    public string? ModelVersion
    {
        get; set;
    }
    public int RuleVersion
    {
        get; set;
    }
    public string MatchesJson { get; set; } = "[]";
    public string AnalysisStrategy { get; set; } = "LegacyScore";
    public string RiskFindingsJson { get; set; } = "[]";
    public string? AiAssessmentJson { get; set; }
    public string FeaturesJson { get; set; } = "{}";
    /// <summary>Phiên bản feature schema của FeaturesJson: "1" cho bản ghi cũ (VND, 10 đặc trưng), "2" cho giao dịch thẻ USD.</summary>
    public string FeatureSchemaVersion { get; set; } = CurrentFeatureSchemaVersion;
    /// <summary>Phải bằng FeatureVector.SchemaVersion ở Application; Domain không tham chiếu Application.</summary>
    public const string CurrentFeatureSchemaVersion = "2";
    public string PolicyJson { get; set; } = "{}";
    public double LatencyMs
    {
        get; set;
    }
    public DateTimeOffset EvaluatedAt { get; set; } = DateTimeOffset.UtcNow;
}
