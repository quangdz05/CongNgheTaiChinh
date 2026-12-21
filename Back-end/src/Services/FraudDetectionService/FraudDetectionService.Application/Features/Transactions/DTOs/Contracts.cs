using System.ComponentModel.DataAnnotations;
using FraudDetectionService.Domain;
namespace FraudDetectionService.Application;

// DataAnnotations chỉ chặn trường thiếu/quá dài ở bước model binding; ràng buộc nghiệp vụ (USD, nhóm merchant, kênh, quốc gia ISO,
// mã thẻ, thời gian) nằm ở AnalyzeTransactionCommandValidator để giao dịch cũ (VND) gửi lại đúng ID vẫn nhận kết quả đã lưu.
public sealed record TransactionRequest(
    Guid? Id,
    [Required(ErrorMessage = "Mã người dùng là bắt buộc."), StringLength(80, MinimumLength = 1, ErrorMessage = "Mã người dùng tối đa 80 ký tự.")] string UserId,
    decimal Amount,
    [Required(ErrorMessage = "Loại tiền là bắt buộc."), StringLength(3, ErrorMessage = "Loại tiền gồm 3 ký tự.")] string Currency,
    [Required(ErrorMessage = "Tên merchant là bắt buộc."), StringLength(80, ErrorMessage = "Tên merchant tối đa 80 ký tự.")] string Merchant,
    [Required(ErrorMessage = "Nhóm merchant là bắt buộc."), StringLength(40, ErrorMessage = "Nhóm merchant tối đa 40 ký tự.")] string Category,
    [Required(ErrorMessage = "Quốc gia truy cập là bắt buộc."), StringLength(2, ErrorMessage = "Quốc gia dùng mã ISO 2 chữ cái.")] string Country,
    [Required(ErrorMessage = "Mã thiết bị là bắt buộc."), StringLength(100, ErrorMessage = "Mã thiết bị tối đa 100 ký tự.")] string DeviceId,
    [Required(ErrorMessage = "Địa chỉ IP là bắt buộc."), StringLength(45, ErrorMessage = "Địa chỉ IP tối đa 45 ký tự.")] string IpAddress,
    [Required(ErrorMessage = "Mã thẻ thử nghiệm là bắt buộc."), StringLength(64, MinimumLength = 4, ErrorMessage = "Mã thẻ thử nghiệm dài 4–64 ký tự.")] string CardId,
    [Required(ErrorMessage = "Kênh giao dịch là bắt buộc."), StringLength(20, ErrorMessage = "Kênh giao dịch không hợp lệ.")] string Channel,
    bool ThreeDsVerified,
    [Required(ErrorMessage = "Quốc gia merchant là bắt buộc."), StringLength(2, ErrorMessage = "Quốc gia merchant dùng mã ISO 2 chữ cái.")] string MerchantCountry,
    DateTimeOffset? Timestamp,
    // null = theo chính sách hệ thống (RulePolicy.EvaluationMode). Chỉ Admin được chỉ định chế độ khác chính sách.
    [StringLength(20, ErrorMessage = "Chế độ đánh giá không hợp lệ.")] string? Mode = null);
/// <summary>Feature schema 2 cho giao dịch thẻ tín dụng; phải khớp ai-service/features.py và contracts/feature-v2-fixture.json.</summary>
public sealed record FeatureVector(double Amount, double TransactionCount1h, double TransactionCount24h,
    double AmountZScore, double IsNewDevice, double IsNewLocation, double SharedDeviceUsers,
    double SharedIpUsers, double HourOfDay, double MerchantRisk,
    double CardTxCount1h = 0, double CardSmallTxCount1h = 0, double DeviceDistinctCards = 0,
    double IsCardNotPresent = 0, double ThreeDsMissing = 0, double IsCrossBorder = 0, double IsNewMerchantForCard = 0)
{
    public const string SchemaVersion = Evaluation.CurrentFeatureSchemaVersion;
}
public sealed record EvaluationView(Guid Id, string UserId, decimal Amount, string Currency,
    string Merchant, string Category, string Country, string DeviceHash, string IpHash,
    string CardHash, string Channel, bool ThreeDsVerified, string MerchantCountry, DateTimeOffset Timestamp,
    string Mode, double? RuleScore, double? MlScore, double? FinalScore, string Decision, string AiStatus,
    string? ModelVersion, int RuleVersion, double LatencyMs, IReadOnlyList<RuleMatch> Matches,
    FeatureVector Features, IReadOnlyList<AnalystReview> Reviews, string AnalysisStrategy,
    IReadOnlyList<RiskFinding> RiskFindings, string FeatureSchemaVersion, AiPrediction? AiAssessment = null,
    string ModeSource = EvaluationModes.SourcePolicy, Guid? AlertId = null, FraudReport? FraudReport = null);
/// <summary>Đóng góp của một đặc trưng vào điểm AI; Contribution &gt; 0 nghĩa là đẩy điểm lên.</summary>
public sealed record AiExplanation(string Feature, double Value, double Contribution)
{
    public const int MaxItems = 10;
    public bool IsValid() => !string.IsNullOrWhiteSpace(Feature) && Feature.Length <= 64 && double.IsFinite(Value) && double.IsFinite(Contribution);
}
public record AiPrediction(double Score, string ModelVersion, string FeatureSchemaVersion,
    double? DecisionThreshold = null, string? ThresholdMethod = null, IReadOnlyList<AiExplanation>? Explanations = null)
{
    public bool IsValid() => double.IsFinite(Score) && Score is >= 0 and <= 1
        && DecisionThreshold is >= 0 and <= 1 && double.IsFinite(DecisionThreshold.Value)
        && FeatureSchemaVersion == FeatureVector.SchemaVersion
        && !string.IsNullOrWhiteSpace(ModelVersion) && !string.IsNullOrWhiteSpace(ThresholdMethod);

    /// <summary>Giải thích là tùy chọn: bỏ mục không hợp lệ, giữ tối đa 10 mục; không có mục hợp lệ thì null.</summary>
    public static IReadOnlyList<AiExplanation>? CleanExplanations(IEnumerable<AiExplanation?>? items)
    {
        var valid = items?.Where(x => x != null && x.IsValid()).Select(x => x!).Take(AiExplanation.MaxItems).ToList();
        return valid is { Count: > 0 } ? valid : null;
    }
}
