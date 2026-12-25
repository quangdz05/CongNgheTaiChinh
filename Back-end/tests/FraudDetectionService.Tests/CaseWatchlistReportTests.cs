using System.Text.Json;
using FluentValidation;
using FraudDetectionService.Application;
using FraudDetectionService.Application.Features.Rules.Commands;
using FraudDetectionService.Application.Features.Rules.Queries;
using FraudDetectionService.Application.Features.Transactions.Commands;
using FraudDetectionService.Domain;
using FraudDetectionService.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FraudDetectionService.Tests;

/// <summary>Chế độ đánh giá theo chính sách + shadow AI, gom case theo thẻ, danh sách chặn/tin cậy khi đóng cảnh báo, báo cáo gian lận đến sau.</summary>
public sealed class CaseWatchlistReportTests
{
    private static readonly AlertActor Admin = new(1, "admin", "Admin");
    private static readonly AlertActor Analyst = new(2, "a", "Analyst");
    private static readonly DateTimeOffset Base = DateTimeOffset.Parse("2026-11-30T12:00:00Z");

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2026-12-01T10:00:00Z");
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class FakeAi(AiPrediction? prediction) : IAiClient
    {
        public int Calls { get; private set; }
        public Task<AiPrediction?> PredictAsync(Guid transactionId, FeatureVector features, CancellationToken ct)
        {
            Calls++;
            return Task.FromResult(prediction);
        }
        public Task<string> GetStatusAsync(CancellationToken ct) => Task.FromResult("Ready");
        public Task<string?> GetMetricsAsync(CancellationToken ct) => Task.FromResult<string?>(null);
    }

    private sealed class Rig : IAsyncDisposable
    {
        private readonly string path = Path.Combine(Path.GetTempPath(), "fraud-case-" + Guid.NewGuid() + ".db");
        public Clock Clock { get; } = new();
        public PiiHasher Hasher { get; } = new("case-test");
        public EvaluationGate Gate { get; } = new();
        public FakeAi Ai { get; set; } = new(null);
        public FraudDbContext Open() => new(new DbContextOptionsBuilder<FraudDbContext>().UseSqlite($"Data Source={path};Pooling=False;Default Timeout=10").Options);

        public static async Task<Rig> Create(string mode = EvaluationModes.RulesOnly)
        {
            var rig = new Rig();
            await using var db = rig.Open();
            await db.Database.EnsureCreatedAsync();
            db.Users.AddRange(new AppUser { Id = 1, Username = "admin", Role = "Admin" }, new AppUser { Id = 2, Username = "a", Role = "Analyst" });
            db.Policies.Add(new RulePolicy { AnalysisStrategy = "RiskSignals", EvaluationMode = mode, MinimumHistory = 5 });
            await db.SaveChangesAsync();
            return rig;
        }

        public async Task<EvaluationView> Analyze(TransactionRequest req, bool canOverride = true)
        {
            await using var db = Open();
            return await new DetectionService(new FraudRepository(db, Clock), Ai, Hasher, Gate, Clock).AnalyzeAsync(req, default, canOverride);
        }

        public async Task<EvaluationView> Handle(TransactionRequest req, bool canOverride)
        {
            await using var db = Open();
            var detection = new DetectionService(new FraudRepository(db, Clock), Ai, Hasher, Gate, Clock);
            return await new AnalyzeTransactionCommandHandler(detection).Handle(new(req, canOverride), default);
        }

        public async Task<EvaluationView> View(Guid id)
        {
            await using var db = Open();
            var repo = new FraudRepository(db, Clock);
            return await new DetectionService(repo, Ai, Hasher, Gate, Clock).ViewAsync((await repo.GetAsync(id, default))!, default);
        }

        public async Task<Alert> AlertOf(Guid transactionId)
        {
            await using var db = Open();
            var id = await new FraudRepository(db, Clock).AlertIdForTransactionAsync(transactionId, default);
            return await db.Alerts.AsNoTracking().SingleAsync(a => a.Id == id);
        }

        public async Task<Alert> Do(Alert a, string command, AlertActor actor, AlertCommand? request = null)
        {
            await using var db = Open();
            return (await new AlertWorkflowService(new AlertRepository(db), Clock).ExecuteAsync(a.Id, command, request ?? Cmd(a), actor, default)).Alert;
        }

