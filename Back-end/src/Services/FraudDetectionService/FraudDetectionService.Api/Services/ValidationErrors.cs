using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace FraudDetectionService.Api.Services;

/// <summary>Định dạng lỗi 400 chung: { error, code: "VALIDATION_FAILED", errors: { trườngCamelCase: [thông báo tiếng Việt] }, traceId }.</summary>
public static partial class ValidationErrors
{
    public const string Code = "VALIDATION_FAILED";
    private const string InvalidValue = "Giá trị không đúng kiểu dữ liệu hoặc JSON không hợp lệ.";
    private const string RequiredValue = "Trường này là bắt buộc.";
    private const string RequestField = "request";
    private static readonly string[] Prefixes = ["$.", "Transaction.", "transaction.", "Policy.", "policy.", "req.", "request."];

    /// <summary>Đổi tên thuộc tính (Policy.CardTestingCount, $.amount, Transaction.UserId) thành khóa camelCase (cardTestingCount, amount, userId).</summary>
    public static string FieldKey(string? name, IEnumerable<string>? parameterNames = null)
    {
        var key = (name ?? "").Trim();
        if (key is "" or "$") return RequestField;
        foreach (var parameter in parameterNames ?? [])
        {
            if (string.Equals(key, parameter, StringComparison.OrdinalIgnoreCase)) return RequestField;
            if (key.StartsWith(parameter + ".", StringComparison.OrdinalIgnoreCase)) key = key[(parameter.Length + 1)..];
        }
        foreach (var prefix in Prefixes)
            if (key.StartsWith(prefix, StringComparison.Ordinal)) { key = key[prefix.Length..]; break; }
        return string.Join('.', key.Split('.').Select(part => part.Length == 0 ? part : char.ToLowerInvariant(part[0]) + part[1..]));
    }

    /// <summary>Thông báo mặc định tiếng Anh của ASP.NET (DataAnnotations ngầm định, lỗi JSON) được thay bằng tiếng Việt.</summary>
    public static string Message(string? message, Exception? exception)
    {
        if (exception != null || string.IsNullOrWhiteSpace(message)) return InvalidValue;
        if (RequiredPattern().IsMatch(message) || message.StartsWith("A non-empty request body is required", StringComparison.Ordinal)) return RequiredValue;
        if (message.StartsWith("The JSON", StringComparison.Ordinal) || message.Contains("could not be converted", StringComparison.Ordinal)
            || message.StartsWith("The ", StringComparison.Ordinal) || message.StartsWith("'", StringComparison.Ordinal))
            return InvalidValue;
        return message;
    }

    public static object Body(Dictionary<string, List<string>> errors, string traceId, string? summary = null)
    {
        var first = errors.SelectMany(e => e.Value).FirstOrDefault();
        var count = errors.Sum(e => e.Value.Count);
        return new
        {
            error = summary ?? (first == null ? "Dữ liệu chưa hợp lệ." : count == 1 ? first : $"Dữ liệu chưa hợp lệ ({count} lỗi). {first}"),
            code = Code,
            errors,
            traceId
        };
    }

    public static Dictionary<string, List<string>> From(IEnumerable<(string? Field, string Message)> items)
    {
        var result = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var (field, message) in items)
        {
            var key = FieldKey(field);
            if (!result.TryGetValue(key, out var list)) result[key] = list = [];
            if (!list.Contains(message)) list.Add(message);
        }
        return result;
    }

    public static IActionResult ModelState(ActionContext context)
    {
        // Chỉ tham số thân request (req, policy, request) được quy về khóa "request"; tham số query (page, size) giữ tên riêng.
        var parameters = context.ActionDescriptor.Parameters
            .Where(p => p.BindingInfo?.BindingSource == BindingSource.Body
                || (p.BindingInfo?.BindingSource == null && p.ParameterType.IsClass && p.ParameterType != typeof(string)))
            .Select(p => p.Name).ToList();
        var errors = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        foreach (var (name, entry) in context.ModelState)
        {
            if (entry.ValidationState != ModelValidationState.Invalid) continue;
            var key = FieldKey(name, parameters);
            foreach (var error in entry.Errors)
            {
                var message = Message(error.ErrorMessage, error.Exception);
                if (!errors.TryGetValue(key, out var list)) errors[key] = list = [];
                if (!list.Contains(message)) list.Add(message);
            }
        }
        // Thân JSON sai thường sinh cả lỗi tại trường cụ thể lẫn lỗi "thiếu request"; giữ lỗi cụ thể.
        if (errors.Count > 1) errors.Remove(RequestField);
        return new BadRequestObjectResult(Body(errors, context.HttpContext.TraceIdentifier));
    }

    [GeneratedRegex("^The .+ field is required\\.?$", RegexOptions.CultureInvariant)]
    private static partial Regex RequiredPattern();
}
