using System.Text.Json;
using FraudDetectionService.Application;
using FraudDetectionService.Domain;
using Xunit;

namespace FraudDetectionService.Tests;

public sealed class CardFeatureTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-01-02T12:00:00Z");

    private static Transaction FromFixture(JsonElement e) => new()
    {
        UserId = e.GetProperty("userId").GetString()!,
        Amount = e.GetProperty("amount").GetDecimal(),
        Timestamp = DateTimeOffset.Parse(e.GetProperty("timestamp").GetString()!),
        // Hash là phép biến đổi một-một, nên dùng trực tiếp mã thô vẫn giữ quan hệ bằng nhau như khi HMAC.
        DeviceHash = e.GetProperty("deviceId").GetString()!,
        IpHash = e.GetProperty("ipAddress").GetString()!,
        CardHash = e.GetProperty("cardId").GetString()!,
        Country = e.GetProperty("country").GetString()!,
        Merchant = e.GetProperty("merchant").GetString()!,
        Category = e.GetProperty("category").GetString()!,
        Channel = e.GetProperty("channel").GetString()!,
        ThreeDsVerified = e.GetProperty("threeDsVerified").GetBoolean(),
        MerchantCountry = e.GetProperty("merchantCountry").GetString()!,
    };

    private static string FixturePath()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "contracts", "feature-v2-fixture.json");
            if (File.Exists(candidate))
                return candidate;
        }
        throw new FileNotFoundException("contracts/feature-v2-fixture.json");
    }

    [Fact]
    public void CSharpFeaturesMatchSharedPythonFixture()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(FixturePath()));
        var root = doc.RootElement;
        Assert.Equal(FeatureVector.SchemaVersion, root.GetProperty("schemaVersion").GetString());
        var history = root.GetProperty("history").EnumerateArray().Select(FromFixture).ToList();
        var actual = JsonSerializer.SerializeToElement(FeatureBuilder.Build(FromFixture(root.GetProperty("transaction")), history), DetectionService.Json);
        var expected = root.GetProperty("expected");
        Assert.Equal(expected.EnumerateObject().Select(p => p.Name), actual.EnumerateObject().Select(p => p.Name));
        foreach (var p in expected.EnumerateObject())
            Assert.Equal(p.Value.GetDouble(), actual.GetProperty(p.Name).GetDouble(), 9);
    }

    private static Transaction Card(string card, decimal amount, int minutesAgo, string device = "d1", string channel = CardChannels.CardPresent,
        bool threeDs = false, string merchantCountry = "US", string merchant = "shop", string country = "US") => new()
        {
            UserId = "u", CardHash = card, Amount = amount, Timestamp = Now.AddMinutes(-minutesAgo), DeviceHash = device, IpHash = "ip",
            Country = country, Merchant = merchant, Category = "grocery", Channel = channel, ThreeDsVerified = threeDs, MerchantCountry = merchantCountry,
        };

    private static List<string> Codes(Transaction tx, List<Transaction> history, RulePolicy? policy = null)
    {
        var p = policy ?? new RulePolicy { AnalysisStrategy = "RiskSignals" };
        return RiskSignalAnalyzer.Analyze(tx, history, FeatureBuilder.Build(tx, history), p).Select(f => f.Code).ToList();
    }

    [Fact]
    public void SmallProbesFollowedByPurchaseFlagCardTesting()
    {
        var history = new List<Transaction> { Card("c", 1, 30), Card("c", 2, 20), Card("c", 3, 10) };
        Assert.Contains("CARD_TESTING", Codes(Card("c", 800, 0), history));
        Assert.DoesNotContain("CARD_TESTING", Codes(Card("c", 800, 0), history.Take(2).ToList()));
        // Thăm dò ngoài cửa sổ 1 giờ không tính.
        Assert.DoesNotContain("CARD_TESTING", Codes(Card("c", 800, 0), [Card("c", 1, 90), .. history.Take(2)]));
    }

    [Fact]
    public void ManyCardsOnOneDeviceFlagLinkage()
    {
        const string cnp = CardChannels.CardNotPresent;
        var history = new List<Transaction> { Card("a", 20, 30, channel: cnp), Card("b", 20, 20, channel: cnp) };
        Assert.Contains("MULTI_CARD_DEVICE", Codes(Card("c", 20, 0, channel: cnp), history));
        Assert.DoesNotContain("MULTI_CARD_DEVICE", Codes(Card("a", 20, 0, channel: cnp), history));
    }

    [Fact]
    public void PosTerminalSharedByManyCardsIsNotLinkage()
    {
        // Giao dịch có thẻ: "thiết bị" là máy POS của merchant, nhiều thẻ/khách dùng chung là bình thường.
        var history = new List<Transaction> { Card("a", 20, 30), Card("b", 20, 20) };
        history[0].UserId = "u1"; history[1].UserId = "u2";
        var codes = Codes(Card("c", 20, 0), history);
        Assert.DoesNotContain("MULTI_CARD_DEVICE", codes);
        Assert.DoesNotContain("SHARED_DEVICE", codes);
        var online = Card("c", 20, 0, channel: CardChannels.CardNotPresent);
        Assert.Contains("SHARED_DEVICE", Codes(online, history));
    }

    [Fact]
    public void CardVelocityCountsCurrentTransactionWithinOneHour()
    {
        var p = new RulePolicy { AnalysisStrategy = "RiskSignals" };
        var five = Enumerable.Range(1, 5).Select(i => Card("c", 30, i * 10)).ToList();
        var finding = RiskSignalAnalyzer.Analyze(Card("c", 30, 0), five, FeatureBuilder.Build(Card("c", 30, 0), five), p).Single(f => f.Code == "CARD_VELOCITY");
        Assert.Equal("REVIEW", finding.Action);
        Assert.Equal("card", finding.Group);
        Assert.Contains("6 giao dịch trong 1 giờ", finding.Evidence);
        Assert.Contains(finding.References!, r => r.Id == "FEDNOW_VELOCITY");
        Assert.DoesNotContain("CARD_VELOCITY", Codes(Card("c", 30, 0), five.Take(4).ToList()));
        // Ngoài cửa sổ 1 giờ hoặc thẻ khác không tính.
        Assert.DoesNotContain("CARD_VELOCITY", Codes(Card("c", 30, 0), [.. five.Take(4), Card("c", 30, 61)]));
        Assert.DoesNotContain("CARD_VELOCITY", Codes(Card("x", 30, 0), five));
        Assert.Contains("CARD_VELOCITY", Codes(Card("c", 30, 0), five.Take(2).ToList(), new RulePolicy { AnalysisStrategy = "RiskSignals", CardVelocityCount = 3 }));
    }

    [Fact]
    public void GeoMismatchIsOnlyAnOnlineObservation()
    {
        const string cnp = CardChannels.CardNotPresent;
        var p = new RulePolicy { AnalysisStrategy = "RiskSignals" };
        var tx = Card("c", 40, 0, channel: cnp, threeDs: true, merchantCountry: "FR", country: "GB");
        var findings = RiskSignalAnalyzer.Analyze(tx, [], FeatureBuilder.Build(tx, []), p);
        var geo = findings.Single(f => f.Code == "GEO_MISMATCH");
        Assert.Equal("OBSERVE", geo.Action);
        Assert.Equal("card", geo.Group);
        Assert.Contains("GB", geo.Evidence);
        Assert.Contains(geo.References!, r => r.Id == "FFIEC_ACCESS");
        Assert.Equal("ALLOW", RiskSignalAnalyzer.Decision(findings));
        Assert.DoesNotContain("GEO_MISMATCH", Codes(Card("c", 40, 0, channel: cnp, merchantCountry: "GB", country: "GB"), []));
        Assert.DoesNotContain("GEO_MISMATCH", Codes(Card("c", 40, 0, channel: cnp, merchantCountry: "FR", country: "US"), []));
        Assert.DoesNotContain("GEO_MISMATCH", Codes(Card("c", 40, 0, merchantCountry: "FR", country: "GB"), []));
    }

    [Fact]
    public void OnlineWithout3DsAboveLimitRequiresReviewButVerifiedDoesNot()
    {
        Assert.Contains("CNP_NO_3DS", Codes(Card("c", 200, 0, channel: CardChannels.CardNotPresent), []));
        Assert.DoesNotContain("CNP_NO_3DS", Codes(Card("c", 199.99m, 0, channel: CardChannels.CardNotPresent), []));
        Assert.DoesNotContain("CNP_NO_3DS", Codes(Card("c", 200, 0, channel: CardChannels.CardNotPresent, threeDs: true), []));
        Assert.DoesNotContain("CNP_NO_3DS", Codes(Card("c", 200, 0), []));
    }

    [Fact]
    public void CrossBorderOnlineIsReviewedUnlessVerified()
    {
        var p = new RulePolicy { AnalysisStrategy = "RiskSignals" };
        var unverified = Card("c", 40, 0, channel: CardChannels.CardNotPresent, merchantCountry: "GB");
        var verified = Card("c", 40, 0, channel: CardChannels.CardNotPresent, threeDs: true, merchantCountry: "GB");
        Assert.Equal("REVIEW", RiskSignalAnalyzer.Analyze(unverified, [], FeatureBuilder.Build(unverified, []), p).Single(f => f.Code == "CROSS_BORDER_CNP").Action);
        Assert.Equal("OBSERVE", RiskSignalAnalyzer.Analyze(verified, [], FeatureBuilder.Build(verified, []), p).Single(f => f.Code == "CROSS_BORDER_CNP").Action);
        Assert.DoesNotContain("CROSS_BORDER_CNP", Codes(Card("c", 40, 0, merchantCountry: "GB"), []));
    }

    [Fact]
    public void DisablingCardGroupSuppressesCardSignals()
    {
        var p = new RulePolicy { AnalysisStrategy = "RiskSignals", CardEnabled = false };
        var history = new List<Transaction> { Card("a", 1, 30), Card("b", 1, 20), Card("a", 1, 10) };
        var codes = Codes(Card("a", 800, 0, channel: CardChannels.CardNotPresent, merchantCountry: "GB"), history, p);
        Assert.DoesNotContain(codes, c => c is "CARD_TESTING" or "MULTI_CARD_DEVICE" or "CNP_NO_3DS" or "CROSS_BORDER_CNP");
    }

    [Fact]
    public void CardFeaturesIgnoreOtherCardsAndLegacyRowsWithoutCard()
    {
        var tx = Card("c", 60, 0, channel: CardChannels.CardNotPresent, merchant: "new-shop");
        var history = new List<Transaction> { Card("c", 1, 30, merchant: "old-shop"), Card("other", 1, 20), Card("", 1, 10) };
        var f = FeatureBuilder.Build(tx, history);
        Assert.Equal(1, f.CardTxCount1h);
        Assert.Equal(1, f.CardSmallTxCount1h);
        Assert.Equal(2, f.DeviceDistinctCards);
        Assert.Equal(1, f.IsCardNotPresent);
        Assert.Equal(1, f.ThreeDsMissing);
        Assert.Equal(0, f.IsCrossBorder);
        Assert.Equal(1, f.IsNewMerchantForCard);
        Assert.Equal(0, FeatureBuilder.Build(Card("c", 1, 0, merchant: "old-shop"), history).IsNewMerchantForCard);
    }
}
