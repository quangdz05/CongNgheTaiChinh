namespace FraudDetectionService.Domain;

/// <summary>Một lần đánh giá RiskSignals kèm kết luận của cảnh báo chứa giao dịch (giao dịch chính hoặc đã gom vào case).
/// AlertStatus null: giao dịch không thuộc cảnh báo nào. Resolution chỉ có ý nghĩa khi AlertStatus = Closed.</summary>
public sealed record LabelledEvaluation(Guid TransactionId, DateTimeOffset Timestamp, string Decision, string Mode, string RiskFindingsJson,
    string? AlertStatus, string? Resolution);
