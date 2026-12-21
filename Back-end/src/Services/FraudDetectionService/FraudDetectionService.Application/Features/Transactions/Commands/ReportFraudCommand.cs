using FluentValidation;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;

namespace FraudDetectionService.Application.Features.Transactions.Commands;

public sealed record FraudReportRequest(string Source, string Reference, string Notes, DateTimeOffset ReportedAt);
public record ReportFraudCommand(Guid TransactionId, FraudReportRequest Report, AlertActor Actor);

public sealed class FraudReportRequestValidator : AbstractValidator<FraudReportRequest>
{
    public FraudReportRequestValidator(DateTimeOffset now)
    {
        RuleFor(x => x.Source).Must(s => FraudReport.Sources.Contains(s))
            .WithMessage("Nguồn báo cáo phải là CardholderDispute, Chargeback, IssuerNotice hoặc Other.");
        RuleFor(x => x.Reference).Must(r => r?.Trim().Length is >= 1 and <= 100).WithMessage("Mã tham chiếu (số hồ sơ khiếu nại/chargeback) dài 1–100 ký tự.");
        RuleFor(x => x.Notes).Must(n => n?.Trim().Length is >= 5 and <= 1000).WithMessage("Ghi chú phải có từ 5 đến 1000 ký tự.");
        RuleFor(x => x.ReportedAt).Must(t => t != default && t <= now.AddMinutes(1)).WithMessage("Ngày báo cáo không được ở tương lai.");
    }
}

/// <summary>Ghi nhận gian lận đến sau (thường là giao dịch ALLOW bị lọt). Báo cáo không tự thành kết luận: nó mở/gắn vào cảnh báo
/// để analyst điều tra và đóng như mọi cảnh báo khác. Nhãn chỉ dùng để giám sát (ước lượng recall), không đưa vào huấn luyện.</summary>
public sealed class ReportFraudCommandHandler(IFraudRepository store, EvaluationGate gate, TimeProvider clock)
{
    public async Task<FraudReport> Handle(ReportFraudCommand command, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await new FraudReportRequestValidator(now).ValidateAndThrowAsync(command.Report, ct);
        var tx = await store.GetAsync(command.TransactionId, ct) ?? throw new CodedException(404, "TRANSACTION_NOT_FOUND", "Không tìm thấy giao dịch.");
        if (command.Report.ReportedAt < tx.Timestamp)
            throw new ArgumentException("Ngày báo cáo không được trước thời điểm giao dịch.");
        // Cùng khóa thẻ với luồng đánh giá để việc gom case theo thẻ không chạy song song.
        using var lease = await gate.EnterAsync([$"id:{tx.Id}", $"card:{tx.CardHash}"], ct);
        var existing = await store.FraudReportAsync(tx.Id, ct);
        if (existing != null)
            return existing.Source == command.Report.Source && existing.Reference == command.Report.Reference.Trim()
                ? existing
                : throw new CodedException(409, "FRAUD_REPORT_EXISTS", "Giao dịch đã có báo cáo gian lận khác. Hãy bổ sung vào cảnh báo hiện có.");
        var report = new FraudReport
        {
            TransactionId = tx.Id, Source = command.Report.Source, Reference = command.Report.Reference.Trim(), Notes = command.Report.Notes.Trim(),
            ReportedAt = command.Report.ReportedAt, CreatedAt = now, CreatedByUserId = command.Actor.Id, DecisionAtReport = tx.Evaluation.Decision
        };
        await store.AddFraudReportAsync(tx, report, command.Actor.Username, ct);
        return report;
    }
}
