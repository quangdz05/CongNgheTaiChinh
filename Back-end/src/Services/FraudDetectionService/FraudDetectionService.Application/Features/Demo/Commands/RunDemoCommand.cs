using FluentValidation;
using FraudDetectionService.Domain;

namespace FraudDetectionService.Application.Features.Demo.Commands;

/// <param name="Mode">null = theo chính sách; chỉ Admin được chỉ định chế độ khác chính sách.</param>
public record RunDemoCommand(string? Mode, int? OwnerUserId, AlertActor Actor);
public record DemoResult(string Run, int Count, IReadOnlyList<EvaluationView> Results);
public sealed class RunDemoCommandValidator : AbstractValidator<RunDemoCommand>
{
    public RunDemoCommandValidator()
    {
        RuleFor(x => x.Mode).Must(mode => mode == null || EvaluationModes.All.Contains(mode)).WithMessage("Chế độ không hợp lệ.");
        RuleFor(x => x.OwnerUserId).NotNull().WithMessage("Hãy chọn analyst phụ trách.").GreaterThan(0).WithMessage("Hãy chọn analyst phụ trách.");
    }
}

public sealed class RunDemoCommandHandler(DetectionService detection, IAlertRepository alerts, AlertWorkflowService workflow, TimeProvider clock)
{
    public async Task<DemoResult> Handle(RunDemoCommand command, CancellationToken ct)
    {
        await new RunDemoCommandValidator().ValidateAndThrowAsync(command, ct);
        if (!command.Actor.IsAdmin && (command.Actor.Role != "Analyst" || command.OwnerUserId != command.Actor.Id))
            throw new AlertException(403, "ALERT_FORBIDDEN", "Chỉ Admin được phân công demo cho analyst khác.");
        var users = await alerts.UsersAsync(ct);
        if (!users.Any(u => u.Id == command.OwnerUserId && u.Role == "Analyst"))
            throw new AlertException(400, "INVALID_DEMO_OWNER", "Analyst phụ trách không hợp lệ.");
        var run = Guid.NewGuid().ToString("N")[..6];
        // Fix UTC hour to 12 on the previous day to isolate the demo rules.
        var start = new DateTimeOffset(DateTime.UtcNow.Date.AddDays(-1).AddHours(12), TimeSpan.Zero);
        var results = new List<EvaluationView>();
        var i = 0;
        async Task Add(string user, decimal amount, string device, string ip, string? card = null, bool online = false,
            string merchantCountry = CardChannels.IssuerCountry, string merchant = "Demo Store", string category = "grocery")
        {
            var channel = online ? CardChannels.CardNotPresent : CardChannels.CardPresent;
            var result = await detection.AnalyzeAsync(new(null, $"DEMO-{run}-{user}", amount, CardChannels.Currency, merchant, category, CardChannels.IssuerCountry, $"{run}-{device}", ip,
                $"{run}-{card ?? user}", channel, false, merchantCountry, start.AddSeconds(i++ * 10), command.Mode), ct, command.Actor.IsAdmin);
            if (result.Decision != "ALLOW")
            {
                var page = await alerts.ListAsync(new(Search: result.Id.ToString()), command.Actor, clock.GetUtcNow(), ct);
                var alert = page.Items.Single();
                // Giao dịch cùng thẻ được gom vào cảnh báo đã phân công trước đó (case), không phân công lại.
                if (alert.OwnerUserId == null)
                {
                    await workflow.ExecuteAsync(alert.Id, command.Actor.IsAdmin ? "assign" : "claim", new()
                    {
                        RequestId = Guid.NewGuid(), ExpectedVersion = alert.Version,
                        OwnerUserId = command.Actor.IsAdmin ? command.OwnerUserId : null,
                        Reason = command.Actor.IsAdmin ? "Phân công khi tạo dữ liệu demo." : null
                    }, command.Actor, ct);
                }
            }
            results.Add(result);
        }
        await Add("NORMAL", 45.90m, "normal", "192.0.2.2");
        await Add("HIGH", 6000m, "high", "192.0.2.3");
        await Add("CRITICAL", 12000m, "critical", "192.0.2.4");
        for (var n = 0; n < 11; n++)
            await Add("VELOCITY", 25m + n % 3 * 5, "velocity", "192.0.2.5");
        // Nhiều tài khoản/thẻ trên một thiết bị chỉ là dấu hiệu với thanh toán trực tuyến; máy POS dùng chung là bình thường.
        for (var n = 0; n < 4; n++)
            await Add($"RING-{n}", 40m, "shared", $"192.0.2.{20 + n}", online: true, merchant: "Gift Card Online", category: "digital_goods");
        // Dò thẻ: các khoản nhỏ trực tuyến rồi một khoản lớn chưa xác thực 3-D Secure.
        for (var n = 0; n < 3; n++)
            await Add("CARDTEST", 1m + n, "cardtest", "192.0.2.30", online: true, merchant: "Top-up Online", category: "digital_goods");
        await Add("CARDTEST", 800m, "cardtest", "192.0.2.30", online: true, merchant: "Gadget Online", category: "electronics");
        await Add("CROSSBORDER", 150m, "crossborder", "192.0.2.31", online: true, merchantCountry: "GB", merchant: "Global Shop", category: "electronics");
        return new(run, results.Count, results);
    }
}
