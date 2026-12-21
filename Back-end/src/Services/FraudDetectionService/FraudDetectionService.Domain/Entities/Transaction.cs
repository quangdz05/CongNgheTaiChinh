namespace FraudDetectionService.Domain;

public sealed class Transaction
{
    public Guid Id
    {
        get; set;
    }
    public string UserId { get; set; } = "";
    public decimal Amount
    {
        get; set;
    }
    public string Currency { get; set; } = CardChannels.Currency;
    public string Merchant { get; set; } = "";
    public string Category { get; set; } = "grocery";
    public string Country { get; set; } = CardChannels.IssuerCountry;
    public string DeviceHash { get; set; } = "";
    public string IpHash { get; set; } = "";
    /// <summary>HMAC của mã thẻ thử nghiệm (token), không bao giờ lưu số thẻ thật.</summary>
    public string CardHash { get; set; } = "";
    /// <summary>CARD_PRESENT (POS chip/contactless) hoặc CARD_NOT_PRESENT (thanh toán trực tuyến).</summary>
    public string Channel { get; set; } = CardChannels.CardPresent;
    /// <summary>Giao dịch không có thẻ đã xác thực 3-D Secure (OTP/sinh trắc) hay chưa.</summary>
    public bool ThreeDsVerified
    {
        get; set;
    }
    /// <summary>Quốc gia của merchant; khác quốc gia phát hành thẻ (US) là giao dịch xuyên biên giới.
    /// Bản ghi cũ không phải USD giữ nguyên MerchantCountry của thời VND (bất biến); chỉ giao dịch USD mới được đánh giá xuyên biên giới.</summary>
    public string MerchantCountry { get; set; } = CardChannels.IssuerCountry;
    public DateTimeOffset Timestamp
    {
        get; set;
    }
    public Evaluation Evaluation { get; set; } = null!;
}
