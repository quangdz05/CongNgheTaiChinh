using System.Text.Json;

namespace FraudDetectionService.Domain;

public sealed class Alert
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid TransactionId { get; set; }
    public string Status { get; set; } = "New";
    public int? OwnerUserId { get; set; }
    public string Priority { get; set; } = "P2";
    public string PriorityReason { get; set; } = "Initial evaluation";
    public string SourceType { get; set; } = "Rules";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset OriginalEvaluatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public long Version { get; set; } = 1;
    public string Resolution { get; set; } = "Unknown";
    public string? ClosureReasonCode { get; set; }
    public string? ClosureNotes { get; set; }
    public DateTimeOffset? ClosedAt { get; set; }
    public bool? ClosedWithinSla => ClosedAt.HasValue ? ClosedAt.Value <= DueAt : null;
    public int? ClosedByUserId { get; set; }
    public string EvidenceJson { get; set; } = "[]";
    public string? WaitingType { get; set; }
    public string? WaitingReason { get; set; }
    public DateTimeOffset? WaitingUntil { get; set; }
    public int SlaPolicyVersion { get; set; } = 1;
    public int BudgetMinutes { get; set; } = 60;
    public DateTimeOffset SlaStartedAt { get; set; }
    public DateTimeOffset DueAt { get; set; }
    public int HandlingEpisode { get; set; } = 1;
    public DateTimeOffset? EscalatedAt { get; set; }
    public string? EscalationReason { get; set; }
    public DateTimeOffset EscalationEligibleAt { get; set; }
}

public sealed class AlertEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid AlertId { get; set; }
    public string Type { get; set; } = "";
    public int? ActorUserId { get; set; }
    public DateTimeOffset At { get; set; }
    public long BeforeVersion { get; set; }
    public long Version { get; set; }
    public int HandlingEpisode { get; set; }
    public string Reason { get; set; } = "";
    public Guid? RequestId { get; set; }
    public string BeforeJson { get; set; } = "null";
    public string AfterJson { get; set; } = "{}";
}

/// <summary>Giao dịch cùng thẻ được gom vào cảnh báo đang mở (case). Giao dịch chính vẫn là Alert.TransactionId.</summary>
public sealed class AlertLinkedTransaction
{
    public Guid AlertId { get; set; }
    public Guid TransactionId { get; set; }
    public DateTimeOffset LinkedAt { get; set; }
    /// <summary>Evaluation (REVIEW cùng thẻ) hoặc FraudReport.</summary>
    public string Reason { get; set; } = "Evaluation";
}

public sealed class AlertCommandReceipt
{
    public Guid AlertId { get; set; }
    public Guid RequestId { get; set; }
    public int ActorUserId { get; set; }
    public string Command { get; set; } = "";
    public string PayloadHash { get; set; } = "";
    public string ResultJson { get; set; } = "{}";
    public long Version { get; set; }
    public DateTimeOffset At { get; set; }
}

public static class AlertPolicy
{
    private static readonly JsonSerializerOptions FindingsJson = new(JsonSerializerDefaults.Web);
    public static readonly string[] States = ["New", "Assigned", "InProgress", "Waiting", "Escalated", "Closed"];
    public static readonly string[] Priorities = ["P1", "P2", "P3"];
    public static int Budget(string priority) => priority switch { "P1" => 15, "P2" => 60, "P3" => 240, _ => throw new ArgumentException("Mức ưu tiên không hợp lệ.") };
    /// <summary>Dấu hiệu cần xử lý gấp (P1) khi được đánh REVIEW: dò thẻ, nhiều thẻ một thiết bị, tần suất thẻ bất thường,
    /// thẻ/thiết bị trong danh sách chặn.</summary>
    public static readonly string[] UrgentCardSignals = ["CARD_TESTING", "MULTI_CARD_DEVICE", "CARD_VELOCITY", "BLOCKLISTED_CARD", "BLOCKLISTED_DEVICE"];
    /// <summary>Giao dịch USD từ mức này trở lên, khi luật yêu cầu kiểm tra, được xử lý gấp (P1) vì thiệt hại tiềm ẩn lớn.</summary>
    public const decimal UrgentAmountUsd = 10_000m;
    public const string SourceFraudReport = "FraudReport";
    public static int Rank(string priority) => Array.IndexOf(Priorities, priority);

