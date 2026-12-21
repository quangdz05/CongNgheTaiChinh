using System.Net;
using System.Text;
using System.Text.Json;
using FluentValidation;
using FraudDetectionService.Api.Services;
using FraudDetectionService.Application;
using FraudDetectionService.Application.Features.Ai.Queries;
using FraudDetectionService.Application.Features.Rules.Commands;
using FraudDetectionService.Application.Features.Transactions.Commands;
using FraudDetectionService.Domain;
using FraudDetectionService.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Routing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace FraudDetectionService.Tests;

/// <summary>Kiểm tra contract backend của đợt sửa 18/12/2026: dashboard, so sánh AI, validate, lỗi 400, giải thích AI.</summary>
public sealed class ContractTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-01-02T12:00:00Z");

    private static async Task<FraudDbContext> Db()
    {
        var db = new FraudDbContext(new DbContextOptionsBuilder<FraudDbContext>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync();
        await db.Database.EnsureCreatedAsync();
        db.Users.Add(new AppUser { Id = 1, Username = "analyst", Role = "Analyst" });
        db.Policies.Add(new RulePolicy { AnalysisStrategy = "RiskSignals" });
        await db.SaveChangesAsync();
        return db;
    }

    private static Transaction Tx(decimal amount, string decision = "ALLOW", string currency = "USD", string channel = CardChannels.CardPresent, bool threeDs = false)
    {
        var id = Guid.NewGuid();
        return new Transaction { Id = id, UserId = "u", Amount = amount, Currency = currency, Channel = channel, ThreeDsVerified = threeDs,
            Timestamp = Now, DeviceHash = "d", IpHash = "i", Evaluation = new Evaluation { TransactionId = id, Decision = decision, AnalysisStrategy = "RiskSignals" } };
    }

    private static Alert AlertFor(Transaction tx, string status, string resolution = "Unknown")
    {
        var alert = AlertPolicy.Create(tx, Now);
        alert.Status = status;
        alert.Resolution = resolution;
        if (status != "New") alert.OwnerUserId = 1;
        return alert;
    }

    private static TransactionRequest Request(Guid? id = null, string cardId = "tok_demo_01", string country = "US", string merchantCountry = "US",
        DateTimeOffset? timestamp = null, string currency = "USD", decimal amount = 40) =>
        new(id, "user", amount, currency, "shop", "grocery", country, "device", "192.0.2.1", cardId, CardChannels.CardPresent, false, merchantCountry, timestamp ?? Now, "RulesOnly");

    [Fact]
    public async Task DashboardSeparatesCurrenciesAndUsesAlertConclusionsWithoutDoubleCounting()
    {
        await using var db = await Db();
        var openUsd = Tx(100, "REVIEW");
        var fraudClosed = Tx(50, "REVIEW", channel: CardChannels.CardNotPresent);
        var legitClosed = Tx(30, "REVIEW", channel: CardChannels.CardNotPresent, threeDs: true);
        var unknownClosedWithLegacyFraud = Tx(20, "REVIEW");
        var fraudAlertAndLegacyReview = Tx(10, "REVIEW");
        var legacyVnd = Tx(1_500_000, "REVIEW", currency: "VND");
        var legacyVndLegit = Tx(250_000, currency: "VND");
        var allowUsd = Tx(5, channel: CardChannels.CardNotPresent);
        db.Transactions.AddRange(openUsd, fraudClosed, legitClosed, unknownClosedWithLegacyFraud, fraudAlertAndLegacyReview, legacyVnd, legacyVndLegit, allowUsd);
        db.Alerts.AddRange(AlertFor(openUsd, "InProgress"), AlertFor(fraudClosed, "Closed", "Fraud"), AlertFor(legitClosed, "Closed", "Legitimate"),
            AlertFor(unknownClosedWithLegacyFraud, "Closed", "Unknown"), AlertFor(fraudAlertAndLegacyReview, "Closed", "Fraud"), AlertFor(legacyVnd, "New"));
        db.Reviews.AddRange(
            new AnalystReview { TransactionId = unknownClosedWithLegacyFraud.Id, IsFraud = true, ReviewedAt = Now },
            new AnalystReview { TransactionId = fraudAlertAndLegacyReview.Id, IsFraud = true, ReviewedAt = Now },
            new AnalystReview { TransactionId = legacyVndLegit.Id, IsFraud = true, ReviewedAt = Now.AddHours(-1) },
            new AnalystReview { TransactionId = legacyVndLegit.Id, IsFraud = false, ReviewedAt = Now });
        await db.SaveChangesAsync();

        var stats = JsonSerializer.SerializeToElement(await new FraudRepository(db).StatsAsync(default), DetectionService.Json);
        Assert.Equal(8, stats.GetProperty("total").GetInt32());
        Assert.Equal(215m, stats.GetProperty("amount").GetDecimal()); // 100+50+30+20+10+5, không cộng VND.
        Assert.Equal(2, stats.GetProperty("legacyTransactions").GetInt32());
        var byCurrency = stats.GetProperty("amountByCurrency").EnumerateArray().ToList();
        Assert.Equal("USD", byCurrency[0].GetProperty("currency").GetString());
        Assert.Equal(6, byCurrency[0].GetProperty("count").GetInt32());
        Assert.Equal("VND", byCurrency[1].GetProperty("currency").GetString());
        Assert.Equal(1_750_000m, byCurrency[1].GetProperty("amount").GetDecimal());
        Assert.Equal(2, stats.GetProperty("pending").GetInt32()); // InProgress + New (VND).
        Assert.Equal(100m, stats.GetProperty("pendingAmount").GetDecimal()); // chỉ USD.
        // Fraud: 2 Alert Fraud + 1 review cũ (Alert Unknown). Review của giao dịch đã có Alert Fraud không đếm lại.
        Assert.Equal(3, stats.GetProperty("confirmedFraud").GetInt32());
        // Legitimate: 1 Alert + review mới nhất của giao dịch VND là IsFraud=false.
        Assert.Equal(2, stats.GetProperty("confirmedLegitimate").GetInt32());
        Assert.Equal(6d / 8, stats.GetProperty("reviewRate").GetDouble(), 9);
        var channels = stats.GetProperty("byChannel").EnumerateArray().ToDictionary(c => c.GetProperty("channel").GetString()!);
        Assert.Equal(5, channels[CardChannels.CardPresent].GetProperty("total").GetInt32());
        Assert.Equal(4, channels[CardChannels.CardPresent].GetProperty("flagged").GetInt32());
        Assert.Equal(3, channels[CardChannels.CardNotPresent].GetProperty("total").GetInt32());
        Assert.Equal(2, channels[CardChannels.CardNotPresent].GetProperty("flagged").GetInt32());
        var threeDs = stats.GetProperty("byThreeDs").EnumerateArray().ToDictionary(c => c.GetProperty("verified").GetBoolean());
        Assert.Equal(2, threeDs[false].GetProperty("total").GetInt32());
        Assert.Equal(1, threeDs[false].GetProperty("flagged").GetInt32());
        Assert.Equal(1, threeDs[true].GetProperty("total").GetInt32());
        Assert.Single(stats.GetProperty("daily").EnumerateArray());
    }

    [Fact]
    public async Task EmptyDashboardHasZeroRates()
    {
        await using var db = await Db();
        var stats = JsonSerializer.SerializeToElement(await new FraudRepository(db).StatsAsync(default), DetectionService.Json);
        Assert.Equal(0, stats.GetProperty("reviewRate").GetDouble());
        Assert.Equal(0m, stats.GetProperty("amount").GetDecimal());
        Assert.Equal(0m, stats.GetProperty("pendingAmount").GetDecimal());
        Assert.Empty(stats.GetProperty("amountByCurrency").EnumerateArray());
    }

    [Theory]
    [InlineData("1", "USD")]
    [InlineData("2", "VND")]
    public async Task CompareDoesNotCallAiForOldSchemaOrNonUsd(string schema, string currency)
    {
        await using var db = await Db();
        var tx = Tx(40, "REVIEW", currency);
        tx.Evaluation.FeatureSchemaVersion = schema;
        tx.Evaluation.FeaturesJson = JsonSerializer.Serialize(new FeatureVector(40, 0, 0, 0, 1, 1, 0, 0, 12, .1), DetectionService.Json);
        tx.Evaluation.RiskFindingsJson = JsonSerializer.Serialize(new List<RiskFinding> { new("BUSINESS_LIMIT", "value", "t", "e", "rule", "REVIEW") }, DetectionService.Json);
        db.Transactions.Add(tx); await db.SaveChangesAsync();
        var ai = new CountingAi();
        var result = JsonSerializer.SerializeToElement(await new CompareEvaluationQueryHandler(new FraudRepository(db), ai).Handle(new(tx.Id), default), DetectionService.Json);
        Assert.Equal(0, ai.Calls);
        Assert.Equal("SchemaMismatch", result.GetProperty("aiStatus").GetString());
        Assert.Equal(JsonValueKind.Null, result.GetProperty("mlScore").ValueKind);
        Assert.Equal(CompareEvaluationQueryHandler.SchemaMismatchMessage, result.GetProperty("message").GetString());
        Assert.Equal("REVIEW", result.GetProperty("ruleDecision").GetString());
        Assert.Equal(JsonValueKind.Null, result.GetProperty("hybridDecision").ValueKind);
    }

    [Fact]
    public async Task NewEvaluationsStoreSchemaTwoAndExplanationsRoundTrip()
    {
        await using var db = await Db();
        var explanations = Enumerable.Range(0, 12).Select(i => new AiExplanation("f" + i, i, -i)).ToList<AiExplanation>();
        explanations.Insert(0, new AiExplanation("bad", double.NaN, 1));
        var ai = new CountingAi { Prediction = new(.2, "m", "2", .6, "validation_f1_midpoint", explanations) };
        var svc = new DetectionService(new FraudRepository(db), ai, new PiiHasher("test"), new());
        var result = await svc.AnalyzeAsync(Request() with { Mode = "Hybrid" }, default);
        Assert.Equal("2", result.FeatureSchemaVersion);
        Assert.Equal(AiExplanation.MaxItems, result.AiAssessment!.Explanations!.Count);
        Assert.Equal("f0", result.AiAssessment.Explanations[0].Feature);
        var stored = (await new FraudRepository(db).GetAsync(result.Id, default))!;
        Assert.Equal("2", stored.Evaluation.FeatureSchemaVersion);
        Assert.Contains("\"explanations\"", stored.Evaluation.AiAssessmentJson!);
        var view = await svc.ViewAsync(stored, default);
        Assert.Equal(-9, view.AiAssessment!.Explanations![9].Contribution);
        Assert.Equal("validation_f1_midpoint", view.AiAssessment.ThresholdMethod);
    }

    [Theory]
    [InlineData("", 0)]
    [InlineData(",\"explanations\":null", 0)]
    [InlineData(",\"explanations\":[{\"feature\":\"amount\",\"value\":120.5,\"contribution\":0.31},{\"feature\":\"x\",\"value\":\"NaN\",\"contribution\":1},{\"value\":1,\"contribution\":1},{\"feature\":\"cardTxCount1h\",\"value\":3,\"contribution\":-0.02}]", 2)]
    [InlineData(",\"explanations\":\"broken\"", 0)]
    public async Task HttpAdapterReadsOptionalExplanationsAndToleratesBadItems(string fields, int count)
    {
        using var http = new HttpClient(new JsonHandler("{\"score\":0.5,\"modelVersion\":\"test\",\"featureSchemaVersion\":\"2\",\"decisionThreshold\":0.6,\"thresholdMethod\":\"validation_f1_midpoint\"" + fields + "}")) { BaseAddress = new Uri("http://test/") };
        var result = await new AiClient(http).PredictAsync(Guid.NewGuid(), new(100, 0, 0, 0, 1, 1, 0, 0, 12, .1), default);
        Assert.NotNull(result);
        Assert.Equal(count, result.Explanations?.Count ?? 0);
        if (count > 0) Assert.Equal(new AiExplanation("amount", 120.5, .31), result.Explanations![0]);
    }

    [Theory]
    [InlineData("4111 1111 1111 1111", true)]
    [InlineData("4111-1111-1111-1111", true)]
    [InlineData("5500005555555559", true)]
    [InlineData("4111111111111112", false)]
    [InlineData("tok_demo_01", false)]
    [InlineData("card-0001", false)]
    [InlineData("12345678901", false)]
    public void RealCardNumbersAreRejected(string cardId, bool rejected)
    {
        Assert.Equal(rejected, AnalyzeTransactionCommandValidator.LooksLikeRealCardNumber(cardId));
        var result = new AnalyzeTransactionCommandValidator().Validate(new AnalyzeTransactionCommand(Request(cardId: cardId)));
        Assert.Equal(rejected, result.Errors.Any(e => e.ErrorMessage == AnalyzeTransactionCommandValidator.RealCardMessage));
    }

    [Theory]
    [InlineData("US", "US", true)]
    [InlineData("VN", "GB", true)]
    [InlineData("XX", "US", false)]
    [InlineData("US", "ZZ", false)]
    [InlineData("us", "US", false)]
    public void CountriesMustBeIsoAlpha2(string country, string merchantCountry, bool valid)
    {
        Assert.Equal(249, CountryCodes.Count);
        Assert.Equal(valid, new AnalyzeTransactionCommandValidator().Validate(new AnalyzeTransactionCommand(Request(country: country, merchantCountry: merchantCountry))).IsValid);
    }

    [Fact]
    public void TimestampBoundsAndAllMessagesAreVietnamese()
    {
        var validator = new AnalyzeTransactionCommandValidator();
        Assert.True(validator.Validate(new AnalyzeTransactionCommand(Request(timestamp: DateTimeOffset.Parse("2026-01-02T12:00:00Z")))).IsValid);
        Assert.False(validator.Validate(new AnalyzeTransactionCommand(Request(timestamp: DateTimeOffset.Parse("2019-12-31T23:59:59Z")))).IsValid);
        Assert.False(validator.Validate(new AnalyzeTransactionCommand(Request(timestamp: DateTimeOffset.UtcNow.AddHours(1)))).IsValid);
        var broken = new TransactionRequest(null, "", -1, "EUR", "", "bad", "x", "", "not-ip", "4111111111111111", "ATM", true, "q", new DateTimeOffset(1970, 1, 1, 0, 0, 0, TimeSpan.Zero), "Fast");
        var errors = validator.Validate(new AnalyzeTransactionCommand(broken)).Errors;
        Assert.True(errors.Count >= 12);
        Assert.All(errors, e => Assert.DoesNotContain("must", e.ErrorMessage, StringComparison.OrdinalIgnoreCase));
        var policy = new RulePolicy { AnalysisStrategy = "RiskSignals", CardVelocityCount = 1, HighAmount = 0, SharedIpUsers = 0 };
        var policyErrors = new UpdateRulePolicyCommandValidator().Validate(new UpdateRulePolicyCommand(policy, "admin")).Errors;
        Assert.Contains(policyErrors, e => e.PropertyName == "Policy.CardVelocityCount" && e.ErrorMessage.Contains("từ 2 đến 1000"));
        Assert.All(policyErrors, e => Assert.DoesNotContain("must", e.ErrorMessage, StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void ValidationErrorsUseCamelCaseFieldsWithoutPrefixes()
    {
        Assert.Equal("cardTestingCount", ValidationErrors.FieldKey("Policy.CardTestingCount"));
        Assert.Equal("userId", ValidationErrors.FieldKey("Transaction.UserId"));
        Assert.Equal("amount", ValidationErrors.FieldKey("$.amount"));
        Assert.Equal("evidence[0].description", ValidationErrors.FieldKey("Evidence[0].Description"));
        Assert.Equal("request", ValidationErrors.FieldKey("req", ["req"]));
        var body = JsonSerializer.SerializeToElement(ValidationErrors.Body(ValidationErrors.From([("Policy.CardVelocityCount", "Sai."), ("Policy.CardVelocityCount", "Sai."), ("Transaction.Amount", "Âm.")]), "trace"), DetectionService.Json);
        Assert.Equal("VALIDATION_FAILED", body.GetProperty("code").GetString());
        Assert.Single(body.GetProperty("errors").GetProperty("cardVelocityCount").EnumerateArray());
        Assert.Equal("Âm.", body.GetProperty("errors").GetProperty("amount")[0].GetString());
        Assert.StartsWith("Dữ liệu chưa hợp lệ (2 lỗi)", body.GetProperty("error").GetString());
    }

    [Fact]
    public void ModelBindingErrorsAreTranslatedAndKeyedByField()
    {
        var context = new ActionContext(new DefaultHttpContext { TraceIdentifier = "t1" }, new RouteData(), new ActionDescriptor
        {
            Parameters = [new() { Name = "req", ParameterType = typeof(TransactionRequest) }, new() { Name = "page", ParameterType = typeof(int) }]
        });
        context.ModelState.AddModelError("page", "Trang phải từ 1 đến 100000.");
        context.ModelState.AddModelError("$.amount", new JsonException("The JSON value could not be converted to System.Decimal."), new Microsoft.AspNetCore.Mvc.ModelBinding.EmptyModelMetadataProvider().GetMetadataForType(typeof(decimal)));
        context.ModelState.AddModelError("req", "The req field is required.");
        context.ModelState.AddModelError("Merchant", "Tên merchant là bắt buộc.");
        var result = Assert.IsType<BadRequestObjectResult>(ValidationErrors.ModelState(context));
        var body = JsonSerializer.SerializeToElement(result.Value, DetectionService.Json);
        var errors = body.GetProperty("errors");
        Assert.False(errors.TryGetProperty("request", out _));
        Assert.Equal("Tên merchant là bắt buộc.", errors.GetProperty("merchant")[0].GetString());
        Assert.Equal("Trang phải từ 1 đến 100000.", errors.GetProperty("page")[0].GetString());
        Assert.DoesNotContain("JSON value", errors.GetProperty("amount")[0].GetString());
        Assert.Equal("VALIDATION_FAILED", body.GetProperty("code").GetString());
        Assert.Equal("t1", body.GetProperty("traceId").GetString());
    }

    [Fact]
    public async Task LegacyTransactionReplayReturnsStoredResultBeforeValidation()
    {
        await using var db = await Db();
        var hasher = new PiiHasher("test");
        var request = Request(Guid.NewGuid(), currency: "VND", amount: 1_500_000, country: "VN", merchantCountry: "VN");
        var tx = new Transaction { Id = request.Id!.Value, UserId = request.UserId, Amount = request.Amount, Currency = "VND", Merchant = request.Merchant,
            Category = request.Category, Country = "VN", MerchantCountry = "VN", DeviceHash = hasher.Hash(request.DeviceId), IpHash = hasher.Hash(request.IpAddress),
            CardHash = hasher.Hash(request.CardId), Channel = request.Channel, Timestamp = request.Timestamp!.Value,
            Evaluation = new Evaluation { TransactionId = request.Id.Value, Mode = "RulesOnly", Decision = "ALLOW", FeatureSchemaVersion = "1" } };
        db.Transactions.Add(tx); await db.SaveChangesAsync(); db.ChangeTracker.Clear();
        var handler = new AnalyzeTransactionCommandHandler(new DetectionService(new FraudRepository(db), new CountingAi(), hasher, new()));
        var replay = await handler.Handle(new(request), default);
        Assert.Equal(tx.Id, replay.Id);
        Assert.Equal("1", replay.FeatureSchemaVersion);
        await Assert.ThrowsAsync<ValidationException>(() => handler.Handle(new(request with { Amount = 1_600_000 }), default));
        Assert.Equal(1, await db.Transactions.CountAsync());
    }

    [Fact]
    public async Task HistoryLoadsThirtyDayUserProfileButOnlyOneDayForLinkedResources()
    {
        await using var db = await Db();
        Transaction Row(string user, string device, double daysAgo) { var t = Tx(40); t.UserId = user; t.DeviceHash = device; t.IpHash = "ip-" + user; t.Timestamp = Now.AddDays(-daysAgo); return t; }
        db.Transactions.AddRange(Row("u", "x", 10), Row("u", "x", 31), Row("other", "d", 10), Row("other", "d", .5), Row("u", "y", .2));
        await db.SaveChangesAsync();
        var target = Tx(40); target.DeviceHash = "d"; target.IpHash = "ip-u";
        var selected = await new FraudRepository(db).HistoryAsync(Now, "u", "d", "ip-u", "none", default);
        Assert.Equal(3, selected.Count); // u 10 ngày, other/d 0,5 ngày, u 0,2 ngày.
        var oneDay = selected.Where(t => t.Timestamp >= Now.AddHours(-24)).ToList();
        Assert.Equal(FeatureBuilder.Build(target, oneDay), FeatureBuilder.Build(target, selected));
    }

    private sealed class CountingAi : IAiClient
    {
        public AiPrediction? Prediction { get; init; } = new(.1, "m", "2", .6, "validation_f1_unique_scores");
        public int Calls { get; private set; }
        public Task<AiPrediction?> PredictAsync(Guid transactionId, FeatureVector features, CancellationToken ct) { Calls++; return Task.FromResult(Prediction); }
        public Task<string> GetStatusAsync(CancellationToken ct) => Task.FromResult("Ready");
        public Task<string?> GetMetricsAsync(CancellationToken ct) => Task.FromResult<string?>(null);
    }

    private sealed class JsonHandler(string json) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(json, Encoding.UTF8, "application/json") });
    }
}
