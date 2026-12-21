using FluentValidation;
using FraudDetectionService.Application.Features.Transactions.Commands;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;

namespace FraudDetectionService.Application;

/// <summary>Admin thêm tay chỉ được mục chặn thẻ/thiết bị; mục tin cậy chỉ sinh khi đóng cảnh báo hợp lệ có bằng chứng.</summary>
public sealed record WatchlistRequest(string Kind, string Value, string Reason, DateTimeOffset? ExpiresAt = null);
public sealed record WatchlistRevokeRequest(string Reason);

public sealed class WatchlistRequestValidator : AbstractValidator<WatchlistRequest>
{
    public WatchlistRequestValidator(DateTimeOffset now)
    {
        RuleFor(x => x.Kind).Must(k => k is WatchlistPolicy.KindCard or WatchlistPolicy.KindDevice)
            .WithMessage("Chỉ thêm tay được mục chặn thẻ (Card) hoặc thiết bị (Device).");
        RuleFor(x => x.Value).NotEmpty().WithMessage("Giá trị là bắt buộc.");
        RuleFor(x => x.Value).Length(4, 64).WithMessage("Mã thẻ thử nghiệm dài 4–64 ký tự.")
            .Must(v => !AnalyzeTransactionCommandValidator.LooksLikeRealCardNumber(v)).WithMessage(AnalyzeTransactionCommandValidator.RealCardMessage)
            .When(x => x.Kind == WatchlistPolicy.KindCard);
        RuleFor(x => x.Value).MaximumLength(100).WithMessage("Mã thiết bị tối đa 100 ký tự.").When(x => x.Kind == WatchlistPolicy.KindDevice);
        RuleFor(x => x.Reason).Must(r => r?.Trim().Length is >= 5 and <= 500).WithMessage("Lý do phải có từ 5 đến 500 ký tự.");
        RuleFor(x => x.ExpiresAt).Must(e => e == null || (e > now && e <= now.AddDays(365)))
            .WithMessage("Hạn hiệu lực phải sau hiện tại và không quá 365 ngày.");
    }
}

public sealed class WatchlistService(IFraudRepository store, IPiiHasher hasher, TimeProvider clock)
{
    public Task<List<WatchlistEntry>> ListAsync(bool? active, Guid? sourceAlertId, CancellationToken ct) => store.WatchlistAsync(active, sourceAlertId, clock.GetUtcNow(), ct);

    public async Task<WatchlistEntry> AddAsync(WatchlistRequest request, AlertActor actor, CancellationToken ct)
    {
        if (!actor.IsAdmin) throw new CodedException(403, "WATCHLIST_FORBIDDEN", "Chỉ Admin được thêm mục danh sách chặn.");
        var now = clock.GetUtcNow();
        await new WatchlistRequestValidator(now).ValidateAndThrowAsync(request, ct);
        // Băm giống DetectionService: mã thẻ bỏ khoảng trắng hai đầu, mã thiết bị giữ nguyên.
        var hash = request.Kind == WatchlistPolicy.KindCard ? hasher.Hash(request.Value.Trim()) : hasher.Hash(request.Value);
        return await store.AddWatchlistAsync(new WatchlistEntry
        {
            Kind = request.Kind, ValueHash = hash, ListType = WatchlistPolicy.Block, Reason = request.Reason.Trim(),
            CreatedByUserId = actor.Id, CreatedAt = now, ExpiresAt = request.ExpiresAt
        }, actor.Username, ct);
    }

    public async Task<WatchlistEntry> RevokeAsync(Guid id, WatchlistRevokeRequest request, AlertActor actor, CancellationToken ct)
    {
        if (!actor.IsAdmin) throw new CodedException(403, "WATCHLIST_FORBIDDEN", "Chỉ Admin được thu hồi mục danh sách chặn/tin cậy.");
        var reason = request.Reason?.Trim() ?? "";
        if (reason.Length is < 5 or > 500) throw new ArgumentException("Lý do thu hồi phải có từ 5 đến 500 ký tự.");
        return await store.RevokeWatchlistAsync(id, actor.Id, actor.Username, reason, clock.GetUtcNow(), ct)
            ?? throw new CodedException(404, "WATCHLIST_NOT_FOUND", "Không tìm thấy mục còn hiệu lực để thu hồi.");
    }
}