        /// <summary>Analyst nhận, xử lý và đóng cảnh báo với kết luận có bằng chứng.</summary>
        public async Task<Alert> Close(Alert a, string resolution)
        {
            a = await Do(a, "claim", Analyst);
            a = await Do(a, "start", Analyst);
            var code = resolution == "Fraud" ? "FraudConfirmed" : "LegitimateConfirmed";
            return await Do(a, "close", Analyst, new AlertCommand
            {
                RequestId = Guid.NewGuid(), ExpectedVersion = a.Version, Resolution = resolution, ClosureReasonCode = code,
                Notes = "Đã xác minh với chủ thẻ qua điện thoại.",
                Evidence = [new AlertEvidence("ManualInvestigation", "CALL-" + a.Id.ToString("N")[..6], "Ghi âm cuộc gọi xác minh chủ thẻ.", Clock.Now.AddMinutes(-1))]
            });
        }

        public async Task<FraudReport> Report(Guid transactionId, string reference = "CB-0001", DateTimeOffset? reportedAt = null, string source = "Chargeback")
        {
            await using var db = Open();
            return await new ReportFraudCommandHandler(new FraudRepository(db, Clock), Gate, Clock)
                .Handle(new(transactionId, new(source, reference, "Chủ thẻ khiếu nại không thực hiện giao dịch.", reportedAt ?? Clock.Now), Analyst), default);
        }

        public async Task<List<WatchlistEntry>> Watchlist(bool? active = true)
        {
            await using var db = Open();
            return await new FraudRepository(db, Clock).WatchlistAsync(active, null, Clock.Now, default);
        }

        public async Task<JsonElement> Detection()
        {
            await using var db = Open();
            var stats = await new FraudRepository(db, Clock).StatsAsync(default);
            return JsonSerializer.SerializeToElement(stats, DetectionService.Json).GetProperty("detection");
        }

        public ValueTask DisposeAsync()
        {
            foreach (var file in new[] { path, path + "-wal", path + "-shm" }) File.Delete(file);
            return ValueTask.CompletedTask;
        }
    }

    private static AlertCommand Cmd(Alert a) => new() { RequestId = Guid.NewGuid(), ExpectedVersion = a.Version };

    private static TransactionRequest Req(string card, decimal amount = 40, string device = "device-1", string channel = CardChannels.CardPresent,
        string merchantCountry = "US", string? mode = null, int minute = 0, string user = "user-1", Guid? id = null) =>
        new(id ?? Guid.NewGuid(), user, amount, "USD", "shop", "grocery", "US", device, "192.0.2.1", card, channel, false, merchantCountry, Base.AddMinutes(minute), mode);

    private static RiskFinding Finding(EvaluationView view, string code) => Assert.Single(view.RiskFindings, f => f.Code == code);

    // ④ Chế độ đánh giá là chính sách; Shadow chấm AI nhưng không đổi quyết định.

    [Fact]
    public async Task ShadowPolicyScoresAiWithoutChangingRuleDecision()
    {
        await using var rig = await Rig.Create(EvaluationModes.Shadow);
        rig.Ai = new(new(.95, "m-1", "2", .5, "validation_f1_midpoint"));
        var r = await rig.Analyze(Req("card-shadow"));
        Assert.Equal(1, rig.Ai.Calls);
        Assert.Equal(("Shadow", "ALLOW", "Shadow", EvaluationModes.SourcePolicy), (r.Mode, r.Decision, r.AiStatus, r.ModeSource));
        Assert.Equal(.95, r.MlScore);
        Assert.Equal("OBSERVE", Finding(r, "MODEL_SIGNAL").Action);
        Assert.Null(r.AlertId);

        rig.Ai = new(null);
        var down = await rig.Analyze(Req("card-shadow-2", minute: 5));
        Assert.Equal(("ALLOW", "ShadowUnavailable"), (down.Decision, down.AiStatus));
        Assert.Null(down.MlScore);
        Assert.Equal("INFORMATION", Finding(down, "AI_SHADOW_UNAVAILABLE").Action);
    }

