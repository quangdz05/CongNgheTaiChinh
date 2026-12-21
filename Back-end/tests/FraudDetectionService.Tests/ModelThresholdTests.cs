using System.Net;
using System.Text;
using System.Text.Json;
using FraudDetectionService.Application;
using FraudDetectionService.Application.Features.Ai.Queries;
using FraudDetectionService.Domain;
using FraudDetectionService.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FraudDetectionService.Tests;

public sealed class ModelThresholdTests
{
    [Theory]
    [InlineData(.59, .6, "ALLOW")]
    [InlineData(.6, .6, "REVIEW")]
    [InlineData(.61, .6, "REVIEW")]
    [InlineData(0, 0, "REVIEW")]
    [InlineData(1, 1, "REVIEW")]
    public void ModelThresholdDeterminesReview(double score, double threshold, string expected)
    {
        var findings = RiskSignalAnalyzer.WithModel([], new(score, "test", "2", threshold, "validation_f1_unique_scores"), "Hybrid");
        Assert.Equal(expected, RiskSignalAnalyzer.Decision(findings));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(double.NaN)]
    [InlineData(double.PositiveInfinity)]
    [InlineData(-.1)]
    [InlineData(1.1)]
    public void InvalidThresholdRequestsReviewWithoutModelSignal(double? threshold)
    {
        var findings = RiskSignalAnalyzer.WithModel([], new(.1, "test", "2", threshold, "validation_f1_unique_scores"), "Hybrid");
        Assert.Equal("AI_UNAVAILABLE", Assert.Single(findings).Code);
        Assert.Equal("REVIEW", RiskSignalAnalyzer.Decision(findings));
    }

    [Fact]
    public void ObservationsAndInformationDoNotOverrideLowAiScore()
    {
        var rules = new[] { new RiskFinding("ip", "linkage", "ip", "ip", "rule", "OBSERVE"),
            new RiskFinding("history", "data_quality", "history", "history", "data", "INFORMATION") };
        Assert.Equal("ALLOW", RiskSignalAnalyzer.Decision(RiskSignalAnalyzer.WithModel(rules, new(.2, "test", "2", .6, "validation_f1_unique_scores"), "Hybrid")));
    }

