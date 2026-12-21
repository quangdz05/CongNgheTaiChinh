namespace FraudDetectionService.Application;

/// <summary>Lỗi nghiệp vụ có mã HTTP và mã lỗi riêng (vd 403 MODE_OVERRIDE_FORBIDDEN, 404 TRANSACTION_NOT_FOUND).</summary>
public sealed class CodedException(int status, string code, string message) : Exception(message)
{
    public int Status { get; } = status;
    public string Code { get; } = code;
}
