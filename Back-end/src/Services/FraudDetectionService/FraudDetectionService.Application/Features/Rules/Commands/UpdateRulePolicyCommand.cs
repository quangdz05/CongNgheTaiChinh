using FluentValidation;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
namespace FraudDetectionService.Application.Features.Rules.Commands;

public record UpdateRulePolicyCommand(RulePolicy Policy, string Actor);
/// <summary>Khoảng hợp lệ ở đây là nguồn duy nhất cho min/max của form cấu hình luật (frontend đọc theo).</summary>
public sealed class UpdateRulePolicyCommandValidator : AbstractValidator<UpdateRulePolicyCommand>
{
    public UpdateRulePolicyCommandValidator()
    {
        static string Between(string field, int min, int max) => $"{field} phải từ {min} đến {max}.";
        RuleFor(c => c.Policy.AnalysisStrategy).Equal("RiskSignals")
            .WithMessage("Chấm điểm cũ chỉ dùng để đọc lịch sử. Hãy chọn phân nhóm dấu hiệu và bằng chứng cho chính sách mới.");
        RuleFor(c => c.Policy.EvaluationMode).Must(m => EvaluationModes.All.Contains(m))
            .WithMessage("Chế độ đánh giá phải là RulesOnly, Shadow hoặc Hybrid.");
        RuleFor(c => c.Policy.BurstWindowSeconds).InclusiveBetween(10, 3600).WithMessage(Between("Cửa sổ chuỗi giao dịch (giây)", 10, 3600));
        RuleFor(c => c.Policy.BurstCount).InclusiveBetween(2, 1000).WithMessage(Between("Số giao dịch liên tiếp", 2, 1000));
        RuleFor(c => c.Policy.MinimumHistory).InclusiveBetween(5, 1000).WithMessage(Between("Số giao dịch lịch sử tối thiểu", 5, 1000));
        RuleFor(c => c.Policy.AmountDeviationThreshold).Must(double.IsFinite).WithMessage("Ngưỡng z-score phải là số hữu hạn.")
            .InclusiveBetween(1, 10).WithMessage(Between("Ngưỡng z-score", 1, 10));
        RuleFor(c => c.Policy.SharedIpUsers).InclusiveBetween(2, 1000).WithMessage(Between("Số người dùng chung IP", 2, 1000));
        RuleFor(c => c.Policy.HighAmount).GreaterThan(0).WithMessage("Hạn mức kiểm tra nghiệp vụ (USD) phải lớn hơn 0.")
            .LessThanOrEqualTo(10_000_000).WithMessage("Hạn mức kiểm tra nghiệp vụ tối đa 10.000.000 USD.");
        RuleFor(c => c.Policy.CriticalAmount).GreaterThan(c => c.Policy.HighAmount).WithMessage("Hạn mức nghiêm trọng phải lớn hơn hạn mức kiểm tra.")
            .LessThanOrEqualTo(10_000_000).WithMessage("Hạn mức nghiêm trọng tối đa 10.000.000 USD.")
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
        RuleFor(c => c.Policy.VelocityCount).InclusiveBetween(2, 1000).WithMessage(Between("Số giao dịch mỗi giờ (chấm điểm cũ)", 2, 1000))
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
        RuleFor(c => c.Policy.SharedDeviceUsers).InclusiveBetween(2, 1000).WithMessage(Between("Số người dùng chung thiết bị", 2, 1000));
        RuleFor(c => c.Policy.CardTestingCount).InclusiveBetween(2, 1000).WithMessage(Between("Số giao dịch nhỏ nghi dò thẻ", 2, 1000));
        RuleFor(c => c.Policy.CardsPerDevice).InclusiveBetween(2, 1000).WithMessage(Between("Số thẻ trên một thiết bị", 2, 1000));
        RuleFor(c => c.Policy.CardVelocityCount).InclusiveBetween(2, 1000).WithMessage(Between("Số giao dịch trên một thẻ mỗi giờ", 2, 1000));
        RuleFor(c => c.Policy.CnpReviewAmount).GreaterThan(0).WithMessage("Hạn mức giao dịch trực tuyến chưa 3-D Secure (USD) phải lớn hơn 0.")
            .LessThanOrEqualTo(10_000_000).WithMessage("Hạn mức giao dịch trực tuyến chưa 3-D Secure tối đa 10.000.000 USD.");
        RuleFor(c => c.Policy.ReviewThreshold).Must(double.IsFinite).WithMessage("Ngưỡng REVIEW phải là số hữu hạn.")
            .GreaterThan(0).WithMessage("Ngưỡng REVIEW phải lớn hơn 0.")
            .LessThanOrEqualTo(1).WithMessage("Ngưỡng REVIEW tối đa 1.")
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
        RuleFor(c => c.Policy.ReviewThreshold).LessThan(c => c.Policy.BlockThreshold).WithMessage("Ngưỡng REVIEW phải nhỏ hơn ngưỡng BLOCK.")
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
        RuleFor(c => c.Policy.BlockThreshold).Must(double.IsFinite).WithMessage("Ngưỡng BLOCK phải là số hữu hạn.")
            .LessThanOrEqualTo(1).WithMessage("Ngưỡng BLOCK tối đa 1.")
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
        RuleFor(c => c.Policy.MlWeight).Must(double.IsFinite).WithMessage("Trọng số AI phải là số hữu hạn.")
            .InclusiveBetween(0, 1).WithMessage("Trọng số AI phải từ 0 đến 1.")
            .When(c => c.Policy.AnalysisStrategy == "LegacyScore");
    }
}
public sealed class UpdateRulePolicyCommandHandler(IFraudRepository repository)
{
    public async Task<RulePolicy> Handle(UpdateRulePolicyCommand command, CancellationToken ct)
    {
        await new UpdateRulePolicyCommandValidator().ValidateAndThrowAsync(command, ct);
        await repository.UpdatePolicyAsync(command.Policy, command.Actor, ct);
        return await repository.PolicyAsync(ct);
    }
}