    [Fact]
    public async Task OnlyAdminCanOverridePolicyModeAndReplayIgnoresMissingMode()
    {
        await using var rig = await Rig.Create(EvaluationModes.RulesOnly);
        rig.Ai = new(new(.9, "m-1", "2", .5, "validation_f1_midpoint"));
        var forbidden = await Assert.ThrowsAsync<CodedException>(() => rig.Handle(Req("card-o", mode: EvaluationModes.Hybrid), canOverride: false));
        Assert.Equal((403, "MODE_OVERRIDE_FORBIDDEN"), (forbidden.Status, forbidden.Code));
        Assert.Equal(0, rig.Ai.Calls);
        await using (var db = rig.Open()) Assert.Equal(0, await db.Transactions.CountAsync());

        var same = await rig.Handle(Req("card-o", mode: EvaluationModes.RulesOnly), canOverride: false);
        Assert.Equal((EvaluationModes.RulesOnly, EvaluationModes.SourcePolicy), (same.Mode, same.ModeSource));

        var id = Guid.NewGuid();
        var policy = await rig.Handle(Req("card-p", id: id, minute: 2), canOverride: false);
        Assert.Equal(EvaluationModes.RulesOnly, policy.Mode);
        Assert.Equal(policy.Id, (await rig.Handle(Req("card-p", id: id, minute: 2), canOverride: false)).Id);
        await Assert.ThrowsAsync<ConflictException>(() => rig.Handle(Req("card-p", id: id, minute: 2, mode: EvaluationModes.Hybrid), canOverride: false));

        var admin = await rig.Handle(Req("card-q", mode: EvaluationModes.Hybrid, minute: 4), canOverride: true);
        Assert.Equal((EvaluationModes.Hybrid, EvaluationModes.SourceOverride, "Available"), (admin.Mode, admin.ModeSource, admin.AiStatus));
        Assert.Equal(1, rig.Ai.Calls);
    }

    [Fact]
    public void PolicyValidatorRejectsUnknownEvaluationMode()
    {
        var validator = new UpdateRulePolicyCommandValidator();
        Assert.True(validator.Validate(new UpdateRulePolicyCommand(new RulePolicy { AnalysisStrategy = "RiskSignals", EvaluationMode = "Shadow" }, "admin")).IsValid);
        Assert.False(validator.Validate(new UpdateRulePolicyCommand(new RulePolicy { AnalysisStrategy = "RiskSignals", EvaluationMode = "AiOnly" }, "admin")).IsValid);
    }

    // ② Gom case theo thẻ.

    [Fact]
    public async Task SameCardReviewsJoinOpenCaseAndRaisePriority()
    {
        await using var rig = await Rig.Create();
        var first = await rig.Analyze(Req("card-case", 6000));
        var alert = await rig.AlertOf(first.Id);
        Assert.Equal(("P2", 1L), (alert.Priority, alert.Version));
        var originalDue = alert.DueAt;

        rig.Clock.Now = rig.Clock.Now.AddMinutes(5);
        var second = await rig.Analyze(Req("card-case", 12000, minute: 5));
        Assert.Equal("REVIEW", second.Decision);
        Assert.Equal(alert.Id, second.AlertId);
        var linked = await rig.AlertOf(second.Id);
        Assert.Equal(("P1", 2L), (linked.Priority, linked.Version));
        Assert.Equal(rig.Clock.Now.AddMinutes(15), linked.DueAt);
        Assert.True(linked.DueAt < originalDue);

        await using (var db = rig.Open())
        {
            Assert.Equal(1, await db.Alerts.CountAsync());
            Assert.Equal(1, await db.AlertLinkedTransactions.CountAsync());
            Assert.Single(await db.AlertEvents.Where(e => e.AlertId == alert.Id && e.Type == "TransactionLinked").ToListAsync());
            var page = await new AlertRepository(db).ListAsync(new(Search: second.Id.ToString()), Admin, rig.Clock.Now, default);
            Assert.Equal((alert.Id, 1), (Assert.Single(page.Items).Id, page.Items[0].LinkedTransactions));
            var rows = await new AlertRepository(db).CaseTransactionsAsync(alert.Id, default);
            Assert.Equal([first.Id, second.Id], rows.Select(r => r.TransactionId));
            Assert.True(rows[0].Primary);
            // Backfill chỉ tạo cảnh báo cho giao dịch chưa thuộc case nào.
            await AlertBackfill.RunAsync(db, rig.Clock);
            Assert.Equal(1, await db.Alerts.CountAsync());
        }

        // Case đã đóng không nhận thêm giao dịch; đóng hợp lệ không hạ dấu hiệu hạn mức.
        await rig.Close(linked, "Legitimate");
        var third = await rig.Analyze(Req("card-case", 6000, minute: 30));
        Assert.NotEqual(alert.Id, third.AlertId);
        Assert.Equal("REVIEW", Finding(third, "BUSINESS_LIMIT").Action);
        Assert.Equal("INFORMATION", Finding(third, "TRUSTED_CONTEXT").Action);
    }

