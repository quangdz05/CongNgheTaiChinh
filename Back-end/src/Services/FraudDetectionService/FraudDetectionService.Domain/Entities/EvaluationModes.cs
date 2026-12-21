namespace FraudDetectionService.Domain;

/// <summary>Chế độ đánh giá là chính sách hệ thống (RulePolicy.EvaluationMode), không phải lựa chọn của người gửi giao dịch.</summary>
public static class EvaluationModes
{
    /// <summary>Chỉ luật quyết định; không gọi AI.</summary>
    public const string RulesOnly = "RulesOnly";
    /// <summary>Luật quyết định; AI vẫn chấm điểm và lưu để so sánh, không ảnh hưởng quyết định, AI lỗi cũng không nâng REVIEW.</summary>
    public const string Shadow = "Shadow";
    /// <summary>Luật HOẶC điểm AI vượt ngưỡng validation thì REVIEW; AI lỗi thì REVIEW.</summary>
    public const string Hybrid = "Hybrid";
    public static readonly string[] All = [RulesOnly, Shadow, Hybrid];
    public static bool CallsAi(string mode) => mode is Shadow or Hybrid;

    /// <summary>Nguồn của chế độ: theo chính sách hệ thống, hay được chỉ định riêng (Admin/kiểm thử/demo).</summary>
    public const string SourcePolicy = "Policy";
    public const string SourceOverride = "Override";
    /// <summary>Bản ghi trước khi chế độ thành chính sách: chế độ do người gửi chọn.</summary>
    public const string SourceLegacyRequest = "Request";
}
