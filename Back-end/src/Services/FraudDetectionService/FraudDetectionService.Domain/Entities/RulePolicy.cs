namespace FraudDetectionService.Domain;

public sealed class RulePolicy
{
    public int Id { get; set; } = 1;
    public int Version { get; set; } = 1;
    public string AnalysisStrategy { get; set; } = "LegacyScore";
    /// <summary>RulesOnly, Shadow hoặc Hybrid; áp cho mọi giao dịch mới. Chỉ Admin được chỉ định chế độ khác cho từng giao dịch.</summary>
    public string EvaluationMode { get; set; } = EvaluationModes.RulesOnly;
    public int BurstWindowSeconds { get; set; } = 60;
    public int BurstCount { get; set; } = 3;
    /// <summary>Số giao dịch tối thiểu của người dùng trong hồ sơ 30 ngày để so độ lệch giá trị và tần suất với lịch sử cá nhân.</summary>
    public int MinimumHistory { get; set; } = 5;
    public double AmountDeviationThreshold { get; set; } = 2.5;
    public int SharedIpUsers { get; set; } = 5;
    public decimal HighAmount { get; set; } = 5_000;
    public decimal CriticalAmount { get; set; } = 10_000;
    public int VelocityCount { get; set; } = 10;
    public int SharedDeviceUsers { get; set; } = 3;
    public double ReviewThreshold { get; set; } = .4;
    public double BlockThreshold { get; set; } = .8;
    public double MlWeight { get; set; } = .5;
    public bool AmountEnabled { get; set; } = true;
    public bool VelocityEnabled { get; set; } = true;
    public bool DeviceEnabled { get; set; } = true;
    public bool UnusualEnabled { get; set; } = true;
    /// <summary>Bật nhóm dấu hiệu riêng của thẻ: dò thẻ, nhiều thẻ trên một thiết bị, CNP chưa xác thực, xuyên biên giới.</summary>
    public bool CardEnabled { get; set; } = true;
    /// <summary>Số giao dịch nhỏ (≤ 5 USD) trên cùng thẻ trong 1 giờ, gồm giao dịch hiện tại, để nghi dò thẻ.</summary>
    public int CardTestingCount { get; set; } = 4;
    /// <summary>Số thẻ phân biệt dùng trên cùng thiết bị trong 24 giờ, gồm thẻ hiện tại.</summary>
    public int CardsPerDevice { get; set; } = 3;
    /// <summary>Giao dịch không có thẻ, chưa xác thực 3-D Secure, từ mức này trở lên cần kiểm tra.</summary>
    public decimal CnpReviewAmount { get; set; } = 200;
    /// <summary>Số giao dịch trên cùng thẻ trong 1 giờ, gồm giao dịch hiện tại, để nghi tần suất thẻ bất thường (CARD_VELOCITY).</summary>
    public int CardVelocityCount { get; set; } = 6;
    public string UpdatedBy { get; set; } = "system";
}
