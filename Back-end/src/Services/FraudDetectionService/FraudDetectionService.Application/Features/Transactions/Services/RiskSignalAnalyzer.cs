using FraudDetectionService.Domain;
using System.Globalization;

namespace FraudDetectionService.Application;

public static class RiskSignalAnalyzer
{
    /// <summary>Hồ sơ cá nhân dùng làm baseline của luật (độ lệch giá trị, đỉnh tần suất). Feature AI vẫn dùng 24 giờ.</summary>
    public const int ProfileDays = 30;
    /// <summary>Độ lệch tuyệt đối tối thiểu để luật độ lệch giá trị có ý nghĩa: max(10 USD, 25% trung bình).</summary>
    public const decimal MaterialDeviationFloor = 10;
    public const double MaterialDeviationRatio = .25;

    public static List<RiskFinding> Analyze(Transaction tx, IEnumerable<Transaction> history, FeatureVector f, RulePolicy p,
        IReadOnlyList<WatchlistEntry>? watchlist = null, DateTimeOffset? now = null)
    {
        var findings = new List<RiskFinding>();
        void Add(string code, string group, string title, string evidence, string action = "REVIEW") =>
            findings.Add(new(code, group, title, evidence, "rule", action));
        var rows = history.Where(t => t.Timestamp < tx.Timestamp).ToList();
        var prior = rows.Where(t => t.Timestamp >= tx.Timestamp.AddHours(-24)).ToList();
        var own = prior.Where(t => t.UserId == tx.UserId).OrderBy(t => t.Timestamp).ToList();
        var profile = rows.Where(t => t.UserId == tx.UserId && t.Timestamp >= tx.Timestamp.AddDays(-ProfileDays)).OrderBy(t => t.Timestamp).ToList();
        var mature = profile.Count >= p.MinimumHistory;
        if (!mature)
            findings.Add(new("LIMITED_HISTORY", "data_quality", "Chưa đủ lịch sử cá nhân",
                $"Có {profile.Count}/{p.MinimumHistory} giao dịch trước đó trong {ProfileDays} ngày. Chưa đánh giá độ lệch giá trị theo lịch sử cá nhân; vẫn kiểm tra các dấu hiệu khác.", "data", "INFORMATION"));

        if (p.AmountEnabled && tx.Amount >= p.HighAmount)
            Add("BUSINESS_LIMIT", "value", "Vượt hạn mức kiểm tra nghiệp vụ",
                $"Giá trị {tx.Amount:N2} USD ≥ hạn mức do quản trị viên đặt {p.HighAmount:N2} USD. Đây là hạn mức vận hành, chưa phải bằng chứng gian lận.");
        if (p.UnusualEnabled && mature)
        {
            // Cùng công thức z-score với feature (sàn độ lệch chuẩn 1 USD) nhưng trên hồ sơ 30 ngày, và thêm điều kiện
            // độ lệch tuyệt đối đủ lớn để thay đổi nhỏ (45,90 → 48,50 USD) với lịch sử rất đều không bị REVIEW.
            var amounts = profile.Select(t => (double)t.Amount).ToList();
            var mean = amounts.Average();
            var std = amounts.Count < 2 ? 1 : Math.Sqrt(amounts.Average(a => Math.Pow(a - mean, 2)));
            var z = Math.Clamp(((double)tx.Amount - mean) / Math.Max(std, 1), -10, 10);
            var deviation = (double)tx.Amount - mean;
            var material = Math.Max((double)MaterialDeviationFloor, MaterialDeviationRatio * mean);
            if (z >= p.AmountDeviationThreshold && deviation >= material)
                Add("AMOUNT_DEVIATION", "value", "Giá trị lệch lịch sử cá nhân",
                    $"z-score = {z.ToString("F2", CultureInfo.InvariantCulture)} ≥ {p.AmountDeviationThreshold.ToString(CultureInfo.InvariantCulture)} và cao hơn trung bình {mean.ToString("N2", CultureInfo.InvariantCulture)} USD "
                    + $"{deviation.ToString("N2", CultureInfo.InvariantCulture)} USD (≥ {material.ToString("N2", CultureInfo.InvariantCulture)} USD); tham chiếu {profile.Count} giao dịch trước đó trong {ProfileDays} ngày. Cần kiểm tra mục đích giao dịch.");
        }

        if (p.VelocityEnabled)
        {
            var start = tx.Timestamp.AddSeconds(-p.BurstWindowSeconds);
            var count = own.Count(t => t.Timestamp >= start) + 1;
            var baseline = profile.Where(t => t.Timestamp < start).ToList();
            var peak = PeakCount(baseline, p.BurstWindowSeconds);
            var enoughBaseline = baseline.Count >= p.MinimumHistory;
            if (count >= p.BurstCount && (!enoughBaseline || count > peak))
                Add("RAPID_SEQUENCE", "frequency", "Chuỗi giao dịch liên tiếp",
                    $"{count} giao dịch trong {p.BurstWindowSeconds} giây (gồm giao dịch này), ngưỡng cấu hình {p.BurstCount}. " +
                    (enoughBaseline ? $"Cao hơn mức cao nhất {peak} giao dịch/cửa sổ trong hồ sơ {ProfileDays} ngày trước chuỗi hiện tại."
                    : $"Chỉ có {baseline.Count}/{p.MinimumHistory} giao dịch tham chiếu trước chuỗi; chưa đủ cơ sở kết luận tần suất bất thường."));
        }
        var cardNotPresent = tx.Channel == CardChannels.CardNotPresent;
        if (p.DeviceEnabled)
        {
            if (own.Count > 0 && f.IsNewDevice == 1 && f.IsNewLocation == 1)
                Add("ACCESS_CHANGE", "context", "Đổi thiết bị và quốc gia",
                    $"Cả thiết bị và quốc gia {tx.Country} chưa xuất hiện trong {own.Count} giao dịch trước đó của người dùng trong 24 giờ; cần xác minh thay đổi truy cập.");
            var deviceUsers = prior.Where(t => t.DeviceHash == tx.DeviceHash).Select(t => t.UserId).Append(tx.UserId).Distinct().Count();
            var ipUsers = prior.Where(t => t.IpHash == tx.IpHash).Select(t => t.UserId).Append(tx.UserId).Distinct().Count();
            // Giao dịch có thẻ: "thiết bị" là máy POS của merchant, nhiều khách dùng chung là bình thường.
            if (cardNotPresent && deviceUsers >= p.SharedDeviceUsers)
                Add("SHARED_DEVICE", "linkage", "Nhiều người dùng chung thiết bị",
                    $"{deviceUsers} người dùng phân biệt dùng cùng mã thiết bị trong 24 giờ (gồm người dùng này), ngưỡng {p.SharedDeviceUsers}. Cần xác minh quan hệ giữa các tài khoản.");
            if (ipUsers >= p.SharedIpUsers)
                Add("SHARED_IP", "linkage", "Nhiều người dùng chung IP",
                    $"{ipUsers} người dùng phân biệt dùng cùng IP trong 24 giờ, ngưỡng {p.SharedIpUsers}. IP chung có thể do mạng công cộng hoặc NAT; dấu hiệu này riêng lẻ chỉ để theo dõi.", "OBSERVE");
        }
        if (p.CardEnabled && tx.CardHash.Length > 0)
            AnalyzeCard(tx, prior, p, Add);
        if (watchlist is { Count: > 0 })
            ApplyWatchlist(findings, tx, watchlist, now ?? DateTimeOffset.UtcNow);
        return findings.Select(RiskRuleReferences.Annotate).ToList();
    }