    // ① Kết luận đóng cảnh báo sinh danh sách chặn/tin cậy.

    [Fact]
    public async Task FraudClosureBlocksCardAndOnlineDeviceUntilReopened()
    {
        await using var rig = await Rig.Create();
        var cnp = await rig.Analyze(Req("card-fraud", 300, device: "phone-x", channel: CardChannels.CardNotPresent));
        Assert.Equal("REVIEW", Finding(cnp, "CNP_NO_3DS").Action);
        var closed = await rig.Close(await rig.AlertOf(cnp.Id), "Fraud");

        var entries = await rig.Watchlist();
        Assert.Equal(2, entries.Count);
        var card = Assert.Single(entries, e => e.Kind == WatchlistPolicy.KindCard);
        Assert.Equal((WatchlistPolicy.Block, rig.Hasher.Hash("card-fraud"), closed.Id), (card.ListType, card.ValueHash, card.SourceAlertId!.Value));
        Assert.Null(card.ExpiresAt);
        var device = Assert.Single(entries, e => e.Kind == WatchlistPolicy.KindDevice);
        Assert.Equal(rig.Clock.Now.AddDays(WatchlistPolicy.DeviceBlockDays), device.ExpiresAt);

        var reuse = await rig.Analyze(Req("card-fraud", 20, device: "pos-1", minute: 10));
        Assert.Equal("REVIEW", reuse.Decision);
        Assert.Equal("REVIEW", Finding(reuse, "BLOCKLISTED_CARD").Action);
        var urgent = await rig.AlertOf(reuse.Id);
        Assert.NotEqual(closed.Id, urgent.Id);
        Assert.Equal("P1", urgent.Priority);
        var otherCard = await rig.Analyze(Req("card-new", 20, device: "phone-x", channel: CardChannels.CardNotPresent, minute: 11, user: "user-2"));
        Assert.Equal("REVIEW", Finding(otherCard, "BLOCKLISTED_DEVICE").Action);

        await rig.Do(closed, "reopen", Admin, new AlertCommand { RequestId = Guid.NewGuid(), ExpectedVersion = closed.Version, OwnerUserId = 2, Reason = "Chủ thẻ rút lại khiếu nại, cần xem lại." });
        Assert.Empty(await rig.Watchlist());
        Assert.All(await rig.Watchlist(active: false), e => Assert.Equal("Cảnh báo được mở lại; kết luận cũ không còn hiệu lực.", e.RevokeReason));
        var after = await rig.Analyze(Req("card-fraud", 20, device: "pos-1", minute: 20));
        Assert.Equal("ALLOW", after.Decision);
        Assert.DoesNotContain(after.RiskFindings, f => f.Code == "BLOCKLISTED_CARD");
    }

    [Fact]
    public async Task LegitimateClosureTrustsCardDevicePairForContextSignalsOnly()
    {
        await using var rig = await Rig.Create();
        var abroad = await rig.Analyze(Req("card-trip", 50, device: "laptop", channel: CardChannels.CardNotPresent, merchantCountry: "GB"));
        Assert.Equal("REVIEW", Finding(abroad, "CROSS_BORDER_CNP").Action);
        await rig.Close(await rig.AlertOf(abroad.Id), "Legitimate");
        var trust = Assert.Single(await rig.Watchlist());
        Assert.Equal((WatchlistPolicy.KindCardDevice, WatchlistPolicy.Trust), (trust.Kind, trust.ListType));

        var again = await rig.Analyze(Req("card-trip", 60, device: "laptop", channel: CardChannels.CardNotPresent, merchantCountry: "GB", minute: 30));
        Assert.Equal("ALLOW", again.Decision);
        Assert.Equal("OBSERVE", Finding(again, "CROSS_BORDER_CNP").Action);
        Assert.Equal("INFORMATION", Finding(again, "TRUSTED_CONTEXT").Action);

        var otherDevice = await rig.Analyze(Req("card-trip", 60, device: "unknown-pc", channel: CardChannels.CardNotPresent, merchantCountry: "GB", minute: 40));
        Assert.Equal("REVIEW", otherDevice.Decision);
        var no3ds = await rig.Analyze(Req("card-trip", 300, device: "laptop", channel: CardChannels.CardNotPresent, merchantCountry: "GB", minute: 50));
        Assert.Equal("REVIEW", Finding(no3ds, "CNP_NO_3DS").Action);
    }

