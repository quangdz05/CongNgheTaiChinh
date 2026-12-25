using FraudDetectionService.Application;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
namespace FraudDetectionService.Infrastructure;

public sealed class FraudRepository(FraudDbContext db, TimeProvider? clock = null) : IFraudRepository
{
    private DbSet<Transaction> Transactions => db.Transactions;
    private DbSet<Evaluation> Evaluations => db.Evaluations;
    private DbSet<AnalystReview> Reviews => db.Reviews;
    private DbSet<RulePolicy> Policies => db.Policies;
    private DbSet<AppUser> Users => db.Users;
    private DbSet<AuditEntry> Audits => db.Audits;
    public Task<Transaction?> GetAsync(Guid id, CancellationToken ct) => Transactions.Include(t => t.Evaluation).SingleOrDefaultAsync(t => t.Id == id, ct);
    /// <summary>Hồ sơ 30 ngày của người dùng (baseline của luật) cộng 24 giờ của thiết bị/IP/thẻ (đặc trưng liên kết).
    /// FeatureBuilder tự lọc lại 24 giờ nên feature schema 2 không phụ thuộc cửa sổ hồ sơ.</summary>
    public Task<List<Transaction>> HistoryAsync(DateTimeOffset before, string userId, string deviceHash, string ipHash, string cardHash, CancellationToken ct)
    {
        var day = before.AddHours(-24);
        var profile = before.AddDays(-RiskSignalAnalyzer.ProfileDays);
        return Transactions.AsNoTracking()
            .Where(t => t.Timestamp < before
                && ((t.UserId == userId && t.Timestamp >= profile)
                    || (t.Timestamp >= day && (t.DeviceHash == deviceHash || t.IpHash == ipHash || t.CardHash == cardHash))))
            .Select(t => new Transaction { UserId = t.UserId, Amount = t.Amount, Timestamp = t.Timestamp, DeviceHash = t.DeviceHash, IpHash = t.IpHash, Country = t.Country, CardHash = t.CardHash, Merchant = t.Merchant })
            .ToListAsync(ct);
    }
    private const int CaseRetries = 3;

    /// <summary>Giao dịch REVIEW cùng thẻ với một cảnh báo đang mở được gom vào cảnh báo đó (case) thay vì tạo cảnh báo mới.
    /// Nếu analyst cập nhật cảnh báo cùng lúc (xung đột version), thử lại; hết lượt thì tạo cảnh báo riêng để không mất giao dịch.</summary>
    public async Task AddAsync(Transaction tx, CancellationToken ct)
    {
        var now = (clock ?? TimeProvider.System).GetUtcNow();
        for (var attempt = 0; ; attempt++)
        {
            Transactions.Add(tx);
            if (tx.Evaluation.Decision != "ALLOW")
            {
                var open = attempt < CaseRetries ? await OpenCaseAsync(tx.CardHash, ct) : null;
                if (open != null)
                {
                    var (priority, reason, _) = AlertPolicy.Assess(tx);
                    LinkToCase(open, tx.Id, priority, $"Giao dịch {tx.Id} cùng thẻ yêu cầu kiểm tra ({reason}).", "Evaluation", null, now);
                }
                else
                {
                    var alert = AlertPolicy.Create(tx, now);
                    db.Alerts.Add(alert);
                    db.AlertEvents.Add(AlertWorkflowService.Event(alert, "Created", alert.CreatedAt));
                }
            }
            try
            {
                await db.SaveChangesAsync(ct);
                return;
            }
            catch (DbUpdateConcurrencyException) when (attempt < CaseRetries)
            {
                db.ChangeTracker.Clear();
            }
        }
    }