    /// <summary>Chặn luôn thắng tin cậy. Tin cậy chỉ hạ các dấu hiệu ngữ cảnh (WatchlistPolicy.TrustableSignals) xuống OBSERVE.</summary>
    private static void ApplyWatchlist(List<RiskFinding> findings, Transaction tx, IReadOnlyList<WatchlistEntry> watchlist, DateTimeOffset now)
    {
        var active = watchlist.Where(w => w.IsActive(now)).ToList();
        var card = tx.CardHash.Length == 0 ? null : active.FirstOrDefault(w => w.ListType == WatchlistPolicy.Block && w.Kind == WatchlistPolicy.KindCard && w.ValueHash == tx.CardHash);
        var device = tx.DeviceHash.Length == 0 ? null : active.FirstOrDefault(w => w.ListType == WatchlistPolicy.Block && w.Kind == WatchlistPolicy.KindDevice && w.ValueHash == tx.DeviceHash);
        if (card != null)
            findings.Add(new("BLOCKLISTED_CARD", "watchlist", "Thẻ nằm trong danh sách chặn", WatchlistEvidence(card) + " Cần xác minh với chủ thẻ; không tự chấp nhận.", "watchlist", "REVIEW"));
        if (device != null)
            findings.Add(new("BLOCKLISTED_DEVICE", "watchlist", "Thiết bị nằm trong danh sách chặn", WatchlistEvidence(device) + " Thiết bị từng dùng trong vụ gian lận đã xác nhận.", "watchlist", "REVIEW"));
        if (card != null || device != null || tx.CardHash.Length == 0 || tx.DeviceHash.Length == 0)
            return;
        var trust = active.FirstOrDefault(w => w.ListType == WatchlistPolicy.Trust && w.Kind == WatchlistPolicy.KindCardDevice && w.ValueHash == WatchlistPolicy.Pair(tx.CardHash, tx.DeviceHash));
        if (trust == null)
            return;
        var lowered = 0;
        for (var i = 0; i < findings.Count; i++)
            if (findings[i].Action == "REVIEW" && WatchlistPolicy.TrustableSignals.Contains(findings[i].Code))
            {
                findings[i] = findings[i] with { Action = "OBSERVE", Evidence = findings[i].Evidence + " Hạ xuống theo dõi vì cặp thẻ và thiết bị đã được xác nhận hợp lệ." };
                lowered++;
            }
        findings.Add(new("TRUSTED_CONTEXT", "watchlist", "Cặp thẻ và thiết bị đã được xác nhận hợp lệ",
            WatchlistEvidence(trust) + $" Đã hạ {lowered} dấu hiệu ngữ cảnh xuống theo dõi; các dấu hiệu dò thẻ, tần suất, 3-D Secure, hạn mức và AI không bị ảnh hưởng.",
            "watchlist", "INFORMATION"));
    }