    /// <summary>Mức ưu tiên và lý do từ snapshot đánh giá của một giao dịch.</summary>
    public static (string Priority, string Reason, string SourceType) Assess(Transaction tx, bool imported = false)
    {
        var e = tx.Evaluation;
        var findings = ReviewFindings(e.RiskFindingsJson);
        var ruleFindings = findings.Where(f => f.Source != "model").ToList();
        var urgent = ruleFindings.FirstOrDefault(f => UrgentCardSignals.Contains(f.Code))
            ?? (tx.Currency == "USD" && tx.Amount >= UrgentAmountUsd ? ruleFindings.FirstOrDefault() : null);
        var fallbackRequiresReview = e.Decision != "BLOCK" && e.AiStatus == "UnavailableReviewFallback"
            && e.AnalysisStrategy == "RiskSignals" && ruleFindings.Count > 0;
        var priority = e.Decision == "BLOCK" || urgent != null ? "P1"
            : e.AiStatus == "UnavailableReviewFallback" && !fallbackRequiresReview ? "P3" : "P2";
        var reason = "Evaluation: " + e.Decision
            + (fallbackRequiresReview ? "; AI unavailable but rule signals require review" : "")
            + (e.Decision != "BLOCK" && urgent != null
                ? UrgentCardSignals.Contains(urgent.Code) ? "; urgent card signal " + urgent.Code : $"; amount >= {UrgentAmountUsd} USD with {urgent.Code}"
                : "");
        var source = imported ? "ImportedLegacy" : e.AiStatus == "UnavailableReviewFallback" ? "AiUnavailableFallback" : e.Mode == "Hybrid" ? "Hybrid" : "Rules";
        return (priority, reason, source);
    }

    public static Alert Create(Transaction tx, DateTimeOffset now, bool imported = false)
    {
        var (priority, reason, source) = Assess(tx, imported);
        return New(tx, now, priority, reason, source);
    }

    /// <summary>Cảnh báo cho giao dịch đã ALLOW nhưng sau đó có báo cáo gian lận (gian lận lọt).</summary>
    public static Alert CreateForReport(Transaction tx, FraudReport report, DateTimeOffset now)
    {
        var priority = tx.Currency == "USD" && tx.Amount >= UrgentAmountUsd ? "P1" : "P2";
        return New(tx, now, priority, $"Fraud report: {report.Source}; automated decision {tx.Evaluation.Decision}", SourceFraudReport);
    }

    private static Alert New(Transaction tx, DateTimeOffset now, string priority, string reason, string source) => new()
    {
        TransactionId = tx.Id, CreatedAt = now, UpdatedAt = now, OriginalEvaluatedAt = tx.Evaluation.EvaluatedAt,
        SourceType = source, Priority = priority, PriorityReason = reason,
        BudgetMinutes = Budget(priority), SlaStartedAt = now, DueAt = now.AddMinutes(Budget(priority)), EscalationEligibleAt = now
    };

    /// <summary>Gắn thêm một giao dịch cùng thẻ vào cảnh báo đang mở: nâng ưu tiên nếu giao dịch mới gấp hơn, hạn SLA chỉ rút ngắn.</summary>
    public static void Link(Alert alert, string priority, string reason, DateTimeOffset now)
    {
        if (alert.Status == "Closed") throw new InvalidOperationException("Không gắn giao dịch vào cảnh báo đã đóng.");
        if (Rank(priority) >= 0 && Rank(priority) < Rank(alert.Priority))
        {
            alert.Priority = priority;
            alert.PriorityReason = "Linked transaction: " + reason;
            alert.BudgetMinutes = Budget(priority);
            var candidate = now.AddMinutes(alert.BudgetMinutes);
            if (candidate < alert.DueAt) alert.DueAt = candidate;
        }
        alert.Version++;
        alert.UpdatedAt = now;
    }

    /// <summary>Các finding có Action REVIEW trong snapshot; JSON lỗi hoặc rỗng coi như không có finding.</summary>
    private static List<RiskFinding> ReviewFindings(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            var findings = JsonSerializer.Deserialize<List<RiskFinding>>(json, FindingsJson);
            return findings?.Where(f => f != null && f.Action == "REVIEW").ToList() ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }
}