    /// <summary>Cảnh báo chưa đóng mới nhất của cùng thẻ (theo giao dịch chính hoặc giao dịch đã gom); được theo dõi để kiểm tra version khi lưu.</summary>
    private async Task<Alert?> OpenCaseAsync(string cardHash, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(cardHash)) return null;
        return await db.Alerts.Where(a => a.Status != "Closed"
                && (Transactions.Any(t => t.Id == a.TransactionId && t.CardHash == cardHash)
                    || db.AlertLinkedTransactions.Any(l => l.AlertId == a.Id && Transactions.Any(t => t.Id == l.TransactionId && t.CardHash == cardHash))))
            .OrderByDescending(a => a.CreatedAt).ThenBy(a => a.Id).FirstOrDefaultAsync(ct);
    }

    private void LinkToCase(Alert alert, Guid transactionId, string priority, string reason, string linkReason, int? actor, DateTimeOffset now)
    {
        var before = AlertWorkflowService.Serialize(alert);
        AlertPolicy.Link(alert, priority, reason, now);
        db.AlertLinkedTransactions.Add(new AlertLinkedTransaction { AlertId = alert.Id, TransactionId = transactionId, LinkedAt = now, Reason = linkReason });
        db.AlertEvents.Add(AlertWorkflowService.Event(alert, "TransactionLinked", now, before, reason, actor));
    }

    public async Task<Guid?> AlertIdForTransactionAsync(Guid transactionId, CancellationToken ct) =>
        await db.Alerts.Where(a => a.TransactionId == transactionId).Select(a => (Guid?)a.Id).FirstOrDefaultAsync(ct)
        ?? await db.AlertLinkedTransactions.Where(l => l.TransactionId == transactionId).Select(l => (Guid?)l.AlertId).FirstOrDefaultAsync(ct);

    public Task<FraudReport?> FraudReportAsync(Guid transactionId, CancellationToken ct) =>
        db.FraudReports.AsNoTracking().SingleOrDefaultAsync(r => r.TransactionId == transactionId, ct);

    public async Task AddFraudReportAsync(Transaction tx, FraudReport report, string actor, CancellationToken ct)
    {
        var now = report.CreatedAt;
        db.ChangeTracker.Clear();
        for (var attempt = 0; ; attempt++)
        {
            var alertId = await AlertIdForTransactionAsync(tx.Id, ct);
            var urgent = tx.Currency == "USD" && tx.Amount >= AlertPolicy.UrgentAmountUsd ? "P1" : "P2";
            var note = $"Báo cáo gian lận {report.Source} ({report.Reference}) cho giao dịch {tx.Id}; quyết định tự động khi đó: {tx.Evaluation.Decision}.";
            if (alertId is { } id)
            {
                // Giao dịch đã có cảnh báo: ghi sự kiện. Cảnh báo đã đóng giữ nguyên; Admin quyết định mở lại.
                var alert = await db.Alerts.SingleAsync(a => a.Id == id, ct);
                var before = AlertWorkflowService.Serialize(alert);
                if (alert.Status != "Closed") AlertPolicy.Link(alert, urgent, note, now);
                else { alert.Version++; alert.UpdatedAt = now; }
                db.AlertEvents.Add(AlertWorkflowService.Event(alert, "FraudReportReceived", now, before, note, report.CreatedByUserId));
                report.AlertId = id;
            }
            else if (attempt < CaseRetries && await OpenCaseAsync(tx.CardHash, ct) is { } open)
            {
                LinkToCase(open, tx.Id, urgent, note, "FraudReport", report.CreatedByUserId, now);
                report.AlertId = open.Id;
            }
            else
            {
                var alert = AlertPolicy.CreateForReport(tx, report, now);
                db.Alerts.Add(alert);
                db.AlertEvents.Add(AlertWorkflowService.Event(alert, "Created", now, reason: note, actor: report.CreatedByUserId));
                report.AlertId = alert.Id;
            }
            db.FraudReports.Add(report);
            Audits.Add(new() { Actor = actor, Action = "FRAUD_REPORTED", At = now, Details = $"TransactionId={tx.Id};AlertId={report.AlertId};source={report.Source};decision={report.DecisionAtReport}" });
            try
            {
                await db.SaveChangesAsync(ct);
                return;
            }
            catch (DbUpdateConcurrencyException) when (attempt < CaseRetries)
            {
                db.ChangeTracker.Clear();
            }
            finally
            {
                db.ChangeTracker.Clear();
            }
        }
    }

    public async Task AppendAuditAsync(AuditEntry entry, CancellationToken ct)
    {
        Audits.Add(entry);
        await db.SaveChangesAsync(ct);
    }

    public Task<List<WatchlistEntry>> WatchlistMatchesAsync(string cardHash, string deviceHash, DateTimeOffset now, CancellationToken ct)
    {
        var pair = WatchlistPolicy.Pair(cardHash, deviceHash);
        return db.Watchlist.AsNoTracking()
            .Where(w => w.RevokedAt == null && (w.ExpiresAt == null || w.ExpiresAt > now)
                && ((w.Kind == WatchlistPolicy.KindCard && w.ValueHash == cardHash && cardHash != "")
                    || (w.Kind == WatchlistPolicy.KindDevice && w.ValueHash == deviceHash && deviceHash != "")
                    || (w.Kind == WatchlistPolicy.KindCardDevice && w.ValueHash == pair)))
            .OrderBy(w => w.CreatedAt).ToListAsync(ct);
    }

    public Task<List<WatchlistEntry>> WatchlistAsync(bool? active, Guid? sourceAlertId, DateTimeOffset now, CancellationToken ct)
    {
        var q = db.Watchlist.AsNoTracking().AsQueryable();
        if (active == true) q = q.Where(w => w.RevokedAt == null && (w.ExpiresAt == null || w.ExpiresAt > now));
        else if (active == false) q = q.Where(w => w.RevokedAt != null || (w.ExpiresAt != null && w.ExpiresAt <= now));
        if (sourceAlertId is { } alert) q = q.Where(w => w.SourceAlertId == alert);
        return q.OrderByDescending(w => w.CreatedAt).ThenBy(w => w.Id).Take(500).ToListAsync(ct);
    }

    public async Task<WatchlistEntry> AddWatchlistAsync(WatchlistEntry entry, string actor, CancellationToken ct)
    {
        var now = entry.CreatedAt;
        var existing = await db.Watchlist.AsNoTracking().FirstOrDefaultAsync(w => w.Kind == entry.Kind && w.ValueHash == entry.ValueHash && w.ListType == entry.ListType
            && w.RevokedAt == null && (w.ExpiresAt == null || w.ExpiresAt > now), ct);
        if (existing != null) return existing;
        db.Watchlist.Add(entry);
        Audits.Add(new() { Actor = actor, Action = "WATCHLIST_ADDED", At = now, Details = $"Id={entry.Id};kind={entry.Kind};list={entry.ListType};expires={entry.ExpiresAt:O}" });
        await db.SaveChangesAsync(ct);
        return entry;
    }

    public async Task<WatchlistEntry?> RevokeWatchlistAsync(Guid id, int actorUserId, string actor, string reason, DateTimeOffset now, CancellationToken ct)
    {
        var entry = await db.Watchlist.SingleOrDefaultAsync(w => w.Id == id && w.RevokedAt == null && (w.ExpiresAt == null || w.ExpiresAt > now), ct);
        if (entry == null) return null;
        entry.RevokedAt = now; entry.RevokedByUserId = actorUserId; entry.RevokeReason = reason;
        Audits.Add(new() { Actor = actor, Action = "WATCHLIST_REVOKED", At = now, Details = $"Id={entry.Id};kind={entry.Kind};list={entry.ListType}" });
        await db.SaveChangesAsync(ct);
        return entry;
    }
    public Task<RulePolicy> PolicyAsync(CancellationToken ct) => Policies.SingleAsync(ct);
    private IQueryable<Transaction> Filter(string? decision, string? search)
    {
        var q = Transactions.AsNoTracking().Include(t => t.Evaluation).AsQueryable();
        if (decision == "ALERTS")
            q = q.Where(t => t.Evaluation.Decision != "ALLOW");
        else if (!string.IsNullOrWhiteSpace(decision))
            q = q.Where(t => t.Evaluation.Decision == decision);
        if (!string.IsNullOrWhiteSpace(search))
            q = q.Where(t => t.UserId.Contains(search) || t.Merchant.Contains(search));
        return q;
    }
    public Task<List<Transaction>> ListAsync(string? decision, string? search, int page, int size, CancellationToken ct) => Filter(decision, search).OrderByDescending(t => t.Timestamp).ThenBy(t => t.Id).Skip((page - 1) * size).Take(size).ToListAsync(ct);
    public async Task<List<TransactionSummary>> ListSummariesAsync(string? decision, string? search, int page, int size, CancellationToken ct)
    {
        var rows = await Filter(decision, search).OrderByDescending(t => t.Timestamp).ThenBy(t => t.Id)
            .Skip((page - 1) * size).Take(size)
            .Select(t => new { t.Id, t.UserId, t.Amount, t.Currency, t.Merchant, t.Timestamp,
                t.Evaluation.FinalScore, t.Evaluation.Decision, t.Evaluation.AnalysisStrategy, t.Evaluation.RiskFindingsJson,
                t.Channel, t.ThreeDsVerified, t.MerchantCountry, t.Category }).ToListAsync(ct);
        return rows.Select(t => new TransactionSummary(t.Id, t.UserId, t.Amount, t.Currency, t.Merchant, t.Timestamp,
            t.AnalysisStrategy == "RiskSignals" ? null : t.FinalScore, t.Decision, t.AnalysisStrategy, JsonSerializer.Deserialize<List<RiskFinding>>(t.RiskFindingsJson, DetectionService.Json),
            t.Channel, t.ThreeDsVerified, t.MerchantCountry, t.Category)).ToList();
    }
    public Task<int> CountAsync(string? decision, string? search, CancellationToken ct) => Filter(decision, search).CountAsync(ct);
    public Task<List<AnalystReview>> ReviewsAsync(Guid id, CancellationToken ct) => Reviews.AsNoTracking().Where(r => r.TransactionId == id).OrderByDescending(r => r.ReviewedAt).ToListAsync(ct);
    public async Task ReviewAsync(AnalystReview review, CancellationToken ct)
    {
        Reviews.Add(review);
        Audits.Add(new()
        {
            Actor = review.Reviewer,
            Action = "REVIEW",
            Details = $"{review.TransactionId}: {review.IsFraud}"
        });
        await db.SaveChangesAsync(ct);
    }
    public async Task UpdatePolicyAsync(RulePolicy p, string actor, CancellationToken ct)
    {
        var current = await PolicyAsync(ct);
        if (current.Version != p.Version)
            throw new ConflictException("Cấu hình đã thay đổi. Hãy tải lại trước khi lưu.");
        p.Id = 1;
        p.Version++;
        p.UpdatedBy = actor;
        db.Entry(current).CurrentValues.SetValues(p);
        Audits.Add(new()
        {
            Actor = actor,
            Action = "POLICY_UPDATED",
            Details = JsonSerializer.Serialize(p, DetectionService.Json)
        });
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException) { throw new ConflictException("Xung đột cấu hình. Hãy tải lại."); }
    }
    public async Task<object> StatsAsync(CancellationToken ct)
    {
        const string usd = CardChannels.Currency;
        var totals = await Transactions.GroupBy(t => 1).Select(g => new
        {
            Total = g.Count(),
            Allow = g.Count(t => t.Evaluation.Decision == "ALLOW"),
            Review = g.Count(t => t.Evaluation.Decision == "REVIEW"),
            Block = g.Count(t => t.Evaluation.Decision == "BLOCK"),
            AverageLatencyMs = g.Average(t => t.Evaluation.LatencyMs)
        }).SingleOrDefaultAsync(ct);
        // Không cộng VND với USD: tiền được gom theo loại tiền; "amount" chỉ là tổng USD.
        var currencies = await Transactions.GroupBy(t => t.Currency)
            .Select(g => new { Currency = g.Key, Count = g.Count(), Amount = g.Sum(t => t.Amount) }).ToListAsync(ct);
        // Hàng chờ và kết luận lấy từ Alert; review cũ chỉ tính cho giao dịch chưa có Alert đóng với kết luận Fraud/Legitimate.
        var pending = await db.Alerts.CountAsync(a => a.Status != "Closed", ct);
        var pendingAmount = await Transactions.Where(t => t.Currency == usd && (db.Alerts.Any(a => a.TransactionId == t.Id && a.Status != "Closed")
                || db.AlertLinkedTransactions.Any(l => l.TransactionId == t.Id && db.Alerts.Any(a => a.Id == l.AlertId && a.Status != "Closed"))))
            .GroupBy(t => 1).Select(g => g.Sum(t => t.Amount)).SingleOrDefaultAsync(ct);
        var alertFraud = await db.Alerts.CountAsync(a => a.Status == "Closed" && a.Resolution == "Fraud", ct);
        var alertLegitimate = await db.Alerts.CountAsync(a => a.Status == "Closed" && a.Resolution == "Legitimate", ct);
        var legacy = Transactions.Where(t => !db.Alerts.Any(a => a.TransactionId == t.Id && a.Status == "Closed" && (a.Resolution == "Fraud" || a.Resolution == "Legitimate")))
            .Select(t => Reviews.Where(r => r.TransactionId == t.Id).OrderByDescending(r => r.ReviewedAt).ThenByDescending(r => r.Id).Select(r => (bool?)r.IsFraud).FirstOrDefault());
        var legacyFraud = await legacy.CountAsync(x => x == true, ct);
        var legacyLegitimate = await legacy.CountAsync(x => x == false, ct);
        var byChannel = await Transactions.GroupBy(t => t.Channel)
            .Select(g => new { Channel = g.Key, Total = g.Count(), Flagged = g.Count(t => t.Evaluation.Decision != "ALLOW") }).ToListAsync(ct);
        var byThreeDs = await Transactions.Where(t => t.Channel == CardChannels.CardNotPresent).GroupBy(t => t.ThreeDsVerified)
            .Select(g => new { Verified = g.Key, Total = g.Count(), Flagged = g.Count(t => t.Evaluation.Decision != "ALLOW") }).ToListAsync(ct);
        var detection = await DetectionStatsAsync(ct);
        // Only charts and device links use a bounded sample; cards cover the entire database.
        var rows = await Transactions.AsNoTracking().OrderByDescending(t => t.Timestamp).ThenBy(t => t.Id).Take(10000)
            .Select(t => new { t.Timestamp, t.DeviceHash, t.UserId, Decision = t.Evaluation.Decision }).ToListAsync(ct);
        var total = totals?.Total ?? 0;
        var review = totals?.Review ?? 0;
        var block = totals?.Block ?? 0;
        return new
        {
            total,
            sampled = rows.Count,
            amount = currencies.Where(c => c.Currency == usd).Sum(c => c.Amount),
            amountByCurrency = currencies.OrderByDescending(c => c.Currency == usd).ThenBy(c => c.Currency, StringComparer.Ordinal)
                .Select(c => new { currency = c.Currency, count = c.Count, amount = c.Amount }),
            legacyTransactions = currencies.Where(c => c.Currency != usd).Sum(c => c.Count),
            allow = totals?.Allow ?? 0,
            review,
            block,
            pending,
            pendingAmount,
            confirmedFraud = alertFraud + legacyFraud,
            confirmedLegitimate = alertLegitimate + legacyLegitimate,
            reviewRate = total == 0 ? 0 : (double)(review + block) / total,
            byChannel = byChannel.OrderBy(c => c.Channel, StringComparer.Ordinal).Select(c => new { channel = c.Channel, total = c.Total, flagged = c.Flagged }),
            byThreeDs = byThreeDs.OrderBy(c => c.Verified).Select(c => new { verified = c.Verified, total = c.Total, flagged = c.Flagged }),
            averageLatencyMs = totals?.AverageLatencyMs ?? 0,
            detection,
            daily = rows.GroupBy(t => t.Timestamp.UtcDateTime.ToString("yyyy-MM-dd")).OrderBy(g => g.Key).Select(g => new { date = g.Key, total = g.Count(), flagged = g.Count(t => t.Decision != "ALLOW") }),
            rings = rows.GroupBy(t => t.DeviceHash).Where(g => g.Select(t => t.UserId).Distinct().Count() >= 3).Select(g => new { device = g.Key[..12], users = g.Select(t => t.UserId).Distinct().ToList(), transactions = g.Count() }).Take(20)
        };
    }
    /// <summary>Giám sát hiệu quả phát hiện. Nhãn là giao dịch thuộc cảnh báo đã đóng với kết luận gian lận (giao dịch chính hoặc đã gom),
    /// kể cả cảnh báo mở từ báo cáo gian lận đến sau. Chỉ dùng để đo, không đưa vào huấn luyện.</summary>
    private async Task<object> DetectionStatsAsync(CancellationToken ct)
    {
        var primary = await db.Alerts.AsNoTracking().Where(a => a.Status == "Closed" && a.Resolution == "Fraud").Select(a => a.TransactionId).ToListAsync(ct);
        var linked = await db.AlertLinkedTransactions.AsNoTracking()
            .Where(l => db.Alerts.Any(a => a.Id == l.AlertId && a.Status == "Closed" && a.Resolution == "Fraud")).Select(l => l.TransactionId).ToListAsync(ct);
        var fraudIds = primary.Concat(linked).ToHashSet();
        var labelled = await Transactions.AsNoTracking().Where(t => fraudIds.Contains(t.Id)).Select(t => t.Evaluation.Decision).ToListAsync(ct);
        var caught = labelled.Count(d => d != "ALLOW");
        var missed = labelled.Count - caught;
        var shadow = await Transactions.AsNoTracking().Where(t => t.Evaluation.Mode == EvaluationModes.Shadow)
            .Select(t => new { t.Id, t.Evaluation.Decision, t.Evaluation.AiStatus, Ai = t.Evaluation.RiskFindingsJson.Contains("\"MODEL_SIGNAL\"") }).ToListAsync(ct);
        bool Rule(string decision) => decision != "ALLOW";
        return new
        {
            confirmedFraud = labelled.Count,
            caught,
            missed,
            // Chỉ là ước lượng: gian lận chưa bị báo cáo thì không ai biết. Cần ít nhất một nhãn mới có ý nghĩa.
            estimatedRecall = labelled.Count == 0 ? (double?)null : (double)caught / labelled.Count,
            reports = new
            {
                total = await db.FraudReports.CountAsync(ct),
                onAllow = await db.FraudReports.CountAsync(r => r.DecisionAtReport == "ALLOW", ct),
                open = await db.FraudReports.CountAsync(r => db.Alerts.Any(a => a.Id == r.AlertId && a.Status != "Closed"), ct)
            },
            shadow = new
            {
                total = shadow.Count,
                aiAvailable = shadow.Count(s => s.AiStatus == "Shadow"),
                ruleFlagged = shadow.Count(s => Rule(s.Decision)),
                aiFlagged = shadow.Count(s => s.Ai),
                both = shadow.Count(s => s.Ai && Rule(s.Decision)),
                aiOnly = shadow.Count(s => s.Ai && !Rule(s.Decision)),
                ruleOnly = shadow.Count(s => !s.Ai && Rule(s.Decision)),
                confirmedFraud = shadow.Count(s => fraudIds.Contains(s.Id)),
                fraudByRules = shadow.Count(s => fraudIds.Contains(s.Id) && Rule(s.Decision)),
                fraudByAi = shadow.Count(s => fraudIds.Contains(s.Id) && s.Ai)
            }
        };
    }
    public async Task<List<LabelledEvaluation>> LabelledEvaluationsAsync(DateTimeOffset? since, CancellationToken ct)
    {
        var query = Transactions.AsNoTracking().Where(t => t.Evaluation.AnalysisStrategy == "RiskSignals");
        if (since != null)
            query = query.Where(t => t.Timestamp >= since.Value);
        var rows = await query.Select(t => new { t.Id, t.Timestamp, t.Evaluation.Decision, t.Evaluation.Mode, t.Evaluation.RiskFindingsJson }).ToListAsync(ct);
        // Kết luận áp dụng cho cả case: giao dịch chính và giao dịch đã gom lấy cùng trạng thái/kết luận của cảnh báo.
        var alerts = await db.Alerts.AsNoTracking().Select(a => new { a.Id, a.TransactionId, a.Status, a.Resolution }).ToListAsync(ct);
        var byAlert = alerts.ToDictionary(a => a.Id);
        var labels = alerts.ToDictionary(a => a.TransactionId, a => (a.Status, a.Resolution));
        foreach (var link in await db.AlertLinkedTransactions.AsNoTracking().Select(l => new { l.AlertId, l.TransactionId }).ToListAsync(ct))
            if (byAlert.TryGetValue(link.AlertId, out var a))
                labels[link.TransactionId] = (a.Status, a.Resolution);
        return rows.Select(r => labels.TryGetValue(r.Id, out var l)
            ? new LabelledEvaluation(r.Id, r.Timestamp, r.Decision, r.Mode, r.RiskFindingsJson, l.Status, l.Resolution)
            : new LabelledEvaluation(r.Id, r.Timestamp, r.Decision, r.Mode, r.RiskFindingsJson, null, null)).ToList();
    }
    public Task<AppUser?> UserAsync(string username, CancellationToken ct) => Users.AsNoTracking().SingleOrDefaultAsync(u => u.Username == username, ct);
    public Task<List<AuditEntry>> AuditAsync(CancellationToken ct) => Audits.AsNoTracking().OrderByDescending(a => a.At).Take(100).ToListAsync(ct);
}
