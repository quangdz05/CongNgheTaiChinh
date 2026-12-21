using FraudDetectionService.Application;
using FraudDetectionService.Domain;
using FraudDetectionService.Domain.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shared.Security.Permissions;

namespace FraudDetectionService.Api.Controllers;

/// <summary>Danh sách chặn/tin cậy: Admin và Analyst xem; chỉ Admin thêm tay (chặn) và thu hồi.</summary>
[ApiController, Route("api/watchlist"), Authorize(Policy = FraudPermissions.ReviewTransactions)]
public sealed class WatchlistController(IFraudRepository users, WatchlistService watchlist) : ControllerBase
{
    private async Task<AlertActor> Actor(CancellationToken ct)
    {
        var user = await users.UserAsync(User.Identity?.Name ?? "", ct);
        if (user == null || user.Role is not ("Admin" or "Analyst")) throw new CodedException(403, "FORBIDDEN", "Tài khoản không còn quyền truy cập danh sách chặn.");
        return new(user.Id, user.Username, user.Role);
    }
    [HttpGet]
    public async Task<List<WatchlistEntry>> List([FromQuery] bool? active, [FromQuery] Guid? sourceAlertId, CancellationToken ct)
    {
        await Actor(ct);
        return await watchlist.ListAsync(active, sourceAlertId, ct);
    }
    [HttpPost, Authorize(Policy = FraudPermissions.ManageRules)]
    public async Task<WatchlistEntry> Add(WatchlistRequest request, CancellationToken ct) => await watchlist.AddAsync(request, await Actor(ct), ct);
    [HttpPost("{id:guid}/revoke"), Authorize(Policy = FraudPermissions.ManageRules)]
    public async Task<WatchlistEntry> Revoke(Guid id, WatchlistRevokeRequest request, CancellationToken ct) => await watchlist.RevokeAsync(id, request, await Actor(ct), ct);
}