    private static string WatchlistEvidence(WatchlistEntry w) =>
        (w.SourceAlertId is { } alert ? $"Mục sinh từ cảnh báo {alert}" : "Mục do Admin thêm")
        + $" ngày {w.CreatedAt.UtcDateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}: {w.Reason}"
        + (w.ExpiresAt is { } until ? $" Hiệu lực đến {until.UtcDateTime.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}." : "");

    private static void AnalyzeCard(Transaction tx, List<Transaction> prior, RulePolicy p, Action<string, string, string, string, string> add)
    {
        var hourAgo = tx.Timestamp.AddHours(-1);
        var card = prior.Where(t => t.CardHash == tx.CardHash).ToList();
        var probes = card.Count(t => t.Timestamp >= hourAgo && t.Amount <= CardChannels.SmallAmount);
        if (probes + 1 >= p.CardTestingCount)
            add("CARD_TESTING", "card", "Nghi dò thẻ (card testing)",
                $"Thẻ có {probes} giao dịch nhỏ (≤ {CardChannels.SmallAmount:N2} USD) trong 1 giờ trước giao dịch {tx.Amount:N2} USD; tổng {probes + 1} giao dịch, ngưỡng {p.CardTestingCount}. Kẻ gian thường thử thẻ bằng khoản nhỏ trước khi chi tiêu lớn.", "REVIEW");
        var hourly = card.Count(t => t.Timestamp >= hourAgo) + 1;
        if (hourly >= p.CardVelocityCount)
            add("CARD_VELOCITY", "card", "Tần suất dùng thẻ bất thường",
                $"Thẻ có {hourly} giao dịch trong 1 giờ (gồm giao dịch này), ngưỡng {p.CardVelocityCount}. Thẻ bị lộ thường bị chi tiêu dồn dập trước khi chủ thẻ phát hiện; cần xác minh với chủ thẻ.", "REVIEW");
        if (tx.Channel != CardChannels.CardNotPresent)
            return;
        var cards = prior.Where(t => t.DeviceHash == tx.DeviceHash && t.CardHash.Length > 0).Select(t => t.CardHash).Append(tx.CardHash).Distinct().Count();
        if (cards >= p.CardsPerDevice)
            add("MULTI_CARD_DEVICE", "card", "Nhiều thẻ trên một thiết bị",
                $"{cards} thẻ phân biệt dùng trên cùng thiết bị trong 24 giờ (gồm thẻ này), ngưỡng {p.CardsPerDevice}. Có thể là thiết bị dùng thẻ đánh cắp hàng loạt; cần xác minh chủ thẻ.", "REVIEW");
        if (!tx.ThreeDsVerified && tx.Amount >= p.CnpReviewAmount)
            add("CNP_NO_3DS", "card", "Thanh toán trực tuyến chưa xác thực 3-D Secure",
                $"Giao dịch không có thẻ {tx.Amount:N2} USD ≥ {p.CnpReviewAmount:N2} USD nhưng chưa xác thực chủ thẻ (OTP/sinh trắc). Cần xác minh với chủ thẻ trước khi chấp nhận.", "REVIEW");
        if (tx.MerchantCountry != CardChannels.IssuerCountry)
            add("CROSS_BORDER_CNP", "card", "Thanh toán trực tuyến xuyên biên giới",
                tx.ThreeDsVerified
                    ? $"Merchant tại {tx.MerchantCountry}, thẻ phát hành tại {CardChannels.IssuerCountry}; đã xác thực 3-D Secure nên chỉ theo dõi."
                    : $"Merchant tại {tx.MerchantCountry}, thẻ phát hành tại {CardChannels.IssuerCountry} và chưa xác thực 3-D Secure. Thẻ bị lộ thường được dùng ở merchant nước ngoài.",
                tx.ThreeDsVerified ? "OBSERVE" : "REVIEW");
        if (tx.Country != tx.MerchantCountry && tx.Country != CardChannels.IssuerCountry)
            add("GEO_MISMATCH", "card", "Quốc gia truy cập khác quốc gia merchant",
                $"Thanh toán trực tuyến truy cập từ {tx.Country}, merchant tại {tx.MerchantCountry}, thẻ phát hành tại {CardChannels.IssuerCountry}. Có thể do đi du lịch hoặc VPN; dấu hiệu này riêng lẻ chỉ để theo dõi.", "OBSERVE");
    }

