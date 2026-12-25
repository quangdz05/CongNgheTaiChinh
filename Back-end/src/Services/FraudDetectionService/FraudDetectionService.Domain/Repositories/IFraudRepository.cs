namespace FraudDetectionService.Domain.Repositories;

public interface IFraudRepository
{
    Task<Transaction?> GetAsync(Guid id, CancellationToken ct);
    Task<List<Transaction>> HistoryAsync(DateTimeOffset before, string userId, string deviceHash, string ipHash, string cardHash, CancellationToken ct);
    Task<List<TransactionSummary>> ListSummariesAsync(string? decision, string? search, int page, int size, CancellationToken ct);
    Task AddAsync(Transaction tx, CancellationToken ct);
    Task<RulePolicy> PolicyAsync(CancellationToken ct);
    Task<List<Transaction>> ListAsync(string? decision, string? search, int page, int size, CancellationToken ct);
    Task<int> CountAsync(string? decision, string? search, CancellationToken ct);
    Task<List<AnalystReview>> ReviewsAsync(Guid id, CancellationToken ct);
    Task ReviewAsync(AnalystReview review, CancellationToken ct);
    Task UpdatePolicyAsync(RulePolicy policy, string actor, CancellationToken ct);
    Task<object> StatsAsync(CancellationToken ct);
    Task<AppUser?> UserAsync(string username, CancellationToken ct);
    Task<List<AuditEntry>> AuditAsync(CancellationToken ct);
    Task AppendAuditAsync(AuditEntry entry, CancellationToken ct);
    /// <summary>Mục chặn/tin cậy còn hiệu lực khớp thẻ, thiết bị hoặc cặp thẻ+thiết bị.</summary>
    Task<List<WatchlistEntry>> WatchlistMatchesAsync(string cardHash, string deviceHash, DateTimeOffset now, CancellationToken ct);
    Task<List<WatchlistEntry>> WatchlistAsync(bool? active, Guid? sourceAlertId, DateTimeOffset now, CancellationToken ct);
    /// <summary>Thêm mục mới; nếu đã có mục cùng loại còn hiệu lực thì trả mục đó, không tạo trùng.</summary>
    Task<WatchlistEntry> AddWatchlistAsync(WatchlistEntry entry, string actor, CancellationToken ct);
    Task<WatchlistEntry?> RevokeWatchlistAsync(Guid id, int actorUserId, string actor, string reason, DateTimeOffset now, CancellationToken ct);
    Task<Guid?> AlertIdForTransactionAsync(Guid transactionId, CancellationToken ct);
    Task<FraudReport?> FraudReportAsync(Guid transactionId, CancellationToken ct);
    /// <summary>Lưu báo cáo và gắn vào cảnh báo hiện có của giao dịch, case đang mở cùng thẻ, hoặc tạo cảnh báo mới.</summary>
    Task AddFraudReportAsync(Transaction tx, FraudReport report, string actor, CancellationToken ct);
    /// <summary>Đánh giá RiskSignals có thời điểm giao dịch từ <paramref name="since"/> (null: toàn bộ) kèm kết luận cảnh báo, để đo hiệu quả từng luật.</summary>
    Task<List<LabelledEvaluation>> LabelledEvaluationsAsync(DateTimeOffset? since, CancellationToken ct);
}