    // ③ Báo cáo gian lận đến sau.

    [Fact]
    public async Task FraudReportOnAllowedTransactionOpensCaseAndFeedsRecallEstimate()
    {
        await using var rig = await Rig.Create();
        var allowed = await rig.Analyze(Req("card-missed", 40));
        Assert.Equal("ALLOW", allowed.Decision);

        var report = await rig.Report(allowed.Id);
        Assert.Equal("ALLOW", report.DecisionAtReport);
        var alert = await rig.AlertOf(allowed.Id);
        Assert.Equal((AlertPolicy.SourceFraudReport, "P2", report.AlertId), (alert.SourceType, alert.Priority, alert.Id));
        Assert.Equal(report.Id, (await rig.Report(allowed.Id)).Id);
        Assert.Equal((409, "FRAUD_REPORT_EXISTS"), await Status(() => rig.Report(allowed.Id, reference: "CB-0002")));
        Assert.Equal((404, "TRANSACTION_NOT_FOUND"), await Status(() => rig.Report(Guid.NewGuid())));
        await Assert.ThrowsAsync<ArgumentException>(() => rig.Report(allowed.Id, reportedAt: Base.AddDays(-1)));
        await Assert.ThrowsAsync<ValidationException>(() => rig.Report(allowed.Id, source: "Rumor"));
        Assert.Equal(report.Id, (await rig.View(allowed.Id)).FraudReport!.Id);

        var caught = await rig.Analyze(Req("card-caught", 6000, minute: 1, user: "user-3"));
        await rig.Close(await rig.AlertOf(caught.Id), "Fraud");
        Assert.Equal(1, (await rig.Detection()).GetProperty("reports").GetProperty("open").GetInt32());
        await rig.Close(alert, "Fraud");

        var detection = await rig.Detection();
        Assert.Equal((2, 1, 1), (detection.GetProperty("confirmedFraud").GetInt32(), detection.GetProperty("caught").GetInt32(), detection.GetProperty("missed").GetInt32()));
        Assert.Equal(.5, detection.GetProperty("estimatedRecall").GetDouble());
        Assert.Equal((1, 1, 0), (detection.GetProperty("reports").GetProperty("total").GetInt32(), detection.GetProperty("reports").GetProperty("onAllow").GetInt32(), detection.GetProperty("reports").GetProperty("open").GetInt32()));
    }

    [Fact]
    public async Task FraudReportOnTransactionWithOpenAlertAddsEventWithoutNewAlert()
    {
        await using var rig = await Rig.Create();
        var review = await rig.Analyze(Req("card-open", 6000));
        var alert = await rig.AlertOf(review.Id);
        var report = await rig.Report(review.Id);
        Assert.Equal(alert.Id, report.AlertId);
        Assert.Equal("REVIEW", report.DecisionAtReport);
        await using var db = rig.Open();
        Assert.Equal(1, await db.Alerts.CountAsync());
        Assert.Equal(alert.Version + 1, (await db.Alerts.SingleAsync()).Version);
        Assert.Single(await db.AlertEvents.Where(e => e.Type == "FraudReportReceived" && e.ActorUserId == Analyst.Id).ToListAsync());
    }

    [Fact]
    public async Task ShadowDetectionStatsCompareRulesAndAiOnConfirmedFraud()
    {
        await using var rig = await Rig.Create(EvaluationModes.Shadow);
        rig.Ai = new(new(.9, "m-1", "2", .5, "validation_f1_midpoint"));
        var aiOnly = await rig.Analyze(Req("card-s1", 40));
        var both = await rig.Analyze(Req("card-s2", 6000, minute: 1, user: "user-2"));
        rig.Ai = new(new(.1, "m-1", "2", .5, "validation_f1_midpoint"));
        await rig.Analyze(Req("card-s3", 40, minute: 2, user: "user-3"));
        await rig.Report(aiOnly.Id);
        await rig.Close(await rig.AlertOf(aiOnly.Id), "Fraud");
        await rig.Close(await rig.AlertOf(both.Id), "Fraud");

        var shadow = (await rig.Detection()).GetProperty("shadow");
        int N(string name) => shadow.GetProperty(name).GetInt32();
        Assert.Equal((3, 3, 1, 2), (N("total"), N("aiAvailable"), N("ruleFlagged"), N("aiFlagged")));
        Assert.Equal((1, 1, 0), (N("both"), N("aiOnly"), N("ruleOnly")));
        Assert.Equal((2, 1, 2), (N("confirmedFraud"), N("fraudByRules"), N("fraudByAi")));
    }

