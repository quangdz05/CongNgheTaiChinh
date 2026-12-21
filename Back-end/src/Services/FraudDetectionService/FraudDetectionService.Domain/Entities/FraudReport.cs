namespace FraudDetectionService.Domain;

/// <summary>Báo cáo gian lận đến sau (khiếu nại chủ thẻ, chargeback...). Chỉ là đầu vào điều tra và giám sát;
/// kết luận cuối cùng vẫn do cảnh báo được đóng. Không đưa vào pipeline huấn luyện tự động.</summary>
public sealed class FraudReport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TransactionId { get; set; }
    public string Source { get; set; } = "CardholderDispute";
    public string Reference { get; set; } = "";
    public string Notes { get; set; } = "";
    /// <summary>Thời điểm nguồn bên ngoài ghi nhận (ngày khiếu nại/chargeback).</summary>
    public DateTimeOffset ReportedAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public int CreatedByUserId { get; set; }
    public Guid AlertId { get; set; }
    /// <summary>Quyết định tự động của giao dịch tại thời điểm báo cáo: ALLOW nghĩa là gian lận đã lọt.</summary>
    public string DecisionAtReport { get; set; } = "ALLOW";

    public static readonly string[] Sources = ["CardholderDispute", "Chargeback", "IssuerNotice", "Other"];
}
