using FraudDetectionService.Application;
using Shared.Security.Permissions;
using FraudDetectionService.Application.Features.Rules.Commands;
using FraudDetectionService.Application.Features.Demo.Commands;
using FraudDetectionService.Application.Features.Ai.Queries;
using FraudDetectionService.Application.Features.Rules.Queries;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
namespace FraudDetectionService.Api.Controllers;

[ApiController, Route("api"), Authorize]
public sealed class OperationsController(IFraudRepository repository, IAiClient ai, UpdateRulePolicyCommandHandler updatePolicy, RunDemoCommandHandler demo, CompareEvaluationQueryHandler compare, RuleEffectivenessQueryHandler effectiveness) : ControllerBase
{
    [HttpGet("dashboard")] public Task<object> Dashboard(CancellationToken ct) => repository.StatsAsync(ct);
    [HttpGet("rules")] public Task<RulePolicy> Rules(CancellationToken ct) => repository.PolicyAsync(ct);
    [HttpGet("rules/references")] public object RuleReferences() => new
    {
        references = RiskRuleReferences.All, validationStatus = "Experimental",
        inputTrust = "UserProvidedDemo", reviewedOn = "2026-11-12",
        limitations = "Nguồn hỗ trợ nhóm dấu hiệu, không chứng minh các ngưỡng số hoặc xác nhận tuân thủ pháp luật. Dữ liệu thiết bị, IP, quốc gia do người dùng nhập hoặc mô phỏng; chưa xác minh độc lập."
    };
    /// <summary>Hiệu quả từng luật đo bằng kết luận cảnh báo; days = 0 là toàn bộ.</summary>
    [HttpGet("rules/effectiveness"), Authorize(Policy = FraudPermissions.ReviewTransactions)]
    public Task<RuleEffectivenessReport> Effectiveness([FromQuery] int days = RuleEffectiveness.DefaultDays, CancellationToken ct = default) =>
        effectiveness.Handle(new(days), ct);
    [HttpPut("rules"), Authorize(Policy = FraudPermissions.ManageRules)]
    public Task<RulePolicy> Update(RulePolicy policy, CancellationToken ct) => updatePolicy.Handle(new(policy, User.Identity!.Name!), ct);
    [HttpGet("audit"), Authorize(Policy = FraudPermissions.ReadAudit)] public Task<List<AuditEntry>> Audit(CancellationToken ct) => repository.AuditAsync(ct);
    [HttpGet("ai/status")] public async Task<object> AiStatus(CancellationToken ct) => new { status = await ai.GetStatusAsync(ct), featureSchemaVersion = FeatureVector.SchemaVersion };
    [HttpGet("ai/metrics")]
    public async Task<IActionResult> AiMetrics(CancellationToken ct)
    {
        var json = await ai.GetMetricsAsync(ct);
        return json == null ? StatusCode(503, new
        {
            error = "Chưa có báo cáo mô hình hoặc AI API chưa sẵn sàng."
        }) : Content(json, "application/json");
    }
    [HttpPost("demo"), Authorize(Roles = "Admin,Analyst")]
    public async Task<DemoResult> Demo(DemoRequest request, CancellationToken ct)
    {
        var actor = await repository.UserAsync(User.Identity?.Name ?? "", ct);
        if (actor == null || actor.Role is not ("Admin" or "Analyst"))
            throw new AlertException(403, "ALERT_FORBIDDEN", "Tài khoản không còn quyền tạo demo.");
        return await demo.Handle(new(request.Mode, request.OwnerUserId, new(actor.Id, actor.Username, actor.Role)), ct);
    }
    [HttpPost("compare/{id:guid}")]
    public async Task<IActionResult> Compare(Guid id, CancellationToken ct)
    {
        var result = await compare.Handle(new(id), ct);
        return result == null ? NotFound() : Ok(result);
    }
}
public record DemoRequest(string? Mode = null, int? OwnerUserId = null);
