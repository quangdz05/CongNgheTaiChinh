namespace FraudDetectionService.Domain;

/// <summary>Danh sách chặn/tin cậy. Giá trị là HMAC như trong giao dịch; không lưu mã thẻ/thiết bị gốc.</summary>
public sealed class WatchlistEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Card, Device hoặc CardDevice (cặp thẻ|thiết bị).</summary>
    public string Kind { get; set; } = WatchlistPolicy.KindCard;
    public string ValueHash { get; set; } = "";
    /// <summary>Block: luôn yêu cầu kiểm tra (P1). Trust: hạ một số dấu hiệu ngữ cảnh xuống theo dõi.</summary>
    public string ListType { get; set; } = WatchlistPolicy.Block;
    public string Reason { get; set; } = "";
    /// <summary>Cảnh báo đã sinh mục này khi đóng; null nếu Admin thêm tay.</summary>
    public Guid? SourceAlertId { get; set; }
    public int? CreatedByUserId { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset? ExpiresAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
    public int? RevokedByUserId { get; set; }
    public string? RevokeReason { get; set; }
    public bool IsActive(DateTimeOffset now) => RevokedAt == null && (ExpiresAt == null || ExpiresAt > now);
}

public sealed record WatchlistSubject(Guid TransactionId, string CardHash, string DeviceHash, string Channel);

public static class WatchlistPolicy
{
    public const string KindCard = "Card";
    public const string KindDevice = "Device";
    public const string KindCardDevice = "CardDevice";
    public const string Block = "Block";
    public const string Trust = "Trust";
    public static readonly string[] Kinds = [KindCard, KindDevice, KindCardDevice];
    public static readonly string[] Lists = [Block, Trust];
    /// <summary>Thiết bị có thể được tái sử dụng hợp lệ (bán lại, máy gia đình) nên chỉ chặn có thời hạn; thẻ bị lộ chặn đến khi thu hồi.</summary>
    public const int DeviceBlockDays = 30;
    public const int TrustDays = 90;
    /// <summary>Dấu hiệu ngữ cảnh được hạ xuống OBSERVE khi cặp thẻ+thiết bị đã được xác nhận hợp lệ. Không bao giờ hạ dấu hiệu dò thẻ,
    /// tần suất, nhiều thẻ một thiết bị, CNP chưa 3-D Secure, hạn mức hay điểm AI.</summary>
    public static readonly string[] TrustableSignals = ["ACCESS_CHANGE", "CROSS_BORDER_CNP", "GEO_MISMATCH"];
    public static string Pair(string cardHash, string deviceHash) => cardHash + "|" + deviceHash;

    /// <summary>Mục sinh tự động khi đóng cảnh báo. Fraud: chặn thẻ và thiết bị trực tuyến (máy POS dùng chung thì không chặn).
    /// Legitimate: tin cậy cặp thẻ+thiết bị. Unknown/Disputed: không sinh gì.</summary>
    public static List<WatchlistEntry> FromClosure(string resolution, IEnumerable<WatchlistSubject> subjects, Guid alertId, int actorUserId, DateTimeOffset now)
    {
        var rows = subjects.Where(s => s.CardHash.Length > 0).ToList();
        var result = new List<WatchlistEntry>();
        WatchlistEntry Entry(string kind, string value, string list, string reason, DateTimeOffset? expires) => new()
        {
            Kind = kind, ValueHash = value, ListType = list, Reason = reason, SourceAlertId = alertId,
            CreatedByUserId = actorUserId, CreatedAt = now, ExpiresAt = expires
        };
        if (resolution == "Fraud")
        {
            foreach (var card in rows.Select(s => s.CardHash).Distinct())
                result.Add(Entry(KindCard, card, Block, "Cảnh báo đóng với kết luận gian lận.", null));
            foreach (var device in rows.Where(s => s.Channel == CardChannels.CardNotPresent && s.DeviceHash.Length > 0).Select(s => s.DeviceHash).Distinct())
                result.Add(Entry(KindDevice, device, Block, "Thiết bị trực tuyến trong cảnh báo đóng với kết luận gian lận.", now.AddDays(DeviceBlockDays)));
        }
        else if (resolution == "Legitimate")
        {
            foreach (var pair in rows.Where(s => s.DeviceHash.Length > 0).Select(s => Pair(s.CardHash, s.DeviceHash)).Distinct())
                result.Add(Entry(KindCardDevice, pair, Trust, "Cảnh báo đóng với kết luận hợp lệ.", now.AddDays(TrustDays)));
        }
        return result;
    }
}