    public static List<RiskFinding> WithModel(IEnumerable<RiskFinding> rules, AiPrediction? prediction, string mode)
    {
        var findings = rules.Where(f => f.Source != "model").ToList();
        if (mode == EvaluationModes.Shadow)
        {
            // Shadow: AI được chấm và lưu để so sánh, nhưng chỉ ở mức OBSERVE/INFORMATION nên không đổi quyết định của luật.
            if (prediction?.IsValid() != true)
                findings.Add(new("AI_SHADOW_UNAVAILABLE", "data_quality", "AI chạy shadow không khả dụng", "Chế độ shadow: không nhận được điểm AI. Quyết định vẫn theo luật như bình thường.", "model", "INFORMATION"));
            else if (prediction.Score >= prediction.DecisionThreshold)
                findings.Add(new("MODEL_SIGNAL", "model", "Điểm mô hình vượt ngưỡng (shadow)",
                    $"Điểm AI {prediction.Score:F4} ≥ ngưỡng validation {prediction.DecisionThreshold:F4}; mô hình {prediction.ModelVersion}. Chế độ shadow: chỉ ghi nhận để so sánh luật với AI, không ảnh hưởng quyết định.", "model", "OBSERVE"));
            return findings.Select(f => f.References == null ? RiskRuleReferences.Annotate(f) : f).ToList();
        }
        if (mode != EvaluationModes.Hybrid) return findings;
        if (prediction?.IsValid() != true)
            findings.Add(new("AI_UNAVAILABLE", "data_quality", "Chưa nhận được đánh giá AI", "Đã chọn Hybrid nhưng AI không khả dụng. Chuyển kiểm tra thủ công.", "model", "REVIEW"));
        else if (prediction.Score >= prediction.DecisionThreshold)
            findings.Add(new("MODEL_SIGNAL", "model", "Điểm mô hình vượt ngưỡng kiểm tra",
                $"Điểm AI {prediction.Score:F4} ≥ ngưỡng validation {prediction.DecisionThreshold:F4}; phương pháp {prediction.ThresholdMethod}. Mô hình {prediction.ModelVersion} chỉ phân loại nhị phân, không xác định loại gian lận. Điểm chưa được hiệu chuẩn cho vận hành thực tế.", "model", "REVIEW"));
        return findings.Select(f => f.References == null ? RiskRuleReferences.Annotate(f) : f).ToList();
    }

    public static string Decision(IEnumerable<RiskFinding> findings) => findings.Any(f => f.Action == "REVIEW") ? "REVIEW" : "ALLOW";

    private static int PeakCount(List<Transaction> rows, int seconds)
    {
        var peak = 0;
        for (int left = 0, right = 0; right < rows.Count; right++)
        {
            while (rows[left].Timestamp < rows[right].Timestamp.AddSeconds(-seconds)) left++;
            peak = Math.Max(peak, right - left + 1);
        }
        return peak;
    }
}
