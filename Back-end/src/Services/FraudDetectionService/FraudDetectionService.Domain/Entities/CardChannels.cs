namespace FraudDetectionService.Domain;

/// <summary>Hằng số nghiệp vụ giao dịch thẻ tín dụng; Python features.py dùng cùng giá trị.</summary>
public static class CardChannels
{
    public const string CardPresent = "CARD_PRESENT";
    public const string CardNotPresent = "CARD_NOT_PRESENT";
    /// <summary>Thẻ trong phạm vi đề tài do tổ chức tại Mỹ phát hành, giao dịch bằng USD (khớp dữ liệu IEEE-CIS).</summary>
    public const string IssuerCountry = "US";
    public const string Currency = "USD";
    /// <summary>Giao dịch dò thẻ (card testing) thường là các khoản rất nhỏ; ngưỡng cố định của feature schema 2 (USD).</summary>
    public const decimal SmallAmount = 5;
    public static readonly string[] All = [CardPresent, CardNotPresent];
    public static readonly string[] Categories = ["grocery", "restaurant", "fuel", "electronics", "travel", "jewelry", "digital_goods", "crypto", "gambling", "other"];
}
