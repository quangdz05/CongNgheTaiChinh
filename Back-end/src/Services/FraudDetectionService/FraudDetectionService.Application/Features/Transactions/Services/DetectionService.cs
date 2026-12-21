using FraudDetectionService.Domain.Repositories;
using System.Diagnostics;
using System.Text.Json;
using FraudDetectionService.Domain;
namespace FraudDetectionService.Application;

public sealed class DetectionService(IFraudRepository store, IAiClient ai, IPiiHasher hasher, EvaluationGate gate, TimeProvider? clock = null)
{
    private readonly TimeProvider time = clock ?? TimeProvider.System;
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>Trả kết quả đã lưu nếu cùng ID và cùng nội dung; ngược lại null (để validate rồi đánh giá như bình thường).
    /// Chỉ đọc, không ghi, nên không cần khóa EvaluationGate (giao dịch đã lưu là bất biến).</summary>
    public async Task<EvaluationView?> TryReplayAsync(TransactionRequest req, CancellationToken ct)
    {
        if (req.Id is not { } id || req.UserId == null || req.CardId == null || req.DeviceId == null
            || !System.Net.IPAddress.TryParse(req.IpAddress, out var parsedIp))
            return null;
        var existing = await store.GetAsync(id, ct);
        if (existing == null || !SameContent(existing, req, hasher.Hash(req.DeviceId), hasher.Hash(parsedIp.ToString()), hasher.Hash(req.CardId.Trim())))
            return null;
        return await ViewAsync(existing, ct);
    }

    private static bool SameContent(Transaction existing, TransactionRequest req, string deviceHash, string ipHash, string cardHash) =>
        existing.UserId == req.UserId.Trim() && existing.Amount == req.Amount && existing.Currency == req.Currency && existing.Merchant == req.Merchant
        && existing.Category == req.Category && existing.Country == req.Country && existing.DeviceHash == deviceHash && existing.IpHash == ipHash
        && existing.CardHash == cardHash && existing.Channel == req.Channel && existing.ThreeDsVerified == req.ThreeDsVerified
        && existing.MerchantCountry == req.MerchantCountry && (req.Mode == null || existing.Evaluation.Mode == req.Mode)
        && (!req.Timestamp.HasValue || existing.Timestamp == req.Timestamp.Value);

