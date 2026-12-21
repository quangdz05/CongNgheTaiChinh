using FluentValidation;
using FraudDetectionService.Domain;
namespace FraudDetectionService.Application.Features.Transactions.Commands;

/// <param name="CanOverrideMode">Chỉ Admin: được chỉ định chế độ đánh giá khác chính sách (kiểm thử, đối chiếu).</param>
public record AnalyzeTransactionCommand(TransactionRequest Transaction, bool CanOverrideMode = false);
public sealed class AnalyzeTransactionCommandValidator : AbstractValidator<AnalyzeTransactionCommand>
{
    /// <summary>Mốc sớm nhất được nhận. Không dùng cửa sổ trượt ngắn (vd 90 ngày) vì script kiểm thử tích hợp
    /// (alert_check, regression_check, alert_ui_check) gửi mốc cố định 2026-01-02; mốc cố định chặn dữ liệu vô nghĩa (năm 0001, 1970).</summary>
    public static readonly DateTimeOffset EarliestTimestamp = new(2020, 1, 1, 0, 0, 0, TimeSpan.Zero);
    public const string RealCardMessage = "Không nhập số thẻ thật. Dùng mã thử nghiệm, ví dụ tok_demo_01.";

    public AnalyzeTransactionCommandValidator(TimeProvider? clock = null)
    {
        var time = clock ?? TimeProvider.System;
        RuleFor(c => c.Transaction.UserId).NotEmpty().WithMessage("Mã người dùng là bắt buộc.")
            .MaximumLength(80).WithMessage("Mã người dùng tối đa 80 ký tự.");
        RuleFor(c => c.Transaction.Amount).GreaterThan(0).WithMessage("Số tiền USD phải lớn hơn 0.")
            .LessThanOrEqualTo(10_000_000).WithMessage("Số tiền USD tối đa 10.000.000.")
            .PrecisionScale(12, 2, true).WithMessage("Số tiền USD có tối đa 2 chữ số thập phân.");
        RuleFor(c => c.Transaction.Currency).Equal(CardChannels.Currency)
            .WithMessage("Hệ thống chỉ nhận giao dịch thẻ bằng USD.");
        RuleFor(c => c.Transaction.Merchant).NotEmpty().WithMessage("Tên merchant là bắt buộc.")
            .MaximumLength(80).WithMessage("Tên merchant tối đa 80 ký tự.");
        RuleFor(c => c.Transaction.Category).Must(x => CardChannels.Categories.Contains(x))
            .WithMessage("Nhóm merchant không thuộc danh sách hỗ trợ.");
        RuleFor(c => c.Transaction.CardId).NotEmpty().WithMessage("Mã thẻ thử nghiệm là bắt buộc.")
            .Length(4, 64).WithMessage("Mã thẻ thử nghiệm dài 4–64 ký tự.")
            .Must(x => !LooksLikeRealCardNumber(x)).WithMessage(RealCardMessage);
        RuleFor(c => c.Transaction.Channel).Must(x => CardChannels.All.Contains(x))
            .WithMessage("Kênh giao dịch phải là CARD_PRESENT hoặc CARD_NOT_PRESENT.");
        RuleFor(c => c.Transaction.MerchantCountry).Must(CountryCodes.IsValid)
            .WithMessage("Quốc gia merchant phải là mã ISO 3166-1 alpha-2 viết hoa, ví dụ US.");
        RuleFor(c => c.Transaction.ThreeDsVerified).Equal(false)
            .When(c => c.Transaction.Channel == CardChannels.CardPresent)
            .WithMessage("3-D Secure chỉ áp dụng cho giao dịch không có thẻ (CARD_NOT_PRESENT).");
        RuleFor(c => c.Transaction.DeviceId).NotEmpty().WithMessage("Mã thiết bị là bắt buộc.")
            .MaximumLength(100).WithMessage("Mã thiết bị tối đa 100 ký tự.");
        RuleFor(c => c.Transaction.Country).Must(CountryCodes.IsValid)
            .WithMessage("Quốc gia truy cập phải là mã ISO 3166-1 alpha-2 viết hoa, ví dụ US.");
        RuleFor(c => c.Transaction.IpAddress).Must(x => System.Net.IPAddress.TryParse(x, out _))
            .WithMessage("Địa chỉ IP không hợp lệ.");
        RuleFor(c => c.Transaction.Timestamp)
            .Must(t => t == null || t.Value >= EarliestTimestamp)
            .WithMessage($"Thời gian giao dịch không được trước {EarliestTimestamp:yyyy-MM-dd} (UTC).")
            .Must(t => t == null || t.Value <= time.GetUtcNow().AddMinutes(1))
            .WithMessage("Thời gian giao dịch không được ở tương lai.");
        RuleFor(c => c.Transaction.Mode).Must(x => x == null || EvaluationModes.All.Contains(x))
            .WithMessage("Chế độ đánh giá phải là RulesOnly, Shadow hoặc Hybrid (bỏ trống để theo chính sách).");
    }

    /// <summary>Sau khi bỏ khoảng trắng/gạch nối, chuỗi 12–19 chữ số thỏa Luhn được coi là số thẻ thật (PAN).</summary>
    public static bool LooksLikeRealCardNumber(string? value)
    {
        if (string.IsNullOrEmpty(value)) return false;
        var digits = value.Where(c => c is not (' ' or '-')).ToArray();
        if (digits.Length is < 12 or > 19 || !digits.All(char.IsAsciiDigit)) return false;
        var sum = 0;
        for (var i = 0; i < digits.Length; i++)
        {
            var d = digits[^(i + 1)] - '0';
            if (i % 2 == 1 && (d *= 2) > 9) d -= 9;
            sum += d;
        }
        return sum % 10 == 0;
    }
}
public sealed class AnalyzeTransactionCommandHandler(DetectionService detection)
{
    public async Task<EvaluationView> Handle(AnalyzeTransactionCommand command, CancellationToken ct)
    {
        // Idempotency trước validation: gửi lại đúng ID và đúng nội dung (kể cả giao dịch cũ bằng VND) trả kết quả đã lưu.
        var replay = await detection.TryReplayAsync(command.Transaction, ct);
        if (replay != null) return replay;
        await new AnalyzeTransactionCommandValidator().ValidateAndThrowAsync(command, ct);
        return await detection.AnalyzeAsync(command.Transaction, ct, command.CanOverrideMode);
    }
}