    [Fact]
    public async Task SnapshotSurvivesModelPolicyChangesReplayAndComparison()
    {
        await using var db = new FraudDbContext(new DbContextOptionsBuilder<FraudDbContext>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync(); await db.Database.EnsureCreatedAsync();
        db.Policies.Add(new() { AnalysisStrategy = "RiskSignals", AmountEnabled = false, ReviewThreshold = .1 });
        await db.SaveChangesAsync();
        var repo = new FraudRepository(db);
        var ai = new MutableAi { Prediction = new(.5, "v1", "2", .6, "validation_f1_unique_scores") };
        var service = new DetectionService(repo, ai, new PiiHasher("test"), new());
        var request = new TransactionRequest(Guid.NewGuid(), "user", 40, "USD", "shop", "grocery", "US", "device", "192.0.2.1", "card-0001", "CARD_PRESENT", false, "US", DateTimeOffset.Parse("2026-01-02T12:00:00Z"), "Hybrid");
        var first = await service.AnalyzeAsync(request, default);
        Assert.Equal("ALLOW", first.Decision); // Policy's .1 is ignored, model's .6 is used.
        Assert.DoesNotContain(first.RiskFindings, f => f.Source == "model");
        var storedJson = (await repo.GetAsync(first.Id, default))!.Evaluation.AiAssessmentJson;
        Assert.NotNull(storedJson);
        db.ChangeTracker.Clear();
        ai.Prediction = new(.5, "v2", "2", .4, "validation_f1_unique_scores");
        (await db.Policies.SingleAsync()).ReviewThreshold = .9;
        await db.SaveChangesAsync();
        var replay = await service.AnalyzeAsync(request, default);
        Assert.Equal(first.AiAssessment, replay.AiAssessment);
        Assert.Equal("ALLOW", replay.Decision);
        Assert.Equal(1, ai.Calls);
        await Assert.ThrowsAsync<ConflictException>(() => service.AnalyzeAsync(request with { Amount = 80 }, default));
        var comparison = JsonSerializer.SerializeToElement(await new CompareEvaluationQueryHandler(repo, ai).Handle(new(first.Id), default), DetectionService.Json);
        Assert.Equal("REVIEW", comparison.GetProperty("hybridDecision").GetString());
        Assert.Equal(.4, comparison.GetProperty("aiAssessment").GetProperty("decisionThreshold").GetDouble());
        Assert.Equal(storedJson, (await repo.GetAsync(first.Id, default))!.Evaluation.AiAssessmentJson);
        Assert.Equal(1, await db.Transactions.CountAsync());
    }

    [Fact]
    public async Task InvalidPredictionIsNotPersistedAsAvailable()
    {
        await using var db = new FraudDbContext(new DbContextOptionsBuilder<FraudDbContext>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync(); await db.Database.EnsureCreatedAsync();
        db.Policies.Add(new() { AnalysisStrategy = "RiskSignals", AmountEnabled = false }); await db.SaveChangesAsync();
        var ai = new MutableAi { Prediction = new(.1, "old-model", "2") };
        var service = new DetectionService(new FraudRepository(db), ai, new PiiHasher("test"), new());
        var request = new TransactionRequest(null, "user", 40, "USD", "shop", "grocery", "US", "device", "192.0.2.1", "card-0001", "CARD_PRESENT", false, "US", DateTimeOffset.Parse("2026-01-02T12:00:00Z"), "Hybrid");
        var result = await service.AnalyzeAsync(request, default);
        Assert.Equal("REVIEW", result.Decision);
        Assert.Equal("UnavailableReviewFallback", result.AiStatus);
        Assert.Null(result.MlScore); Assert.Null(result.AiAssessment); Assert.Null(result.ModelVersion);
    }

    [Fact]
    public async Task NewEvaluationsRejectLegacyPolicyButHistoricalReplayWorks()
    {
        await using var db = new FraudDbContext(new DbContextOptionsBuilder<FraudDbContext>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync(); await db.Database.EnsureCreatedAsync();
        db.Policies.Add(new()); await db.SaveChangesAsync();
        var ai = new MutableAi();
        var service = new DetectionService(new FraudRepository(db), ai, new PiiHasher("test"), new());
        var request = new TransactionRequest(null, "user", 40, "USD", "shop", "grocery", "US", "device", "192.0.2.1", "card-0001", "CARD_PRESENT", false, "US", DateTimeOffset.Parse("2026-01-02T12:00:00Z"), "Hybrid");
        await Assert.ThrowsAsync<ConflictException>(() => service.AnalyzeAsync(request, default));
        Assert.Equal(0, ai.Calls); Assert.Equal(0, await db.Transactions.CountAsync());
        var hasher = new PiiHasher("test");
        var id = Guid.NewGuid();
        db.Transactions.Add(new Transaction { Id = id, UserId = request.UserId, Amount = request.Amount,
            Currency = request.Currency, Merchant = request.Merchant, Category = request.Category, Country = request.Country,
            DeviceHash = hasher.Hash(request.DeviceId), IpHash = hasher.Hash(request.IpAddress), CardHash = hasher.Hash(request.CardId), Timestamp = request.Timestamp!.Value,
            Evaluation = new Evaluation { TransactionId = id, Mode = "Hybrid", RuleScore = .7, FinalScore = .5,
                Decision = "REVIEW", FeaturesJson = JsonSerializer.Serialize(new FeatureVector(40, 0, 0, 0, 1, 1, 0, 0, 12, .1), DetectionService.Json) } });
        await db.SaveChangesAsync(); db.ChangeTracker.Clear();
        var replay = await service.AnalyzeAsync(request with { Id = id }, default);
        Assert.Equal(.5, replay.FinalScore); Assert.Equal("REVIEW", replay.Decision);
        Assert.Null(replay.AiAssessment); Assert.Equal(0, ai.Calls);
    }

    [Theory]
    [InlineData("", false)]
    [InlineData(",\"decisionThreshold\":null,\"thresholdMethod\":\"validation_f1_unique_scores\"", false)]
    [InlineData(",\"decisionThreshold\":0.6", false)]
    [InlineData(",\"decisionThreshold\":1.1,\"thresholdMethod\":\"validation_f1_unique_scores\"", false)]
    [InlineData(",\"decisionThreshold\":0.6,\"thresholdMethod\":\"validation_f1_unique_scores\"", true)]
    public async Task HttpAdapterRequiresValidThresholdAndProvenance(string fields, bool valid)
    {
        using var http = new HttpClient(new JsonHandler("{\"score\":0.5,\"modelVersion\":\"test\",\"featureSchemaVersion\":\"2\"" + fields + "}")) { BaseAddress = new Uri("http://test/") };
        var result = await new AiClient(http).PredictAsync(Guid.NewGuid(), new(100, 0, 0, 0, 1, 1, 0, 0, 12, .1), default);
        Assert.Equal(valid, result != null);
    }

    private sealed class JsonHandler(string json) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
    }

    private sealed class MutableAi : IAiClient
    {
        public AiPrediction? Prediction { get; set; }
        public int Calls { get; private set; }
        public Task<AiPrediction?> PredictAsync(Guid id, FeatureVector features, CancellationToken ct) { Calls++; return Task.FromResult(Prediction); }
        public Task<string> GetStatusAsync(CancellationToken ct) => Task.FromResult("Test");
        public Task<string?> GetMetricsAsync(CancellationToken ct) => Task.FromResult<string?>(null);
    }
}