    /// <param name="canOverrideMode">false: req.Mode chỉ được bỏ trống hoặc trùng chính sách (luồng HTTP của Analyst).
    /// true: Admin, demo và kiểm thử được chỉ định chế độ khác; kết quả ghi ModeSource=Override.</param>
    public async Task<EvaluationView> AnalyzeAsync(TransactionRequest req, CancellationToken ct, bool canOverrideMode = true)
    {
        if (!System.Net.IPAddress.TryParse(req.IpAddress, out var parsedIp))
            throw new ArgumentException("Địa chỉ IP không hợp lệ.");
        var canonicalIp = parsedIp.ToString();
        var timestamp = req.Timestamp ?? DateTimeOffset.UtcNow;
        if (timestamp > DateTimeOffset.UtcNow.AddMinutes(1))
            throw new ArgumentException("Thời gian giao dịch không được ở tương lai.");
        var id = req.Id ?? Guid.NewGuid();
        var userId = req.UserId.Trim();
        var deviceHash = hasher.Hash(req.DeviceId);
        var ipHash = hasher.Hash(canonicalIp);
        var cardHash = hasher.Hash(req.CardId.Trim());
        var sw = Stopwatch.StartNew();
        using var lease = await gate.EnterAsync([$"id:{id}", $"user:{userId}", $"device:{deviceHash}", $"ip:{ipHash}", $"card:{cardHash}"], ct);
        {
            var existing = await store.GetAsync(id, ct);
            if (existing != null)
            {
                if (!SameContent(existing, req, deviceHash, ipHash, cardHash))
                    throw new ConflictException("Mã giao dịch đã tồn tại với nội dung khác.");
                return await ViewAsync(existing, ct);
            }
            var p = await store.PolicyAsync(ct);
            if (p.AnalysisStrategy != "RiskSignals")
                throw new ConflictException("Chính sách hiện tại còn dùng chấm điểm cũ. Admin cần chuyển sang RiskSignals trước khi tạo giao dịch mới.");
            var mode = req.Mode ?? p.EvaluationMode;
            var modeSource = req.Mode == null || req.Mode == p.EvaluationMode ? EvaluationModes.SourcePolicy : EvaluationModes.SourceOverride;
            if (modeSource == EvaluationModes.SourceOverride && !canOverrideMode)
                throw new CodedException(403, "MODE_OVERRIDE_FORBIDDEN", $"Chế độ đánh giá do chính sách hệ thống quy định ({p.EvaluationMode}). Chỉ Admin được chỉ định chế độ khác; hãy bỏ trống chế độ.");
            if (!EvaluationModes.All.Contains(mode))
                throw new ArgumentException("Chế độ đánh giá phải là RulesOnly, Shadow hoặc Hybrid.");
            var tx = new Transaction { Id = id, UserId = userId, Amount = req.Amount, Currency = req.Currency, Merchant = req.Merchant, Category = req.Category, Country = req.Country, DeviceHash = deviceHash, IpHash = ipHash, CardHash = cardHash, Channel = req.Channel, ThreeDsVerified = req.ThreeDsVerified, MerchantCountry = req.MerchantCountry, Timestamp = timestamp };
            // History: 24 giờ cho thiết bị/IP/thẻ và hồ sơ 30 ngày của chính người dùng. FeatureBuilder tự lọc 24 giờ,
            // nên feature schema 2 không đổi; hồ sơ 30 ngày chỉ dùng cho baseline của luật (RiskSignalAnalyzer).
            var history = await store.HistoryAsync(timestamp, userId, deviceHash, ipHash, cardHash, ct);
            var features = FeatureBuilder.Build(tx, history);
            var now = time.GetUtcNow();
            // Danh sách chặn/tin cậy là kiểm soát hiện hành: đối chiếu theo thời điểm đánh giá, kết quả lưu bất biến trong dấu hiệu.
            var watchlist = await store.WatchlistMatchesAsync(cardHash, deviceHash, now, ct);
            var rules = RiskSignalAnalyzer.Analyze(tx, history, features, p, watchlist, now);
            AiPrediction? prediction = null;
            if (EvaluationModes.CallsAi(mode))
            {
                prediction = await ai.PredictAsync(id, features, ct);
                prediction = prediction?.IsValid() == true ? prediction with { Explanations = AiPrediction.CleanExplanations(prediction.Explanations) } : null;
            }
            var findings = RiskSignalAnalyzer.WithModel(rules, prediction, mode);
            var decision = RiskSignalAnalyzer.Decision(findings);
            tx.Evaluation = new Evaluation { TransactionId = id, Mode = mode, ModeSource = modeSource, RuleScore = 0, MlScore = prediction?.Score, FinalScore = 0, Decision = decision, AiStatus = AiStatus(mode, prediction), ModelVersion = prediction?.ModelVersion, RuleVersion = p.Version, MatchesJson = "[]", FeaturesJson = JsonSerializer.Serialize(features, Json), FeatureSchemaVersion = FeatureVector.SchemaVersion, PolicyJson = JsonSerializer.Serialize(p, Json), LatencyMs = Math.Round(sw.Elapsed.TotalMilliseconds, 2) };
            tx.Evaluation.AiAssessmentJson = prediction == null ? null : JsonSerializer.Serialize(prediction, Json);
            tx.Evaluation.AnalysisStrategy = p.AnalysisStrategy;
            tx.Evaluation.RiskFindingsJson = JsonSerializer.Serialize(findings, Json);
            await store.AddAsync(tx, ct);
            return await ViewAsync(tx, ct);
        }
    }
    /// <summary>Shadow không bao giờ dùng trạng thái fallback: AI lỗi ở shadow không nâng REVIEW.</summary>
    public static string AiStatus(string mode, AiPrediction? prediction) => mode switch
    {
        EvaluationModes.RulesOnly => "Disabled",
        EvaluationModes.Shadow => prediction == null ? "ShadowUnavailable" : "Shadow",
        _ => prediction == null ? "UnavailableReviewFallback" : "Available"
    };

    public async Task<EvaluationView> ViewAsync(Transaction tx, CancellationToken ct) => new(tx.Id, tx.UserId, tx.Amount, tx.Currency, tx.Merchant, tx.Category, tx.Country, tx.DeviceHash, tx.IpHash, tx.CardHash, tx.Channel, tx.ThreeDsVerified, tx.MerchantCountry, tx.Timestamp, tx.Evaluation.Mode, tx.Evaluation.AnalysisStrategy == "RiskSignals" ? null : tx.Evaluation.RuleScore, tx.Evaluation.MlScore, tx.Evaluation.AnalysisStrategy == "RiskSignals" ? null : tx.Evaluation.FinalScore, tx.Evaluation.Decision, tx.Evaluation.AiStatus, tx.Evaluation.ModelVersion, tx.Evaluation.RuleVersion, tx.Evaluation.LatencyMs, JsonSerializer.Deserialize<List<RuleMatch>>(tx.Evaluation.MatchesJson, Json)!, JsonSerializer.Deserialize<FeatureVector>(tx.Evaluation.FeaturesJson, Json)!, await store.ReviewsAsync(tx.Id, ct), tx.Evaluation.AnalysisStrategy, JsonSerializer.Deserialize<List<RiskFinding>>(tx.Evaluation.RiskFindingsJson, Json)!, tx.Evaluation.FeatureSchemaVersion, tx.Evaluation.AiAssessmentJson == null ? null : JsonSerializer.Deserialize<AiPrediction>(tx.Evaluation.AiAssessmentJson, Json),
        tx.Evaluation.ModeSource, await store.AlertIdForTransactionAsync(tx.Id, ct), await store.FraudReportAsync(tx.Id, ct));
}
