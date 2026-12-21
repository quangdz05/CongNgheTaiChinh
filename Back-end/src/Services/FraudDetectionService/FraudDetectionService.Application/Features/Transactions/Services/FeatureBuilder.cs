using FraudDetectionService.Domain.Repositories;
using System.Diagnostics;
using System.Text.Json;
using FraudDetectionService.Domain;
namespace FraudDetectionService.Application;

public static class FeatureBuilder
{
    public static FeatureVector Build(Transaction tx, IReadOnlyList<Transaction> history)
    {
        var prior = history.Where(h => h.Timestamp < tx.Timestamp && h.Timestamp >= tx.Timestamp.AddHours(-24)).ToList();
        var user = prior.Where(h => h.UserId == tx.UserId).ToList();
        var amounts = user.Select(h => (double)h.Amount).ToList();
        var mean = amounts.Count == 0 ? (double)tx.Amount : amounts.Average();
        var std = amounts.Count < 2 ? 1 : Math.Sqrt(amounts.Average(a => Math.Pow(a - mean, 2)));
        var hourAgo = tx.Timestamp.AddHours(-1);
        var card = prior.Where(h => h.CardHash == tx.CardHash).ToList();
        var notPresent = tx.Channel == CardChannels.CardNotPresent;
        return new((double)tx.Amount, user.Count(h => h.Timestamp >= hourAgo), user.Count,
            Math.Clamp(((double)tx.Amount - mean) / Math.Max(std, 1), -10, 10),
            user.Any(h => h.DeviceHash == tx.DeviceHash) ? 0 : 1,
            user.Any(h => h.Country == tx.Country) ? 0 : 1,
            prior.Where(h => h.DeviceHash == tx.DeviceHash).Select(h => h.UserId).Distinct().Count(),
            prior.Where(h => h.IpHash == tx.IpHash).Select(h => h.UserId).Distinct().Count(),
            tx.Timestamp.UtcDateTime.Hour, MerchantRisk(tx.Category),
            card.Count(h => h.Timestamp >= hourAgo),
            card.Count(h => h.Timestamp >= hourAgo && h.Amount <= CardChannels.SmallAmount),
            prior.Where(h => h.DeviceHash == tx.DeviceHash && h.CardHash.Length > 0).Select(h => h.CardHash).Distinct().Count(),
            notPresent ? 1 : 0,
            notPresent && !tx.ThreeDsVerified ? 1 : 0,
            tx.MerchantCountry == CardChannels.IssuerCountry ? 0 : 1,
            card.Any(h => h.Merchant == tx.Merchant) ? 0 : 1);
    }

    public static double MerchantRisk(string category) => category switch
    {
        "gambling" => 1,
        "crypto" => .9,
        "digital_goods" => .85,
        "jewelry" => .75,
        "electronics" => .65,
        "travel" => .55,
        _ => .1
    };
}
