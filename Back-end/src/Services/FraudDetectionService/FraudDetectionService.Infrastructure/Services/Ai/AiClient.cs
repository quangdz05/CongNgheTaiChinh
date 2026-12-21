using FraudDetectionService.Application;
using System.Net.Http.Json;
using System.Text.Json;
namespace FraudDetectionService.Infrastructure;

public sealed class AiClient(HttpClient http) : IAiClient
{
    /// <summary>Dạng nhận từ AI: explanations đọc riêng để một mục sai kiểu không làm mất cả dự đoán.</summary>
    private sealed record WirePrediction(double Score, string ModelVersion, string FeatureSchemaVersion,
        double? DecisionThreshold = null, string? ThresholdMethod = null, JsonElement? Explanations = null);

    public async Task<AiPrediction?> PredictAsync(Guid id, FeatureVector features, CancellationToken ct)
    {
        try
        {
            using var response = await http.PostAsJsonAsync("v1/predict", new
            {
                transactionId = id,
                featureSchemaVersion = FeatureVector.SchemaVersion,
                features
            }, DetectionService.Json, ct);
            if (!response.IsSuccessStatusCode)
                return null;
            var wire = await response.Content.ReadFromJsonAsync<WirePrediction>(DetectionService.Json, ct);
            if (wire == null)
                return null;
            var prediction = new AiPrediction(wire.Score, wire.ModelVersion, wire.FeatureSchemaVersion, wire.DecisionThreshold,
                wire.ThresholdMethod, AiPrediction.CleanExplanations(ReadExplanations(wire.Explanations)));
            return prediction.IsValid() ? prediction : null;
        }
        catch (Exception e) when (e is HttpRequestException or JsonException || e is TaskCanceledException && !ct.IsCancellationRequested) { return null; }
    }

    public static IEnumerable<AiExplanation> ReadExplanations(JsonElement? element)
    {
        if (element is not { ValueKind: JsonValueKind.Array } array)
            yield break;
        foreach (var item in array.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object
                || !item.TryGetProperty("feature", out var feature) || feature.ValueKind != JsonValueKind.String
                || !item.TryGetProperty("value", out var value) || value.ValueKind != JsonValueKind.Number || !value.TryGetDouble(out var v)
                || !item.TryGetProperty("contribution", out var contribution) || contribution.ValueKind != JsonValueKind.Number || !contribution.TryGetDouble(out var c))
                continue;
            yield return new AiExplanation(feature.GetString()!, v, c);
        }
    }

    public async Task<string> GetStatusAsync(CancellationToken ct)
    {
        try
        {
            using var r = await http.GetAsync("health", ct);
            return r.IsSuccessStatusCode ? "Ready" : "ModelNotReady";
        }
        catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException && !ct.IsCancellationRequested) { return "Unavailable"; }
    }
    public async Task<string?> GetMetricsAsync(CancellationToken ct)
    {
        try
        {
            using var r = await http.GetAsync("v1/metrics", ct);
            return r.IsSuccessStatusCode ? await r.Content.ReadAsStringAsync(ct) : null;
        }
        catch (Exception e) when (e is HttpRequestException || e is TaskCanceledException && !ct.IsCancellationRequested) { return null; }
    }
}