    // Hiệu quả từng luật đọc kết luận của case cho cả giao dịch đã gom.

    [Fact]
    public async Task RuleEffectivenessUsesCaseResolutionForLinkedTransactionsAndWindow()
    {
        await using var rig = await Rig.Create();
        var first = await rig.Analyze(Req("card-eff", 6000));
        var linked = await rig.Analyze(Req("card-eff", 7000, minute: 5));
        await rig.Analyze(Req("card-other", 40, minute: 6, user: "user-2"));
        await rig.Close(await rig.AlertOf(first.Id), "Fraud");

        await using var db = rig.Open();
        var repo = new FraudRepository(db, rig.Clock);
        var labelled = await repo.LabelledEvaluationsAsync(null, default);
        Assert.Equal(3, labelled.Count);
        Assert.All(labelled.Where(l => l.TransactionId == first.Id || l.TransactionId == linked.Id), l => Assert.Equal(("Closed", "Fraud"), (l.AlertStatus, l.Resolution)));
        Assert.Null(labelled.Single(l => l.TransactionId != first.Id && l.TransactionId != linked.Id).AlertStatus);

        var handler = new RuleEffectivenessQueryHandler(repo, rig.Clock);
        var report = await handler.Handle(new(30), default);
        var limit = Assert.Single(report.Rules, r => r.Code == "BUSINESS_LIMIT");
        Assert.Equal((2, 2, 1d), (limit.ReviewTriggers, limit.Fraud, limit.Precision!.Value));
        Assert.Equal(2, report.ConfirmedFraud);

        rig.Clock.Now = rig.Clock.Now.AddDays(60);
        Assert.Equal(0, (await handler.Handle(new(30), default)).Evaluations);
        Assert.Equal(3, (await handler.Handle(new(0), default)).Evaluations);
        await Assert.ThrowsAsync<ArgumentException>(() => handler.Handle(new(-1), default));
    }

    // Quản trị danh sách chặn thủ công.

    [Fact]
    public async Task OnlyAdminManagesManualBlockEntries()
    {
        await using var rig = await Rig.Create();
        await using var db = rig.Open();
        var service = new WatchlistService(new FraudRepository(db, rig.Clock), rig.Hasher, rig.Clock);
        var request = new WatchlistRequest(WatchlistPolicy.KindCard, " tok_stolen ", "Thẻ được ngân hàng phát hành báo mất.");
        Assert.Equal(403, (await Assert.ThrowsAsync<CodedException>(() => service.AddAsync(request, Analyst, default))).Status);
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(request with { Value = "4111 1111 1111 1111" }, Admin, default));
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(request with { Kind = WatchlistPolicy.KindCardDevice }, Admin, default));

        var entry = await service.AddAsync(request, Admin, default);
        Assert.Equal((rig.Hasher.Hash("tok_stolen"), WatchlistPolicy.Block, (int?)Admin.Id), (entry.ValueHash, entry.ListType, entry.CreatedByUserId));
        Assert.Equal(entry.Id, (await service.AddAsync(request, Admin, default)).Id);
        Assert.Equal(403, (await Assert.ThrowsAsync<CodedException>(() => service.RevokeAsync(entry.Id, new("Không còn cần chặn."), Analyst, default))).Status);
        var revoked = await service.RevokeAsync(entry.Id, new("Ngân hàng đã phát hành thẻ mới."), Admin, default);
        Assert.Equal(rig.Clock.Now, revoked.RevokedAt);
        Assert.Equal(404, (await Assert.ThrowsAsync<CodedException>(() => service.RevokeAsync(entry.Id, new("Thu hồi lần nữa."), Admin, default))).Status);
        Assert.Contains(await db.Audits.Select(a => a.Action).ToListAsync(), a => a == "WATCHLIST_REVOKED");
    }

    private static async Task<(int, string)> Status(Func<Task> action)
    {
        var e = await Assert.ThrowsAsync<CodedException>(action);
        return (e.Status, e.Code);
    }
}
